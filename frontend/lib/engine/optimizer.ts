// Python app/engine/optimizer.py 이식 — 거주(전입·유지 기간) × 육아휴직 전수 탐색
import { addMonths, firstOfMonth, maxD, minD, monthsBetween, pregnancyConfirm, pyRound, ymd, type D } from "./dates";
import {
  UNKNOWN_START,
  ev,
  evaluatePolicy,
  horizonEnd,
  missingResidencyFields,
  resolveDuplicates,
  resolveExclusive,
  totalAmount,
  totalValue,
  type EvalContext,
  type Event,
  type PolicyResult,
} from "./evaluate";
import { bestLeave, leaveNet, type LeaveResult } from "./leave";
import { birthDate, today as todayOf } from "./profile";
import { isWithin, type Parents, type Stay } from "./residence";
import type { CandidateRegion, PolicyRule, Profile } from "./types";

const STAY_OPTIONS = [1, 3, 6, 12, 18, 24, 36, 48, 60];

interface Scenario {
  key: string;
  region_code: string;
  mode: string;
  move_date: D | null;
  return_date: D | null;
  results: PolicyResult[];
  cost_events: Event[];
  benefit_total: number;
  cost_total: number;
  net: number;
  npv: number;
  unknown_count: number;
}

function npv(events: Event[], today: D, ratePct: number): number {
  if (ratePct <= 0) return events.reduce((s, e) => s + e.value, 0);
  const r = (1 + ratePct / 100) ** (1 / 12) - 1;
  return events.reduce((s, e) => s + e.value / (1 + r) ** Math.max(monthsBetween(today, e.date), 0), 0);
}

function costs(p: Profile, c: CandidateRegion, move: D, ret: D | null, mode: string, hz: D): Event[] {
  const out: Event[] = [];
  if (c.moving_cost) out.push(ev(move, -c.moving_cost, -c.moving_cost, "cost", "relocation", "전입 이사비"));
  if (ret && c.moving_cost) out.push(ev(ret, -c.moving_cost, -c.moving_cost, "cost", "relocation", "복귀 이사비"));
  let monthly = (c.relatives_free_housing ? 0 : c.monthly_rent) + c.monthly_other_cost;
  if (mode === "household" && p.owns_home && p.home_region_code === p.current_region_code) monthly -= p.own_home_rental_income_monthly;
  if (monthly) {
    const end = ret || hz;
    for (let d = move; d < end; d = addMonths(d, 1)) out.push(ev(d, -monthly, -monthly, "cost", "housing", "전출 기간 월 추가비용(주거·통근 등)"));
  }
  return out;
}

function timelines(p: Profile, target: string | null, move: D | null, ret: D | null, mode: string): [Stay[], Stay[]] {
  const cur = p.current_region_code;
  const since = p.current_residence_since || UNKNOWN_START;
  if (target == null || move == null) {
    const base = [{ region_code: cur, start: since, end: null }];
    return [base, base];
  }
  const moved: Stay[] = [{ region_code: cur, start: since, end: move }, { region_code: target, start: move, end: ret }];
  if (ret) moved.push({ region_code: cur, start: ret, end: null });
  const father = mode === "household" ? moved : [{ region_code: cur, start: since, end: null }];
  return [moved, father];
}

export function requirementFeasibility(pol: PolicyRule, ctx: EvalContext, cand: CandidateRegion | null): Record<string, any> {
  const r = pol.residency;
  const missing = missingResidencyFields(r);
  const out: Record<string, any> = { policy_id: pol.id, title: pol.title, region_code: pol.region_code };
  if (missing.length) return { ...out, status: "unknown", reason: "요건 미확인: " + missing.join(", ") };
  const need = r.min_months_before_anchor || 0;
  let latest: D, basis: string;
  if (r.anchor === "application") {
    latest = addMonths(ctx.birth, (r.application_deadline_months || 0) - need);
    basis = `출생 후 ${r.application_deadline_months}개월 내 신청, 신청일 기준 ${need}개월 거주`;
  } else {
    const anchor = r.anchor === "birth" ? ctx.birth : ctx.preg_confirm;
    const label = r.anchor === "birth" ? "출생일" : "임신확인일";
    if (r.post_fulfillment_allowed) {
      latest = minD(anchor, addMonths(anchor, (r.post_fulfillment_deadline_months || 0) - need));
      basis = `${label} 거주 + ${label} 후 ${r.post_fulfillment_deadline_months}개월 내 ${need}개월 충족(사후충족)`;
    } else {
      latest = addMonths(anchor, -need);
      basis = `${label} 전 ${need}개월 거주`;
    }
  }
  const earliest = cand && cand.earliest_move_date ? maxD(ctx.today, cand.earliest_move_date) : ctx.today;
  let hold = 0;
  if (r.clawback_if_moved_within_months) hold = Math.max(hold, r.clawback_if_moved_within_months);
  const insts = pol.benefit.installments || [];
  if (r.stop_on_move && insts.length) hold = Math.max(hold, Math.max(...insts.map((i) => i.offset_months)) + 1);
  if (r.stop_on_move && pol.benefit.tiers && pol.benefit.tiers.length) hold = Math.max(hold, Math.max(...pol.benefit.tiers.map((t) => t.to_month)) + 1);
  const holdDate = hold ? addMonths(ctx.birth, hold) : null;
  const anchorPt = r.anchor !== "pregnancy" ? ctx.birth : ctx.preg_confirm;
  const pts: (D | null)[] = [anchorPt, addMonths(earliest, need), holdDate];
  if (r.post_fulfillment_from === "anchor" && addMonths(earliest, need) > anchorPt) pts.push(addMonths(anchorPt, need));
  const mustUntil = maxD(...pts.filter((x): x is D => x != null));
  const minStay = monthsBetween(earliest, mustUntil);
  let status = "feasible";
  let reason: string | null = null;
  if (latest < earliest) {
    status = "infeasible";
    reason = `전입 마감일 ${latest} 이 이미 지났거나 전입 가능일(${earliest}) 이후`;
  } else if (cand && cand.max_stay_months != null && cand.max_stay_months < minStay) {
    status = cand.max_stay_months >= monthsBetween(earliest, maxD(anchorPt, addMonths(earliest, need))) ? "partial" : "infeasible";
    reason = `유지 가능 ${cand.max_stay_months}개월 < 전액 수령 필요 ${minStay}개월` + (status === "partial" ? " (일부만 수령)" : "");
  }
  const who = ({ mother: "모(자녀 동일세대)", either: "부모 중 1인", both: "부모 모두" } as Record<string, string>)[r.who || "mother"];
  return { ...out, status, latest_move_in: latest, basis, who, hold_until: holdDate, min_stay_months_from_earliest: minStay, reason };
}

const ordinal = (d: D) => {
  const [y, m, dd] = ymd(d);
  return Date.UTC(y, m - 1, dd) / 86400000;
};
function cmpTuple(a: (number | boolean)[], b: (number | boolean)[]): number {
  for (let i = 0; i < a.length; i++) {
    const x = Number(a[i]), y = Number(b[i]);
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

export function runOptimization(p: Profile, policies: PolicyRule[], parents: Parents, names: Record<string, string>, topN = 10) {
  const today = todayOf(p);
  const birth = birthDate(p);
  const ctx: EvalContext = { profile: p, birth, preg_confirm: pregnancyConfirm(birth), today, horizon_end: horizonEnd(birth, p.horizon_child_age_years), parents };
  const [active, dupDropped] = resolveDuplicates(policies);
  const national = active.filter((x) => x.region_code == null);
  const local = active.filter((x) => x.region_code != null);
  const [bm, bf] = timelines(p, null, null, null, "baseline");
  const nationalResults = national.map((x) => evaluatePolicy(x, ctx, bm, bf));

  const evaluateScenario = (target: string | null, cand: CandidateRegion | null, move: D | null, ret: D | null, mode: string): Scenario => {
    const [m, f] = timelines(p, target, move, ret, mode);
    const relevant = local.filter((x) => isWithin(p.current_region_code, x.region_code!, parents) || (target && isWithin(target, x.region_code!, parents)));
    const all = [...nationalResults, ...relevant.map((x) => evaluatePolicy(x, ctx, m, f))].map((r) => ({
      ...r, reasons: [...r.reasons], notes: [...r.notes], risks: [...r.risks], events: [...r.events],
    }));
    resolveExclusive(all);
    const ce = cand && move ? costs(p, cand, move, ret, mode, ctx.horizon_end) : [];
    const be = all.filter((r) => r.status === "eligible").flatMap((r) => r.events);
    const benefit_total = be.reduce((s, e) => s + e.value, 0);
    const cost_total = -ce.reduce((s, e) => s + e.value, 0);
    return {
      key: `${target || "base"}|${mode}|${move ?? "None"}|${ret ?? "None"}`,
      region_code: target || p.current_region_code, mode, move_date: move, return_date: ret, results: all, cost_events: ce,
      benefit_total, cost_total, net: benefit_total - cost_total, npv: pyRound(npv([...be, ...ce], today, p.discount_rate_pct)),
      unknown_count: all.filter((r) => r.status === "unknown").length,
    };
  };

  const baseline = evaluateScenario(null, null, null, null, "baseline");
  const scenarios: Scenario[] = [baseline];
  const feasibility: Record<string, any>[] = [];
  const stayCurves = new Map<string, Map<string, any>>(); // Map: 숫자형 지역코드 키의 삽입 순서 보존
  const lastMove = p.search_post_birth_moves ? addMonths(birth, p.max_post_birth_move_months) : birth;

  for (const cand of p.candidate_regions) {
    if (cand.region_code === p.current_region_code) continue;
    const regionPols = local.filter((x) => isWithin(cand.region_code, x.region_code!, parents));
    for (const pol of regionPols)
      feasibility.push({ ...requirementFeasibility(pol, ctx, cand), candidate_region: cand.region_code, candidate_region_name: names[cand.region_code] ?? cand.region_code });
    if (!cand.can_reside) continue;
    const start = cand.earliest_move_date ? maxD(today, cand.earliest_move_date) : today;
    const moves = [start];
    for (let d = addMonths(firstOfMonth(start), 1); d <= lastMove; d = addMonths(d, 1)) moves.push(d);
    const stayOpts = new Set<number>(STAY_OPTIONS);
    for (const pol of regionPols) {
      const r = pol.residency;
      if (r.clawback_if_moved_within_months) stayOpts.add(r.clawback_if_moved_within_months);
      const insts = pol.benefit.installments || Object.values(pol.benefit.installments_by_order || {}).flat();
      if (insts.length) stayOpts.add(Math.max(...insts.map((i) => i.offset_months)) + 1);
      if (pol.benefit.tiers && pol.benefit.tiers.length) stayOpts.add(Math.max(...pol.benefit.tiers.map((t) => t.to_month)) + 1);
    }
    const ks: (number | null)[] = [...[...stayOpts].sort((a, b) => a - b), null];
    const modes = ["household", ...(cand.allow_mother_only ? ["mother_child"] : [])];
    for (const mv of moves) {
      const rets = new Set<string>();
      for (const k of ks) {
        let ret: D | null = k != null ? addMonths(birth, k) : null;
        if (cand.max_stay_months != null) {
          const limit = addMonths(mv, cand.max_stay_months);
          if (ret == null || ret > limit) ret = limit;
        }
        if (ret != null && ret <= mv) continue;
        rets.add(ret ?? "");
      }
      const sortedRets = [...rets].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a < b ? -1 : a > b ? 1 : 0)).map((x) => (x === "" ? null : x));
      for (const ret of sortedRets)
        for (const mode of modes) {
          const sc = evaluateScenario(cand.region_code, cand, mv, ret, mode);
          scenarios.push(sc);
          const after = ret ? monthsBetween(birth, ret) : null;
          if (!stayCurves.has(cand.region_code)) stayCurves.set(cand.region_code, new Map());
          const curve = stayCurves.get(cand.region_code)!;
          const k = after == null ? "영구" : String(after);
          if (!curve.has(k) || curve.get(k).npv < sc.npv)
            curve.set(k, { stay_months: after, npv: sc.npv, benefit: sc.benefit_total, cost: sc.cost_total, move_date: mv, held_months: ret ? monthsBetween(mv, ret) : null, mode });
        }
    }
  }

  const rank = (s: Scenario) => {
    const away = s.move_date && s.return_date ? monthsBetween(s.move_date, s.return_date) : s.move_date ? 10_000 : 0;
    return [s.npv, -s.unknown_count, s.move_date ? ordinal(s.move_date) : 10 ** 7, -away, s.mode === "household"];
  };
  const byRankDesc = (a: Scenario, b: Scenario) => cmpTuple(rank(b), rank(a));
  scenarios.sort(byRankDesc);
  const bestByRegion = new Map<string, Scenario>();
  for (const s of scenarios) if (!bestByRegion.has(s.region_code + "|" + s.mode)) bestByRegion.set(s.region_code + "|" + s.mode, s);
  const [leaveBest, leaveAll] = bestLeave(p, birth);
  const top = scenarios.slice(0, topN);

  const serE = (e: Event) => ({ date: e.date, amount: e.amount, value: e.value, kind: e.kind, category: e.category, title: e.title, value_type: e.value_type, policy_id: e.policy_id, note: e.note });
  const serR = (r: PolicyResult) => {
    const pol = r.policy;
    return {
      policy_id: pol.id, title: pol.title, level: pol.level, region_code: pol.region_code, region_name: pol.region_name, category: pol.category,
      data_status: pol.data_status, status: r.status, total_value: totalValue(r), total_amount: totalAmount(r), qualify_date: r.qualify_date,
      reasons: r.reasons, notes: r.notes, risks: r.risks, lost_amount: r.lost_amount,
      next_payment: r.status === "eligible" && r.events.length ? serE([...r.events].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))[0]) : null,
    };
  };
  const yearly = (events: Event[]) => {
    const agg = new Map<number, Record<string, number>>();
    for (const e of events) {
      const bucket = e.kind === "cost" ? "비용" : e.kind === "clawback" ? "환수" : e.category;
      const y = +e.date.slice(0, 4);
      const row = agg.get(y) || {};
      row[bucket] = (row[bucket] || 0) + e.value;
      agg.set(y, row);
    }
    return [...agg.entries()].sort((a, b) => a[0] - b[0]).map(([year, v]) => ({ year, ...v }));
  };
  const serS = (s: Scenario, detail: boolean) => {
    const d: Record<string, any> = {
      key: s.key, region_code: s.region_code, region_name: names[s.region_code] ?? s.region_code, mode: s.mode, move_date: s.move_date, return_date: s.return_date,
      benefit_total: s.benefit_total, cost_total: s.cost_total, net: s.net, npv: s.npv, delta_vs_baseline: s.npv - baseline.npv, unknown_count: s.unknown_count,
      risks: [...new Set(s.results.filter((r) => r.status === "eligible").flatMap((r) => r.risks))].sort(),
    };
    if (detail) {
      d.policies = s.results.map(serR);
      const evs = [...s.results.filter((r) => r.status === "eligible").flatMap((r) => r.events), ...s.cost_events];
      d.events = [...evs].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).map(serE);
      d.yearly = yearly(evs);
    }
    return d;
  };
  const serLeave = (x: LeaveResult) => ({
    mother_months: x.plan.mother_months, father_months: x.plan.father_months, father_start_month: x.plan.father_start_month, six_plus_six: x.six_plus_six,
    gov_benefit: x.gov_benefit, wage_foregone: x.wage_foregone, net: leaveNet(x), notes: x.notes, events: x.events.map(serE),
  });
  const best = top[0] || baseline;
  return {
    analysis_date: today,
    birth_date: birth,
    birth_date_basis: p.actual_birth_date ? "실제 출생일" : p.pregnancy_stage === "planning" ? "예상(임신 준비)" : "출산 예정일",
    horizon_end: ctx.horizon_end,
    scenario_count: scenarios.length,
    baseline: serS(baseline, true),
    top: top.map((s, i) => serS(s, i < 5)),
    best_by_region: [...bestByRegion.values()].sort(byRankDesc).map((s) => serS(s, false)),
    feasibility,
    stay_curves: [...stayCurves.entries()].map(([rc, pts]) => ({
      region_code: rc, region_name: names[rc] ?? rc,
      max_stay_months: p.candidate_regions.find((c) => c.region_code === rc)?.max_stay_months ?? null,
      points: [...pts.values()].sort((a: any, b: any) => (a.stay_months == null ? 1 : 0) - (b.stay_months == null ? 1 : 0) || (a.stay_months || 0) - (b.stay_months || 0)),
      baseline_npv: baseline.npv,
    })),
    duplicates_removed: dupDropped.map(([a, b]) => ({ dropped: a.title, kept: b.title, dedupe_key: a.dedupe_key })),
    leave: {
      best: leaveBest ? serLeave(leaveBest) : null,
      alternatives: leaveBest ? leaveAll.slice(0, 8).map(serLeave) : [],
      status_note: leaveBest ? null : [...new Set(leaveAll.flatMap((x) => x.notes))].sort().join("; ") || "휴직 계획 산정 불가",
    },
    disclaimer:
      "본 결과는 등록된 정책 규칙에 따른 추정치입니다. '테스트용 가상 데이터'·'샘플' 표시 정책은 실제 금액이 아니며, 공식 원문 확인 전에는 의사결정에 사용하지 마십시오. 전입은 실제 거주를 전제로 하며 위장전입은 주민등록법 위반 및 환수 대상입니다. '판단불가' 정책은 요건이 확인되지 않아 합산에서 제외했습니다.",
    combined: {
      residence_key: best.key,
      residence_npv: best.npv,
      leave_net: leaveBest ? leaveNet(leaveBest) : null,
      leave_gov_benefit: leaveBest ? leaveBest.gov_benefit : null,
      total_gov_benefit: best.benefit_total + (leaveBest ? leaveBest.gov_benefit : 0),
      total_net: best.npv + (leaveBest ? leaveNet(leaveBest) : 0),
    },
  };
}
export type OptimizationResult = ReturnType<typeof runOptimization>;
