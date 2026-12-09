"""출산전후휴가·육아휴직(6+6 부모육아휴직제 포함) 계산. 거주지와 무관하므로 별도로 최적화한다."""

from dataclasses import dataclass, field
from datetime import date, timedelta

from .constants import (
    LEAVE_6_6_CAPS,
    LEAVE_6_6_CHILD_AGE_LIMIT_MONTHS,
    LEAVE_BASE_MAX_MONTHS,
    LEAVE_EXTENDED_MAX_MONTHS,
    LEAVE_FLOOR,
    LEAVE_GENERAL,
    MATERNITY_MONTHLY_CAP,
)
from .dates import add_months
from .evaluate import Event
from .profile import ProfileData

MOTHER_LEAVE_START_MONTH = 2  # 출산전후휴가(출산 후 45일) 종료 직후 시작으로 가정


@dataclass
class LeavePlan:
    mother_months: int
    father_months: int
    father_start_month: int  # 자녀 개월령


@dataclass
class LeaveResult:
    plan: LeavePlan
    valid: bool = True
    status: str = "ok"  # ok | invalid | unknown
    six_plus_six: bool = False
    gov_benefit: int = 0
    wage_foregone: int = 0
    events: list[Event] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)

    @property
    def net(self) -> int:
        return self.gov_benefit - self.wage_foregone


def _general(month_idx: int, wage: int) -> int:
    for rng, rate, cap in LEAVE_GENERAL:
        if month_idx in rng:
            return max(min(round(wage * rate), cap), min(LEAVE_FLOOR, wage) if wage else LEAVE_FLOOR)
    return 0


def evaluate_leave(plan: LeavePlan, p: ProfileData, birth: date) -> LeaveResult:
    res = LeaveResult(plan=plan)
    both3 = plan.mother_months >= 3 and plan.father_months >= 3
    max_m = LEAVE_EXTENDED_MAX_MONTHS if both3 else LEAVE_BASE_MAX_MONTHS
    if plan.mother_months > max_m or plan.father_months > max_m:
        res.valid, res.status = False, "invalid"
        res.notes.append(f"1인당 최대 {max_m}개월(부모 모두 3개월 이상 사용 시 18개월)")
        return res
    if plan.mother_months and not p.mother_insured:
        res.valid, res.status = False, "invalid"
        res.notes.append("모 고용보험 미가입 — 육아휴직급여 대상 아님")
        return res
    if plan.father_months and not p.father_insured:
        res.valid, res.status = False, "invalid"
        res.notes.append("부 고용보험 미가입 — 육아휴직급여 대상 아님")
        return res

    need_m = p.mother_insured
    need_f = plan.father_months > 0
    if (need_m and p.mother_monthly_wage is None) or (need_f and p.father_monthly_wage is None):
        res.status = "unknown"
        res.notes.append("통상임금 미입력 — 휴직급여 계산 불가")
        return res

    res.six_plus_six = (
        plan.mother_months >= 1
        and plan.father_months >= 1
        and MOTHER_LEAVE_START_MONTH < LEAVE_6_6_CHILD_AGE_LIMIT_MONTHS
        and plan.father_start_month < LEAVE_6_6_CHILD_AGE_LIMIT_MONTHS
    )

    def ev(d: date, amt: int, kind: str, title: str, note: str = "") -> None:
        res.events.append(Event(d, amt, amt, kind, "leave", title, "cash", None, note))

    # 출산전후휴가(모): 90일. 보험 지급분 = 우선지원대상기업 90일, 대규모기업 마지막 30일(상한 적용).
    if p.mother_insured and p.mother_monthly_wage:
        w = p.mother_monthly_wage
        covered = min(w, MATERNITY_MONTHLY_CAP)
        start = birth - timedelta(days=45)
        if p.mother_employer_size == "priority":
            # 최초 60일: 보험급여 + 사업주 차액 보전 = 통상임금 → 사업주 미지급분(=보험급여분)만 임금 미수령
            for i in range(3):
                ev(add_months(start, i), covered, "leave_benefit", "출산전후휴가급여")
            for i in range(2):
                ev(add_months(start, i), -covered, "wage_foregone", "출산전후휴가 사업주 미지급분(보험급여로 대체)")
        else:
            ev(add_months(start, 2), covered, "leave_benefit", "출산전후휴가급여", "최초 60일은 사업주 유급")
        ev(add_months(start, 2), -w, "wage_foregone", "출산전후휴가 마지막 30일 임금 미수령")
        res.notes.append("출산전후휴가 최초 60일 통상임금 보전(사업주) 가정")

    def run(who: str, months: int, start_month: int, wage: int) -> None:
        for i in range(1, months + 1):
            d = add_months(birth, start_month + i - 1)
            if res.six_plus_six and i <= 6:
                amt = min(wage, LEAVE_6_6_CAPS[i - 1])
                note = "6+6 부모육아휴직제"
            else:
                amt = _general(i, wage)
                note = "일반 육아휴직급여"
            ev(d, amt, "leave_benefit", f"육아휴직급여({who})", note)
            ev(d, -wage, "wage_foregone", f"육아휴직 임금 미수령({who})")

    if plan.mother_months:
        run("모", plan.mother_months, MOTHER_LEAVE_START_MONTH, p.mother_monthly_wage or 0)
    if plan.father_months:
        run("부", plan.father_months, plan.father_start_month, p.father_monthly_wage or 0)

    res.gov_benefit = sum(e.amount for e in res.events if e.kind == "leave_benefit")
    res.wage_foregone = -sum(e.amount for e in res.events if e.kind == "wage_foregone")
    res.notes.append("배우자 출산휴가(20일)·육아기 근로시간 단축은 미반영")
    return res


def enumerate_plans(p: ProfileData) -> list[LeavePlan]:
    c = p.leave
    plans = []
    for m in range(c.mother_min_months, c.mother_max_months + 1):
        for f in range(c.father_min_months, c.father_max_months + 1):
            starts = {0} if f == 0 else {0, MOTHER_LEAVE_START_MONTH, MOTHER_LEAVE_START_MONTH + m}
            for s in sorted(starts):
                plans.append(LeavePlan(m, f, s))
    return plans


def best_leave(p: ProfileData, birth: date) -> tuple[LeaveResult | None, list[LeaveResult]]:
    results = [evaluate_leave(pl, p, birth) for pl in enumerate_plans(p)]
    ok = [r for r in results if r.status == "ok"]
    if not ok:
        return None, results
    key = (lambda r: (r.net, r.plan.mother_months + r.plan.father_months)) if p.leave.objective == "net_cash" else (lambda r: (r.gov_benefit, r.net))
    ok.sort(key=key, reverse=True)
    return ok[0], ok
