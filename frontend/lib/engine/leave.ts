// Python app/engine/leave.py 이식
import {
  LEAVE_6_6_CAPS,
  LEAVE_6_6_CHILD_AGE_LIMIT_MONTHS,
  LEAVE_BASE_MAX_MONTHS,
  LEAVE_EXTENDED_MAX_MONTHS,
  LEAVE_FLOOR,
  LEAVE_GENERAL,
  MATERNITY_MONTHLY_CAP,
} from "./constants";
import { addDays, addMonths, pyRound, type D } from "./dates";
import { ev, type Event } from "./evaluate";
import type { Profile } from "./types";

export const MOTHER_LEAVE_START_MONTH = 2;

export interface LeavePlan { mother_months: number; father_months: number; father_start_month: number }
export interface LeaveResult {
  plan: LeavePlan;
  valid: boolean;
  status: "ok" | "invalid" | "unknown";
  six_plus_six: boolean;
  gov_benefit: number;
  wage_foregone: number;
  events: Event[];
  notes: string[];
}
export const leaveNet = (r: LeaveResult) => r.gov_benefit - r.wage_foregone;

function general(i: number, wage: number): number {
  for (const [from, to, rate, cap] of LEAVE_GENERAL) {
    if (i >= from && i <= to) return Math.max(Math.min(pyRound(wage * rate), cap), wage ? Math.min(LEAVE_FLOOR, wage) : LEAVE_FLOOR);
  }
  return 0;
}

export function evaluateLeave(plan: LeavePlan, p: Profile, birth: D): LeaveResult {
  const res: LeaveResult = { plan, valid: true, status: "ok", six_plus_six: false, gov_benefit: 0, wage_foregone: 0, events: [], notes: [] };
  const both3 = plan.mother_months >= 3 && plan.father_months >= 3;
  const maxM = both3 ? LEAVE_EXTENDED_MAX_MONTHS : LEAVE_BASE_MAX_MONTHS;
  const invalid = (n: string) => {
    res.valid = false;
    res.status = "invalid";
    res.notes.push(n);
    return res;
  };
  if (plan.mother_months > maxM || plan.father_months > maxM) return invalid(`1인당 최대 ${maxM}개월(부모 모두 3개월 이상 사용 시 18개월)`);
  if (plan.mother_months && !p.mother_insured) return invalid("모 고용보험 미가입 — 육아휴직급여 대상 아님");
  if (plan.father_months && !p.father_insured) return invalid("부 고용보험 미가입 — 육아휴직급여 대상 아님");
  const needM = p.mother_insured;
  const needF = plan.father_months > 0;
  if ((needM && p.mother_monthly_wage == null) || (needF && p.father_monthly_wage == null)) {
    res.status = "unknown";
    res.notes.push("통상임금 미입력 — 휴직급여 계산 불가");
    return res;
  }
  res.six_plus_six =
    plan.mother_months >= 1 && plan.father_months >= 1 && MOTHER_LEAVE_START_MONTH < LEAVE_6_6_CHILD_AGE_LIMIT_MONTHS && plan.father_start_month < LEAVE_6_6_CHILD_AGE_LIMIT_MONTHS;
  const add = (d: D, amt: number, kind: string, title: string, note = "") => res.events.push(ev(d, amt, amt, kind, "leave", title, "cash", null, note));

  if (p.mother_insured && p.mother_monthly_wage) {
    const w = p.mother_monthly_wage;
    const covered = Math.min(w, MATERNITY_MONTHLY_CAP);
    const start = addDays(birth, -45);
    if (p.mother_employer_size === "priority") {
      for (let i = 0; i < 3; i++) add(addMonths(start, i), covered, "leave_benefit", "출산전후휴가급여");
      for (let i = 0; i < 2; i++) add(addMonths(start, i), -covered, "wage_foregone", "출산전후휴가 사업주 미지급분(보험급여로 대체)");
    } else add(addMonths(start, 2), covered, "leave_benefit", "출산전후휴가급여", "최초 60일은 사업주 유급");
    add(addMonths(start, 2), -w, "wage_foregone", "출산전후휴가 마지막 30일 임금 미수령");
    res.notes.push("출산전후휴가 최초 60일 통상임금 보전(사업주) 가정");
  }
  const run = (who: string, months: number, startMonth: number, wage: number) => {
    for (let i = 1; i <= months; i++) {
      const d = addMonths(birth, startMonth + i - 1);
      let amt: number, note: string;
      if (res.six_plus_six && i <= 6) {
        amt = Math.min(wage, LEAVE_6_6_CAPS[i - 1]);
        note = "6+6 부모육아휴직제";
      } else {
        amt = general(i, wage);
        note = "일반 육아휴직급여";
      }
      add(d, amt, "leave_benefit", `육아휴직급여(${who})`, note);
      add(d, -wage, "wage_foregone", `육아휴직 임금 미수령(${who})`);
    }
  };
  if (plan.mother_months) run("모", plan.mother_months, MOTHER_LEAVE_START_MONTH, p.mother_monthly_wage || 0);
  if (plan.father_months) run("부", plan.father_months, plan.father_start_month, p.father_monthly_wage || 0);
  res.gov_benefit = res.events.filter((e) => e.kind === "leave_benefit").reduce((s, e) => s + e.amount, 0);
  res.wage_foregone = -res.events.filter((e) => e.kind === "wage_foregone").reduce((s, e) => s + e.amount, 0);
  res.notes.push("배우자 출산휴가(20일)·육아기 근로시간 단축은 미반영");
  return res;
}

export function enumeratePlans(p: Profile): LeavePlan[] {
  const c = p.leave;
  const plans: LeavePlan[] = [];
  for (let m = c.mother_min_months; m <= c.mother_max_months; m++)
    for (let f = c.father_min_months; f <= c.father_max_months; f++) {
      const starts = f === 0 ? [0] : [...new Set([0, MOTHER_LEAVE_START_MONTH, MOTHER_LEAVE_START_MONTH + m])].sort((a, b) => a - b);
      for (const s of starts) plans.push({ mother_months: m, father_months: f, father_start_month: s });
    }
  return plans;
}

export function bestLeave(p: Profile, birth: D): [LeaveResult | null, LeaveResult[]] {
  const results = enumeratePlans(p).map((pl) => evaluateLeave(pl, p, birth));
  const ok = results.filter((r) => r.status === "ok");
  if (!ok.length) return [null, results];
  const key = p.leave.objective === "net_cash" ? (r: LeaveResult) => [leaveNet(r), r.plan.mother_months + r.plan.father_months] : (r: LeaveResult) => [r.gov_benefit, leaveNet(r)];
  ok.sort((a, b) => {
    const ka = key(a), kb = key(b);
    return kb[0] - ka[0] || kb[1] - ka[1];
  });
  return [ok[0], ok];
}
