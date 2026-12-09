"""정책 1건을 가구·거주 타임라인에 대해 판정하고 지급 이벤트를 생성한다.

판정 결과는 세 가지다.
- eligible   : 원문 요건이 모두 확인되었고 충족
- ineligible : 확인된 요건을 충족하지 못함(사유 표시)
- unknown    : 판정에 필요한 요건·금액·가구정보가 확인되지 않음 → 합산 제외, 누락 항목 표시
"""

from dataclasses import dataclass, field
from datetime import date, timedelta

from .constants import MEDIAN_INCOME_2026
from .dates import add_months, months_between
from .profile import ProfileData
from .residence import Stay, continuous_in_scope
from .rules import Benefit, Eligibility, Installment, PolicyRule, Residency, missing_residency_fields


@dataclass
class Event:
    date: date
    amount: int  # 액면 금액(비용·환수는 음수)
    value: int  # 현금 환산 가치
    kind: str  # benefit | clawback | cost | leave_benefit | wage_foregone
    category: str
    title: str
    value_type: str = "cash"
    policy_id: int | None = None
    note: str = ""


@dataclass
class PolicyResult:
    policy: PolicyRule
    status: str  # eligible | ineligible | unknown | duplicate | exclusive_lost | separate
    reasons: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)
    risks: list[str] = field(default_factory=list)
    events: list[Event] = field(default_factory=list)
    qualify_date: date | None = None
    lost_amount: int = 0  # 전출 등으로 받지 못하게 되는 금액

    @property
    def total_value(self) -> int:
        return sum(e.value for e in self.events) if self.status == "eligible" else 0

    @property
    def total_amount(self) -> int:
        return sum(e.amount for e in self.events) if self.status == "eligible" else 0


@dataclass
class EvalContext:
    profile: ProfileData
    birth: date
    preg_confirm: date
    today: date
    horizon_end: date
    parents: dict[str, str | None]


UNKNOWN_START = date(1900, 1, 1)  # 전입일 미입력 표식


class _Unknown(Exception):
    pass


class _Fail(Exception):
    pass


def order_key(order: int) -> str:
    return "3+" if order >= 3 else str(order)


def check_static(e: Eligibility, ctx: EvalContext) -> tuple[list[str], list[str]]:
    fails: list[str] = []
    unknown: list[str] = []
    p = ctx.profile
    if e.birth_orders is not None and min(p.birth_order, 3) not in e.birth_orders:
        fails.append(f"출산 순위 요건 불충족(대상: {e.birth_orders})")
    if e.child_born_from and ctx.birth < e.child_born_from:
        fails.append(f"적용 대상 출생일({e.child_born_from}) 이전 출생")
    if e.child_born_until and ctx.birth > e.child_born_until:
        fails.append(f"적용 대상 출생일({e.child_born_until}) 이후 출생 — 경과규정·개정 확인 필요")
    if e.max_income_median_pct is not None or e.max_household_income is not None:
        inc = p.annual_income()
        if inc is None:
            unknown.append("가구 소득 미입력(소득기준 판정 불가)")
        else:
            if e.max_income_median_pct is not None:
                size = min(max(p.household_size_after_birth(), 1), 6)
                pct = inc / 12 / MEDIAN_INCOME_2026[size] * 100
                if pct > e.max_income_median_pct:
                    fails.append(f"소득 기준중위 {pct:.0f}% > 요건 {e.max_income_median_pct:.0f}%")
            if e.max_household_income is not None and inc > e.max_household_income:
                fails.append(f"부부합산 연소득 {inc:,}원 > 요건 {e.max_household_income:,}원")
    if e.requires_dual_income and p.employment != "dual":
        fails.append("맞벌이 요건 불충족")
    if e.requires_homeowner is not None and e.requires_homeowner != p.owns_home:
        fails.append("주택 보유 요건 불충족" if e.requires_homeowner else "무주택 요건 불충족")
    if e.requires_mortgage and not p.has_mortgage:
        fails.append("주택담보대출 보유 요건 불충족")
    if e.max_home_price is not None:
        if p.home_price is None:
            unknown.append("주택 가격 미입력")
        elif p.home_price > e.max_home_price:
            fails.append(f"주택가격 {p.home_price:,}원 > 요건 {e.max_home_price:,}원")
    if e.requires_high_risk and not p.high_risk_pregnancy:
        fails.append("고위험 임산부 해당 없음")
    for c in e.unverified_conditions:
        unknown.append(f"원문 확인 필요 조건: {c}")
    return fails, unknown


def value_ratio(b: Benefit, p: ProfileData) -> float:
    if b.value_type == "voucher":
        return b.cash_equivalent_ratio * p.voucher_ratio
    if b.value_type == "local_currency":
        return b.cash_equivalent_ratio * p.local_currency_ratio
    return b.cash_equivalent_ratio


def _amount(b: Benefit, p: ProfileData) -> int:
    if b.amount_by_order:
        a = b.amount_by_order.get(order_key(p.birth_order))
        if a is None:
            raise _Fail("해당 출산 순위 지원금 없음")
    else:
        a = b.amount
    if a is None:
        raise _Unknown("지원 금액 미확인")
    return a * (p.multiples if b.per_child else 1)


def _installments(b: Benefit, p: ProfileData) -> list[Installment]:
    if b.installments_by_order:
        lst = b.installments_by_order.get(order_key(p.birth_order))
        if lst is None:
            raise _Fail("해당 출산 순위 분할지급 없음")
    else:
        lst = b.installments
    if not lst:
        raise _Unknown("분할 지급 일정 미확인")
    mult = p.multiples if b.per_child else 1
    return [Installment(offset_months=i.offset_months, amount=i.amount * mult) for i in lst]


def _qualify_person(stays: list[Stay], scope: str, r: Residency, ctx: EvalContext) -> tuple[date, date | None, str]:
    need = r.min_months_before_anchor or 0
    if r.anchor == "application":
        deadline = add_months(ctx.birth, r.application_deadline_months or 0)
        best: tuple[date, date | None] | None = None
        for s in stays:
            seg = continuous_in_scope(stays, scope, s.start, ctx.parents)
            if not seg:
                continue
            start, end = seg
            if start == UNKNOWN_START and need > 0:
                raise _Unknown("현 거주지 전입일 미입력 — 거주기간 요건 판정 불가")
            d = max(ctx.birth, add_months(start, need))
            if d <= deadline and (end is None or d < end) and (best is None or d < best[0]):
                best = (d, end)
        if best is None:
            raise _Fail(f"출생 후 신청기한({deadline}) 내에 거주 {need}개월 요건을 충족하며 신청할 수 있는 시점 없음")
        return best[0], best[1], f"신청일 {best[0]} 기준 거주 {need}개월 이상 충족"

    anchor = ctx.birth if r.anchor == "birth" else ctx.preg_confirm
    label = "출생일" if r.anchor == "birth" else "임신확인일"
    seg = continuous_in_scope(stays, scope, anchor, ctx.parents)
    if not seg:
        raise _Fail(f"{label}({anchor})에 해당 지역 주민등록·실거주 아님")
    start, end = seg
    if start == UNKNOWN_START and need > 0:
        raise _Unknown("현 거주지 전입일 미입력 — 거주기간 요건 판정 불가")
    pre = months_between(start, anchor)
    if pre >= need:
        return anchor, end, f"{label} 전 거주 {pre}개월 ≥ 요건 {need}개월"
    if r.post_fulfillment_allowed:
        q = add_months(anchor if r.post_fulfillment_from == "anchor" else start, need)
        deadline = add_months(anchor, r.post_fulfillment_deadline_months or 0)
        if q > deadline:
            raise _Fail(f"{label} 전 거주 {pre}개월, 사후충족 기한({deadline}) 내 {need}개월 도달 불가")
        if end is not None and end < q:
            raise _Fail(f"사후충족 완료일({q}) 전에 전출")
        return q, end, f"{label} 전 {pre}개월 거주, {q}에 {need}개월 사후 충족"
    raise _Fail(f"{label} 전 거주 {pre}개월 < 요건 {need}개월 (사후 충족 불허)")


def evaluate_policy(policy: PolicyRule, ctx: EvalContext, mother: list[Stay], father: list[Stay]) -> PolicyResult:
    res = PolicyResult(policy=policy, status="eligible")
    p = ctx.profile
    b = policy.benefit
    if b.kind == "calculator" and b.calculator in ("parental_leave", "maternity_leave"):
        res.status = "separate"
        res.notes.append("육아휴직 계획 최적화에서 별도 계산")
        return res
    if b.kind == "info":
        res.status = "unknown"
        res.reasons.append("지원 내용이 정량화되지 않음(정보 제공용)")
        return res

    fails, unknown = check_static(policy.eligibility, ctx)
    if fails:
        res.status, res.reasons = "ineligible", fails
        return res

    q = ctx.birth if policy.residency.anchor != "pregnancy" else ctx.preg_confirm
    end: date | None = None
    r = policy.residency
    is_local = policy.region_code is not None
    if is_local:
        missing = missing_residency_fields(r)
        if missing:
            unknown += [f"거주요건 미확인: {m}" for m in missing]
    if unknown:
        res.status, res.reasons = "unknown", unknown
        return res

    try:
        if is_local:
            scope = policy.region_code
            if r.who == "mother":
                q, end, note = _qualify_person(mother, scope, r, ctx)
                res.notes.append("모(자녀 동일세대): " + note)
            elif r.who == "both":
                qm, em, nm = _qualify_person(mother, scope, r, ctx)
                try:
                    qf, ef, nf = _qualify_person(father, scope, r, ctx)
                except _Fail as ex:
                    raise _Fail(f"부모 모두 거주 요건 — 부: {ex}")
                q = max(qm, qf)
                end = min([x for x in (em, ef) if x is not None], default=None)
                res.notes += ["모: " + nm, "부: " + nf]
            else:  # either
                best = None
                errs = []
                for who, st in (("모", mother), ("부", father)):
                    try:
                        cand = _qualify_person(st, scope, r, ctx)
                        if best is None or cand[0] < best[1][0]:
                            best = (who, cand)
                    except _Fail as ex:
                        errs.append(f"{who}: {ex}")
                if best is None:
                    raise _Fail(" / ".join(errs))
                q, end, note = best[1]
                res.notes.append(f"{best[0]} 기준: {note}")
        res.qualify_date = q

        ratio = value_ratio(b, p)
        stop = bool(is_local and r.stop_on_move)

        def resident(d: date) -> bool:
            return end is None or d < end

        def add(d: date, amt: int, note: str = "") -> None:
            if d > ctx.horizon_end:
                return
            res.events.append(Event(d, amt, round(amt * ratio), "benefit", policy.category, policy.title, b.value_type, policy.id, note))

        if b.kind == "lump":
            amt = _amount(b, p)
            d = add_months(q, b.payment_delay_months)
            if stop and not resident(d):
                res.lost_amount += amt
                raise _Fail(f"지급 예정일({d}) 전 전출")
            add(d, amt)
        elif b.kind == "installments":
            insts = _installments(b, p)
            for i, inst in enumerate(insts):
                d = max(add_months(ctx.birth, inst.offset_months), q)
                if stop and not resident(d):
                    lost = sum(x.amount for x in insts[i:])
                    res.lost_amount += lost
                    res.risks.append(f"{end} 전출로 이후 분할금 {lost:,}원 미지급")
                    break
                add(d, inst.amount, f"{i + 1}회차")
        elif b.kind in ("monthly", "annual"):
            step = 1 if b.kind == "monthly" else 12
            if b.tiers:
                tiers = [(t.from_month, t.to_month, t.amount * (p.multiples if b.per_child else 1)) for t in b.tiers]
            else:
                tiers = [(b.start_month, b.end_month, _amount(b, p))]
            missed = 0
            stopped = False
            for frm, to, amt in tiers:
                for m in range(frm, to + 1, step):
                    d = add_months(ctx.birth, m)
                    if d < q:
                        missed += amt
                        continue
                    if stop and not resident(d):
                        remaining = sum(a for f2, t2, a in tiers for mm in range(f2, t2 + 1, step) if add_months(ctx.birth, mm) >= d)
                        res.lost_amount += remaining
                        res.risks.append(f"{end} 전출로 이후 {remaining:,}원 미지급")
                        stopped = True
                        break
                    add(d, amt, f"자녀 {m}개월")
                if stopped:
                    break
            if missed:
                res.notes.append(f"요건 충족일({q}) 이전 해당분 {missed:,}원은 소급 불가로 가정하지 않고 제외(원문 확인)")
        elif b.kind == "calculator" and b.calculator == "newborn_mortgage":
            _newborn_mortgage(res, b, ctx)
        else:
            raise _Unknown(f"지원 형태({b.kind}/{b.calculator}) 계산 규칙 없음")

        if is_local and r.clawback_if_moved_within_months and end is not None:
            limit = add_months(ctx.birth, r.clawback_if_moved_within_months)
            if end < limit:
                paid = sum(e.amount for e in res.events if e.date < end)
                if paid:
                    claw = round(paid * r.clawback_ratio)
                    res.events.append(Event(end, -claw, -claw, "clawback", policy.category, policy.title, "cash", policy.id, f"출생 후 {r.clawback_if_moved_within_months}개월 내 전출 환수"))
                    res.risks.append(f"{end} 전출 → 기지급액 {claw:,}원 환수 대상")
        if not res.events and res.status == "eligible":
            res.notes.append("분석기간 내 지급 이벤트 없음")
    except _Fail as ex:
        res.status, res.reasons, res.events = "ineligible", [str(ex)], []
    except _Unknown as ex:
        res.status, res.reasons, res.events = "unknown", [str(ex)], []
    return res


def _newborn_mortgage(res: PolicyResult, b: Benefit, ctx: EvalContext) -> None:
    p = ctx.profile
    if not p.has_mortgage:
        raise _Fail("주택담보대출 없음")
    if p.mortgage_balance is None or p.mortgage_rate_pct is None:
        raise _Unknown("대출 잔액·금리 미입력")
    special = b.params.get("special_rate_pct")
    years = b.params.get("years")
    if special is None or years is None:
        raise _Unknown("특례 금리·기간 미확인")
    cap = b.params.get("max_balance") or p.mortgage_balance
    principal = min(p.mortgage_balance, cap)
    monthly = round(principal * (p.mortgage_rate_pct - special) / 100 / 12)
    if monthly <= 0:
        raise _Fail(f"현재 금리 {p.mortgage_rate_pct}% ≤ 특례 금리 {special}%")
    start = add_months(ctx.birth, b.params.get("start_after_birth_months", 3))
    for m in range(int(years * 12)):
        d = add_months(start, m)
        if d > ctx.horizon_end:
            break
        res.events.append(Event(d, monthly, monthly, "benefit", res.policy.category, res.policy.title, "interest_subsidy", res.policy.id, "이자 절감액"))
    res.notes.append("원금 상환에 따른 잔액 감소를 반영하지 않은 상한 추정치. 대환 요건(주택가액·전용면적·소득·대출 용도)은 취급은행 심사 필요")


def resolve_duplicates(policies: list[PolicyRule]) -> tuple[list[PolicyRule], list[tuple[PolicyRule, PolicyRule]]]:
    """같은 dedupe_key(동일 정책의 다중 수집본) 중 신뢰도가 가장 높은 1건만 남긴다."""
    from .rules import STATUS_RANK

    kept: dict[str, PolicyRule] = {}
    dropped: list[tuple[PolicyRule, PolicyRule]] = []
    out: list[PolicyRule] = []
    for pol in sorted(policies, key=lambda x: (-STATUS_RANK.get(x.data_status, 0), x.id)):
        if pol.dedupe_key:
            if pol.dedupe_key in kept:
                dropped.append((pol, kept[pol.dedupe_key]))
                continue
            kept[pol.dedupe_key] = pol
        out.append(pol)
    return out, dropped


def resolve_exclusive(results: list[PolicyResult]) -> None:
    """중복 수급 불가 그룹(exclusive_group)에서는 가치가 가장 큰 1건만 인정."""
    groups: dict[str, list[PolicyResult]] = {}
    for r in results:
        if r.status == "eligible" and r.policy.exclusive_group:
            groups.setdefault(r.policy.exclusive_group, []).append(r)
    for members in groups.values():
        if len(members) < 2:
            continue
        members.sort(key=lambda r: -r.total_value)
        winner = members[0]
        for loser in members[1:]:
            loser.status = "exclusive_lost"
            loser.reasons = [f"중복 수급 불가 그룹 '{loser.policy.exclusive_group}' — '{winner.policy.title}' 선택"]


def horizon_end(birth: date, years: int) -> date:
    return add_months(birth, years * 12) - timedelta(days=1)
