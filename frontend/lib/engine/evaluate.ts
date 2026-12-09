// Python app/engine/evaluate.py 의 1:1 이식. 결과가 같아야 하므로 로직을 바꿀 때는 양쪽을 함께 수정하고 parity 테스트를 돌린다.
import { MEDIAN_INCOME_2026, STATUS_RANK } from "./constants";
import { addDays, addMonths, comma, monthsBetween, pyRound, type D } from "./dates";
import { annualIncome, householdSizeAfterBirth } from "./profile";
import { continuousInScope, type Parents, type Stay } from "./residence";
import type { Benefit, Eligibility, Installment, PolicyRule, Profile, Residency } from "./types";

export const UNKNOWN_START = "1900-01-01";

export interface Event {
  date: D;
  amount: number;
  value: number;
  kind: string;
  category: string;
  title: string;
  value_type: string;
  policy_id: number | null;
  note: string;
}
export const ev = (date: D, amount: number, value: number, kind: string, category: string, title: string, value_type = "cash", policy_id: number | null = null, note = ""): Event => ({
  date, amount, value, kind, category, title, value_type, policy_id, note,
});

export interface PolicyResult {
  policy: PolicyRule;
  status: string;
  reasons: string[];
  notes: string[];
  risks: string[];
  events: Event[];
  qualify_date: D | null;
  lost_amount: number;
}
export const totalValue = (r: PolicyResult) => (r.status === "eligible" ? r.events.reduce((s, e) => s + e.value, 0) : 0);
export const totalAmount = (r: PolicyResult) => (r.status === "eligible" ? r.events.reduce((s, e) => s + e.amount, 0) : 0);

export interface EvalContext {
  profile: Profile;
  birth: D;
  preg_confirm: D;
  today: D;
  horizon_end: D;
  parents: Parents;
}

class Unknown extends Error {}
class Fail extends Error {}

export const orderKey = (o: number) => (o >= 3 ? "3+" : String(o));

export function missingResidencyFields(r: Residency): string[] {
  const m: string[] = [];
  if (r.anchor == null) m.push("거주요건 기준일(출생일/신청일)");
  if (r.min_months_before_anchor == null) m.push("기준일 전 최소 거주기간");
  if (r.who == null) m.push("주민등록 대상(모/부모 중 1인/부모 모두)");
  if (r.stop_on_move == null) m.push("전출 시 지급 중단 여부");
  if (r.anchor === "application" && r.application_deadline_months == null) m.push("출생 후 신청기한");
  if (r.post_fulfillment_allowed == null) m.push("사후 충족 허용 여부");
  if (r.post_fulfillment_allowed && r.post_fulfillment_deadline_months == null) m.push("사후 충족 기한");
  return m;
}

export function checkStatic(e: Eligibility, ctx: EvalContext): [string[], string[]] {
  const fails: string[] = [];
  const unknown: string[] = [];
  const p = ctx.profile;
  if (e.birth_orders != null && !e.birth_orders.includes(Math.min(p.birth_order, 3))) fails.push(`출산 순위 요건 불충족(대상: [${e.birth_orders.join(", ")}])`);
  if (e.child_born_from && ctx.birth < e.child_born_from) fails.push(`적용 대상 출생일(${e.child_born_from}) 이전 출생`);
  if (e.child_born_until && ctx.birth > e.child_born_until) fails.push(`적용 대상 출생일(${e.child_born_until}) 이후 출생 — 경과규정·개정 확인 필요`);
  if (e.max_income_median_pct != null || e.max_household_income != null) {
    const inc = annualIncome(p);
    if (inc == null) unknown.push("가구 소득 미입력(소득기준 판정 불가)");
    else {
      if (e.max_income_median_pct != null) {
        const size = Math.min(Math.max(householdSizeAfterBirth(p), 1), 6);
        const pct = (inc / 12 / MEDIAN_INCOME_2026[size]) * 100;
        if (pct > e.max_income_median_pct) fails.push(`소득 기준중위 ${pct.toFixed(0)}% > 요건 ${e.max_income_median_pct.toFixed(0)}%`);
      }
      if (e.max_household_income != null && inc > e.max_household_income) fails.push(`부부합산 연소득 ${comma(inc)}원 > 요건 ${comma(e.max_household_income)}원`);
    }
  }
  if (e.requires_dual_income && p.employment !== "dual") fails.push("맞벌이 요건 불충족");
  if (e.requires_homeowner != null && e.requires_homeowner !== p.owns_home) fails.push(e.requires_homeowner ? "주택 보유 요건 불충족" : "무주택 요건 불충족");
  if (e.requires_mortgage && !p.has_mortgage) fails.push("주택담보대출 보유 요건 불충족");
  if (e.max_home_price != null) {
    if (p.home_price == null) unknown.push("주택 가격 미입력");
    else if (p.home_price > e.max_home_price) fails.push(`주택가격 ${comma(p.home_price)}원 > 요건 ${comma(e.max_home_price)}원`);
  }
  if (e.requires_high_risk && !p.high_risk_pregnancy) fails.push("고위험 임산부 해당 없음");
  for (const c of e.unverified_conditions || []) unknown.push(`원문 확인 필요 조건: ${c}`);
  return [fails, unknown];
}

export function valueRatio(b: Benefit, p: Profile): number {
  if (b.value_type === "voucher") return b.cash_equivalent_ratio * p.voucher_ratio;
  if (b.value_type === "local_currency") return b.cash_equivalent_ratio * p.local_currency_ratio;
  return b.cash_equivalent_ratio;
}

function amountOf(b: Benefit, p: Profile): number {
  let a: number | null | undefined;
  if (b.amount_by_order) {
    a = b.amount_by_order[orderKey(p.birth_order)];
    if (a == null) throw new Fail("해당 출산 순위 지원금 없음");
  } else a = b.amount;
  if (a == null) throw new Unknown("지원 금액 미확인");
  return a * (b.per_child ? p.multiples : 1);
}

function installmentsOf(b: Benefit, p: Profile): Installment[] {
  let lst: Installment[] | null | undefined;
  if (b.installments_by_order) {
    lst = b.installments_by_order[orderKey(p.birth_order)];
    if (lst == null) throw new Fail("해당 출산 순위 분할지급 없음");
  } else lst = b.installments;
  if (!lst || !lst.length) throw new Unknown("분할 지급 일정 미확인");
  const mult = b.per_child ? p.multiples : 1;
  return lst.map((i) => ({ offset_months: i.offset_months, amount: i.amount * mult }));
}

function qualifyPerson(stays: Stay[], scope: string, r: Residency, ctx: EvalContext): [D, D | null, string] {
  const need = r.min_months_before_anchor || 0;
  if (r.anchor === "application") {
    const deadline = addMonths(ctx.birth, r.application_deadline_months || 0);
    let best: [D, D | null] | null = null;
    for (const s of stays) {
      const seg = continuousInScope(stays, scope, s.start, ctx.parents);
      if (!seg) continue;
      const [start, end] = seg;
      if (start === UNKNOWN_START && need > 0) throw new Unknown("현 거주지 전입일 미입력 — 거주기간 요건 판정 불가");
      const a = addMonths(start, need);
      const d = ctx.birth > a ? ctx.birth : a;
      if (d <= deadline && (end == null || d < end) && (best == null || d < best[0])) best = [d, end];
    }
    if (best == null) throw new Fail(`출생 후 신청기한(${deadline}) 내에 거주 ${need}개월 요건을 충족하며 신청할 수 있는 시점 없음`);
    return [best[0], best[1], `신청일 ${best[0]} 기준 거주 ${need}개월 이상 충족`];
  }
  const anchor = r.anchor === "birth" ? ctx.birth : ctx.preg_confirm;
  const label = r.anchor === "birth" ? "출생일" : "임신확인일";
  const seg = continuousInScope(stays, scope, anchor, ctx.parents);
  if (!seg) throw new Fail(`${label}(${anchor})에 해당 지역 주민등록·실거주 아님`);
  const [start, end] = seg;
  if (start === UNKNOWN_START && need > 0) throw new Unknown("현 거주지 전입일 미입력 — 거주기간 요건 판정 불가");
  const pre = monthsBetween(start, anchor);
  if (pre >= need) return [anchor, end, `${label} 전 거주 ${pre}개월 ≥ 요건 ${need}개월`];
  if (r.post_fulfillment_allowed) {
    const q = addMonths(r.post_fulfillment_from === "anchor" ? anchor : start, need);
    const deadline = addMonths(anchor, r.post_fulfillment_deadline_months || 0);
    if (q > deadline) throw new Fail(`${label} 전 거주 ${pre}개월, 사후충족 기한(${deadline}) 내 ${need}개월 도달 불가`);
    if (end != null && end < q) throw new Fail(`사후충족 완료일(${q}) 전에 전출`);
    return [q, end, `${label} 전 ${pre}개월 거주, ${q}에 ${need}개월 사후 충족`];
  }
  throw new Fail(`${label} 전 거주 ${pre}개월 < 요건 ${need}개월 (사후 충족 불허)`);
}

export function evaluatePolicy(policy: PolicyRule, ctx: EvalContext, mother: Stay[], father: Stay[]): PolicyResult {
  const res: PolicyResult = { policy, status: "eligible", reasons: [], notes: [], risks: [], events: [], qualify_date: null, lost_amount: 0 };
  const p = ctx.profile;
  const b = policy.benefit;
  if (b.kind === "calculator" && (b.calculator === "parental_leave" || b.calculator === "maternity_leave")) {
    res.status = "separate";
    res.notes.push("육아휴직 계획 최적화에서 별도 계산");
    return res;
  }
  if (b.kind === "info") {
    res.status = "unknown";
    res.reasons.push("지원 내용이 정량화되지 않음(정보 제공용)");
    return res;
  }
  const [fails, unknown] = checkStatic(policy.eligibility, ctx);
  if (fails.length) {
    res.status = "ineligible";
    res.reasons = fails;
    return res;
  }
  const r = policy.residency;
  let q: D = r.anchor !== "pregnancy" ? ctx.birth : ctx.preg_confirm;
  let end: D | null = null;
  const isLocal = policy.region_code != null;
  if (isLocal) for (const m of missingResidencyFields(r)) unknown.push(`거주요건 미확인: ${m}`);
  if (unknown.length) {
    res.status = "unknown";
    res.reasons = unknown;
    return res;
  }

  try {
    if (isLocal) {
      const scope = policy.region_code as string;
      if (r.who === "mother") {
        const [qq, ee, note] = qualifyPerson(mother, scope, r, ctx);
        q = qq; end = ee;
        res.notes.push("모(자녀 동일세대): " + note);
      } else if (r.who === "both") {
        const [qm, em, nm] = qualifyPerson(mother, scope, r, ctx);
        let qf: D, ef: D | null, nf: string;
        try {
          [qf, ef, nf] = qualifyPerson(father, scope, r, ctx);
        } catch (ex) {
          if (ex instanceof Fail) throw new Fail(`부모 모두 거주 요건 — 부: ${ex.message}`);
          throw ex;
        }
        q = qm > qf ? qm : qf;
        const ends = [em, ef].filter((x): x is D => x != null);
        end = ends.length ? ends.reduce((a, c) => (a < c ? a : c)) : null;
        res.notes.push("모: " + nm, "부: " + nf);
      } else {
        let best: [string, [D, D | null, string]] | null = null;
        const errs: string[] = [];
        for (const [who, st] of [["모", mother], ["부", father]] as [string, Stay[]][]) {
          try {
            const cand = qualifyPerson(st, scope, r, ctx);
            if (best == null || cand[0] < best[1][0]) best = [who, cand];
          } catch (ex) {
            if (ex instanceof Fail) errs.push(`${who}: ${ex.message}`);
            else throw ex;
          }
        }
        if (best == null) throw new Fail(errs.join(" / "));
        [q, end] = best[1];
        res.notes.push(`${best[0]} 기준: ${best[1][2]}`);
      }
    }
    res.qualify_date = q;
    const ratio = valueRatio(b, p);
    const stop = !!(isLocal && r.stop_on_move);
    const resident = (d: D) => end == null || d < end;
    const add = (d: D, amt: number, note = "") => {
      if (d > ctx.horizon_end) return;
      res.events.push(ev(d, amt, pyRound(amt * ratio), "benefit", policy.category, policy.title, b.value_type, policy.id, note));
    };

    if (b.kind === "lump") {
      const amt = amountOf(b, p);
      const d = addMonths(q, b.payment_delay_months);
      if (stop && !resident(d)) {
        res.lost_amount += amt;
        throw new Fail(`지급 예정일(${d}) 전 전출`);
      }
      add(d, amt);
    } else if (b.kind === "installments") {
      const insts = installmentsOf(b, p);
      for (let i = 0; i < insts.length; i++) {
        const a = addMonths(ctx.birth, insts[i].offset_months);
        const d = a > q ? a : q;
        if (stop && !resident(d)) {
          const lost = insts.slice(i).reduce((s, x) => s + x.amount, 0);
          res.lost_amount += lost;
          res.risks.push(`${end} 전출로 이후 분할금 ${comma(lost)}원 미지급`);
          break;
        }
        add(d, insts[i].amount, `${i + 1}회차`);
      }
    } else if (b.kind === "monthly" || b.kind === "annual") {
      const step = b.kind === "monthly" ? 1 : 12;
      const tiers: [number, number, number][] = b.tiers
        ? b.tiers.map((t) => [t.from_month, t.to_month, t.amount * (b.per_child ? p.multiples : 1)])
        : [[b.start_month, b.end_month, amountOf(b, p)]];
      let missed = 0;
      let stopped = false;
      for (const [frm, to, amt] of tiers) {
        for (let m = frm; m <= to; m += step) {
          const d = addMonths(ctx.birth, m);
          if (d < q) {
            missed += amt;
            continue;
          }
          if (stop && !resident(d)) {
            let remaining = 0;
            for (const [f2, t2, a2] of tiers) for (let mm = f2; mm <= t2; mm += step) if (addMonths(ctx.birth, mm) >= d) remaining += a2;
            res.lost_amount += remaining;
            res.risks.push(`${end} 전출로 이후 ${comma(remaining)}원 미지급`);
            stopped = true;
            break;
          }
          add(d, amt, `자녀 ${m}개월`);
        }
        if (stopped) break;
      }
      if (missed) res.notes.push(`요건 충족일(${q}) 이전 해당분 ${comma(missed)}원은 소급 불가로 가정하지 않고 제외(원문 확인)`);
    } else if (b.kind === "calculator" && b.calculator === "newborn_mortgage") {
      newbornMortgage(res, b, ctx);
    } else {
      throw new Unknown(`지원 형태(${b.kind}/${b.calculator}) 계산 규칙 없음`);
    }

    if (isLocal && r.clawback_if_moved_within_months && end != null) {
      const limit = addMonths(ctx.birth, r.clawback_if_moved_within_months);
      if (end < limit) {
        const paid = res.events.filter((e) => e.date < end!).reduce((s, e) => s + e.amount, 0);
        if (paid) {
          const claw = pyRound(paid * r.clawback_ratio);
          res.events.push(ev(end, -claw, -claw, "clawback", policy.category, policy.title, "cash", policy.id, `출생 후 ${r.clawback_if_moved_within_months}개월 내 전출 환수`));
          res.risks.push(`${end} 전출 → 기지급액 ${comma(claw)}원 환수 대상`);
        }
      }
    }
    if (!res.events.length && res.status === "eligible") res.notes.push("분석기간 내 지급 이벤트 없음");
  } catch (ex) {
    if (ex instanceof Fail) {
      res.status = "ineligible"; res.reasons = [ex.message]; res.events = [];
    } else if (ex instanceof Unknown) {
      res.status = "unknown"; res.reasons = [ex.message]; res.events = [];
    } else throw ex;
  }
  return res;
}

function newbornMortgage(res: PolicyResult, b: Benefit, ctx: EvalContext) {
  const p = ctx.profile;
  if (!p.has_mortgage) throw new Fail("주택담보대출 없음");
  if (p.mortgage_balance == null || p.mortgage_rate_pct == null) throw new Unknown("대출 잔액·금리 미입력");
  const special = b.params.special_rate_pct;
  const years = b.params.years;
  if (special == null || years == null) throw new Unknown("특례 금리·기간 미확인");
  const cap = b.params.max_balance || p.mortgage_balance;
  const principal = Math.min(p.mortgage_balance, cap);
  const monthly = pyRound((principal * (p.mortgage_rate_pct - special)) / 100 / 12);
  if (monthly <= 0) throw new Fail(`현재 금리 ${p.mortgage_rate_pct}% ≤ 특례 금리 ${special}%`);
  const start = addMonths(ctx.birth, b.params.start_after_birth_months ?? 3);
  for (let m = 0; m < Math.trunc(years * 12); m++) {
    const d = addMonths(start, m);
    if (d > ctx.horizon_end) break;
    res.events.push(ev(d, monthly, monthly, "benefit", res.policy.category, res.policy.title, "interest_subsidy", res.policy.id, "이자 절감액"));
  }
  res.notes.push("원금 상환에 따른 잔액 감소를 반영하지 않은 상한 추정치. 대환 요건(주택가액·전용면적·소득·대출 용도)은 취급은행 심사 필요");
}

export function resolveDuplicates(policies: PolicyRule[]): [PolicyRule[], [PolicyRule, PolicyRule][]] {
  const kept: Record<string, PolicyRule> = {};
  const dropped: [PolicyRule, PolicyRule][] = [];
  const out: PolicyRule[] = [];
  const sorted = [...policies].sort((a, b) => (STATUS_RANK[b.data_status] || 0) - (STATUS_RANK[a.data_status] || 0) || a.id - b.id);
  for (const pol of sorted) {
    if (pol.dedupe_key) {
      if (kept[pol.dedupe_key]) {
        dropped.push([pol, kept[pol.dedupe_key]]);
        continue;
      }
      kept[pol.dedupe_key] = pol;
    }
    out.push(pol);
  }
  return [out, dropped];
}

export function resolveExclusive(results: PolicyResult[]) {
  const groups = new Map<string, PolicyResult[]>();
  for (const r of results)
    if (r.status === "eligible" && r.policy.exclusive_group) {
      if (!groups.has(r.policy.exclusive_group)) groups.set(r.policy.exclusive_group, []);
      groups.get(r.policy.exclusive_group)!.push(r);
    }
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    members.sort((a, b) => totalValue(b) - totalValue(a));
    const w = members[0];
    for (const l of members.slice(1)) {
      l.status = "exclusive_lost";
      l.reasons = [`중복 수급 불가 그룹 '${l.policy.exclusive_group}' — '${w.policy.title}' 선택`];
    }
  }
}

export const horizonEnd = (birth: D, years: number) => addDays(addMonths(birth, years * 12), -1);
