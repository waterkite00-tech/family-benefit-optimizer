"""거주(전입·전출 시기) × 육아휴직 계획 최적화.

탐색 방식: 검증 가능한 전수 탐색(exhaustive enumeration).
- 육아휴직 급여는 거주지와 무관하므로 분리해 최적화한 뒤 합산한다(분리 가능한 목적함수).
- 거주 시나리오 = 후보지역 × 전입일(오늘~출생 후 N개월, 월 단위) × 출생 후 체류기간 × 전입 형태(가구 전체/모·자녀).
- 각 시나리오는 모든 정책을 규칙대로 재판정하므로 결과마다 근거(충족/불충족/판단불가 사유)를 추적할 수 있다.
- 실거주가 불가능한 지역은 탐색에서 제외한다(위장전입은 위법·환수 대상이므로 고려하지 않음).
"""

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date

from .dates import add_months, first_of_month, months_between, pregnancy_confirm
from .evaluate import (
    UNKNOWN_START,
    EvalContext,
    Event,
    PolicyResult,
    evaluate_policy,
    horizon_end,
    resolve_duplicates,
    resolve_exclusive,
)
from .leave import LeaveResult, best_leave
from .profile import CandidateRegion, ProfileData
from .residence import Stay, is_within
from .rules import PolicyRule, missing_residency_fields

STAY_OPTIONS = [1, 3, 6, 12, 18, 24, 36, 48, 60]  # 출생 후 체류 개월(복귀 시점) 후보


@dataclass
class Scenario:
    key: str
    region_code: str
    mode: str  # baseline | household | mother_child
    move_date: date | None
    return_date: date | None
    results: list[PolicyResult]
    cost_events: list[Event] = field(default_factory=list)
    benefit_total: int = 0
    cost_total: int = 0
    net: int = 0
    npv: int = 0
    unknown_count: int = 0


def _npv(events: list[Event], today: date, rate_pct: float) -> float:
    if rate_pct <= 0:
        return float(sum(e.value for e in events))
    r = (1 + rate_pct / 100) ** (1 / 12) - 1
    return sum(e.value / (1 + r) ** max(months_between(today, e.date), 0) for e in events)


def _costs(p: ProfileData, cand: CandidateRegion, move: date, ret: date | None, mode: str, hz: date) -> list[Event]:
    ev: list[Event] = []
    if cand.moving_cost:
        ev.append(Event(move, -cand.moving_cost, -cand.moving_cost, "cost", "relocation", "전입 이사비"))
    if ret and cand.moving_cost:
        ev.append(Event(ret, -cand.moving_cost, -cand.moving_cost, "cost", "relocation", "복귀 이사비"))
    monthly = (0 if cand.relatives_free_housing else cand.monthly_rent) + cand.monthly_other_cost
    if mode == "household" and p.owns_home and p.home_region_code == p.current_region_code:
        monthly -= p.own_home_rental_income_monthly
    if monthly:
        d = move
        end = ret or hz
        while d < end:
            ev.append(Event(d, -monthly, -monthly, "cost", "housing", "전출 기간 월 추가비용(주거·통근 등)"))
            d = add_months(d, 1)
    return ev


def _timelines(p: ProfileData, target: str | None, move: date | None, ret: date | None, mode: str) -> tuple[list[Stay], list[Stay]]:
    cur = p.current_region_code
    since = p.current_residence_since or UNKNOWN_START
    if target is None or move is None:
        base = [Stay(cur, since, None)]
        return base, base
    moved = [Stay(cur, since, move), Stay(target, move, ret)]
    if ret:
        moved.append(Stay(cur, ret, None))
    father = moved if mode == "household" else [Stay(cur, since, None)]
    return moved, father


def requirement_feasibility(pol: PolicyRule, ctx: EvalContext, cand: CandidateRegion | None) -> dict:
    """해당 지역 정책의 요건을 '언제까지 전입하면 충족 가능한지' 판정. 요건 미확인 시 판단불가."""
    r = pol.residency
    missing = missing_residency_fields(r)
    out: dict = {"policy_id": pol.id, "title": pol.title, "region_code": pol.region_code}
    if missing:
        out.update(status="unknown", reason="요건 미확인: " + ", ".join(missing))
        return out
    need = r.min_months_before_anchor or 0
    if r.anchor == "application":
        latest = add_months(ctx.birth, (r.application_deadline_months or 0) - need)
        basis = f"출생 후 {r.application_deadline_months}개월 내 신청, 신청일 기준 {need}개월 거주"
    else:
        anchor = ctx.birth if r.anchor == "birth" else ctx.preg_confirm
        label = "출생일" if r.anchor == "birth" else "임신확인일"
        if r.post_fulfillment_allowed:
            latest = min(anchor, add_months(anchor, (r.post_fulfillment_deadline_months or 0) - need))
            basis = f"{label} 거주 + {label} 후 {r.post_fulfillment_deadline_months}개월 내 {need}개월 충족(사후충족)"
        else:
            latest = add_months(anchor, -need)
            basis = f"{label} 전 {need}개월 거주"
    earliest = max(ctx.today, cand.earliest_move_date) if cand and cand.earliest_move_date else ctx.today
    hold = 0
    if r.clawback_if_moved_within_months:
        hold = max(hold, r.clawback_if_moved_within_months)
    insts = pol.benefit.installments or []
    if r.stop_on_move and insts:
        hold = max(hold, max(i.offset_months for i in insts) + 1)
    if r.stop_on_move and pol.benefit.tiers:
        hold = max(hold, max(t.to_month for t in pol.benefit.tiers) + 1)
    hold_date = add_months(ctx.birth, hold) if hold else None
    # 가장 이른 전입일 기준으로 '전액 수령'에 필요한 최소 유지기간
    anchor_pt = ctx.birth if r.anchor != "pregnancy" else ctx.preg_confirm
    pts = [anchor_pt, add_months(earliest, need), hold_date]
    if r.post_fulfillment_from == "anchor" and add_months(earliest, need) > anchor_pt:
        pts.append(add_months(anchor_pt, need))  # 기준일 전 요건 미달 → 기준일부터 need 개월 유지 필요
    must_until = max([d for d in pts if d is not None])
    min_stay = months_between(earliest, must_until)
    status, reason = "feasible", None
    if latest < earliest:
        status, reason = "infeasible", f"전입 마감일 {latest} 이 이미 지났거나 전입 가능일({earliest}) 이후"
    elif cand and cand.max_stay_months is not None and cand.max_stay_months < min_stay:
        status = "partial" if cand.max_stay_months >= months_between(earliest, max(anchor_pt, add_months(earliest, need))) else "infeasible"
        reason = f"유지 가능 {cand.max_stay_months}개월 < 전액 수령 필요 {min_stay}개월" + (" (일부만 수령)" if status == "partial" else "")
    out.update(
        status=status,
        latest_move_in=latest.isoformat(),
        basis=basis,
        who={"mother": "모(자녀 동일세대)", "either": "부모 중 1인", "both": "부모 모두"}[r.who or "mother"],
        hold_until=hold_date.isoformat() if hold_date else None,
        min_stay_months_from_earliest=min_stay,
        reason=reason,
    )
    return out


def run_optimization(p: ProfileData, policies: list[PolicyRule], parents: dict[str, str | None], names: dict[str, str], top_n: int = 10) -> dict:
    today = p.today()
    birth = p.birth_date()
    ctx = EvalContext(p, birth, pregnancy_confirm(birth), today, horizon_end(birth, p.horizon_child_age_years), parents)

    active, dup_dropped = resolve_duplicates(policies)
    national = [x for x in active if x.region_code is None]
    local = [x for x in active if x.region_code is not None]

    base_m, base_f = _timelines(p, None, None, None, "baseline")
    national_results = [evaluate_policy(x, ctx, base_m, base_f) for x in national]

    def evaluate_scenario(target: str | None, cand: CandidateRegion | None, move: date | None, ret: date | None, mode: str) -> Scenario:
        m, f = _timelines(p, target, move, ret, mode)
        relevant = [x for x in local if is_within(p.current_region_code, x.region_code, parents) or (target and is_within(target, x.region_code, parents))]
        results = [evaluate_policy(x, ctx, m, f) for x in relevant]
        all_results = national_results + results
        # 중복 수급 불가 판정은 시나리오마다 새로 해야 하므로 국가 정책 결과는 복사본으로 다룬다
        all_results = [PolicyResult(r.policy, r.status, list(r.reasons), list(r.notes), list(r.risks), list(r.events), r.qualify_date, r.lost_amount) for r in all_results]
        resolve_exclusive(all_results)
        costs = _costs(p, cand, move, ret, mode, ctx.horizon_end) if cand and move else []
        benefit_events = [e for r in all_results if r.status == "eligible" for e in r.events]
        sc = Scenario(
            key=f"{target or 'base'}|{mode}|{move}|{ret}",
            region_code=target or p.current_region_code,
            mode=mode,
            move_date=move,
            return_date=ret,
            results=all_results,
            cost_events=costs,
        )
        sc.benefit_total = sum(e.value for e in benefit_events)
        sc.cost_total = -sum(e.value for e in costs)
        sc.net = sc.benefit_total - sc.cost_total
        sc.npv = round(_npv(benefit_events + costs, today, p.discount_rate_pct))
        sc.unknown_count = sum(1 for r in all_results if r.status == "unknown")
        return sc

    baseline = evaluate_scenario(None, None, None, None, "baseline")
    scenarios: list[Scenario] = [baseline]
    feasibility: list[dict] = []
    stay_curves: dict[str, dict[str, dict]] = {}

    last_move = add_months(birth, p.max_post_birth_move_months) if p.search_post_birth_moves else birth
    for cand in p.candidate_regions:
        if cand.region_code == p.current_region_code:
            continue
        region_pols = [x for x in local if is_within(cand.region_code, x.region_code, parents)]
        for pol in region_pols:
            feasibility.append({**requirement_feasibility(pol, ctx, cand), "candidate_region": cand.region_code,
                                "candidate_region_name": names.get(cand.region_code, cand.region_code)})
        if not cand.can_reside:
            continue
        start = max(today, cand.earliest_move_date) if cand.earliest_move_date else today
        moves = [start]
        d = add_months(first_of_month(start), 1)
        while d <= last_move:
            moves.append(d)
            d = add_months(d, 1)
        stay_opts: set[int | None] = {None, *STAY_OPTIONS}
        for pol in region_pols:
            r = pol.residency
            if r.clawback_if_moved_within_months:
                stay_opts.add(r.clawback_if_moved_within_months)
            insts = pol.benefit.installments or [i for lst in (pol.benefit.installments_by_order or {}).values() for i in lst]
            if insts:
                stay_opts.add(max(i.offset_months for i in insts) + 1)
            if pol.benefit.tiers:
                stay_opts.add(max(t.to_month for t in pol.benefit.tiers) + 1)
        modes = ["household"] + (["mother_child"] if cand.allow_mother_only else [])
        for mv in moves:
            rets: set[date | None] = set()
            for k in sorted(stay_opts, key=lambda x: (x is None, x or 0)):
                ret = add_months(birth, k) if k is not None else None
                if cand.max_stay_months is not None:
                    limit = add_months(mv, cand.max_stay_months)
                    # 유지 가능 기간을 넘는 시나리오는 '최대 유지 후 복귀'로 절단
                    if ret is None or ret > limit:
                        ret = limit
                if ret is not None and ret <= mv:
                    continue
                rets.add(ret)
            for ret in sorted(rets, key=lambda r: (r is None, r or date.min)):
                for mode in modes:
                    sc = evaluate_scenario(cand.region_code, cand, mv, ret, mode)
                    scenarios.append(sc)
                    # 곡선 x축: 출생 후 유지 개월(복귀 시점). 같은 x 에서는 가장 유리한 전입일·형태를 대표값으로.
                    after = months_between(birth, ret) if ret else None
                    curve = stay_curves.setdefault(cand.region_code, {})
                    k = "영구" if after is None else str(after)
                    if k not in curve or curve[k]["npv"] < sc.npv:
                        curve[k] = {"stay_months": after, "npv": sc.npv, "benefit": sc.benefit_total, "cost": sc.cost_total,
                                    "move_date": mv.isoformat(), "held_months": months_between(mv, ret) if ret else None, "mode": mode}

    def rank(s: Scenario) -> tuple:
        # 동점이면: 판단불가 적은 것 → 늦게 전입(현 거주 유지 기간↑) → 짧게 체류 → 가구 전체 이주
        away = months_between(s.move_date, s.return_date) if s.move_date and s.return_date else 10_000 if s.move_date else 0
        return (s.npv, -s.unknown_count, s.move_date.toordinal() if s.move_date else 10**7, -away, s.mode == "household")

    scenarios.sort(key=rank, reverse=True)
    best_by_region: dict[str, Scenario] = {}
    for s in scenarios:
        best_by_region.setdefault(s.region_code + "|" + s.mode, s)

    leave_best, leave_all = best_leave(p, birth)
    top = scenarios[:top_n]

    def ser_s(s: Scenario, detail: bool) -> dict:
        d = {
            "key": s.key,
            "region_code": s.region_code,
            "region_name": names.get(s.region_code, s.region_code),
            "mode": s.mode,
            "move_date": s.move_date.isoformat() if s.move_date else None,
            "return_date": s.return_date.isoformat() if s.return_date else None,
            "benefit_total": s.benefit_total,
            "cost_total": s.cost_total,
            "net": s.net,
            "npv": s.npv,
            "delta_vs_baseline": s.npv - baseline.npv,
            "unknown_count": s.unknown_count,
            "risks": sorted({rk for r in s.results if r.status == "eligible" for rk in r.risks}),
        }
        if detail:
            d["policies"] = [ser_r(r) for r in s.results]
            evs = [e for r in s.results if r.status == "eligible" for e in r.events] + s.cost_events
            d["events"] = [ser_e(e) for e in sorted(evs, key=lambda e: e.date)]
            d["yearly"] = yearly(evs)
        return d

    result = {
        "analysis_date": today.isoformat(),
        "birth_date": birth.isoformat(),
        "birth_date_basis": "실제 출생일" if p.actual_birth_date else ("예상(임신 준비)" if p.pregnancy_stage == "planning" else "출산 예정일"),
        "horizon_end": ctx.horizon_end.isoformat(),
        "scenario_count": len(scenarios),
        "baseline": ser_s(baseline, True),
        "top": [ser_s(s, i < 5) for i, s in enumerate(top)],
        "best_by_region": [ser_s(s, False) for s in sorted(best_by_region.values(), key=rank, reverse=True)],
        "feasibility": feasibility,
        "stay_curves": [
            {"region_code": rc, "region_name": names.get(rc, rc),
             "max_stay_months": next((c.max_stay_months for c in p.candidate_regions if c.region_code == rc), None),
             "points": sorted(pts.values(), key=lambda x: (x["stay_months"] is None, x["stay_months"] or 0)),
             "baseline_npv": baseline.npv}
            for rc, pts in stay_curves.items()
        ],
        "duplicates_removed": [{"dropped": a.title, "kept": b.title, "dedupe_key": a.dedupe_key} for a, b in dup_dropped],
        "leave": {
            "best": ser_leave(leave_best) if leave_best else None,
            "alternatives": [ser_leave(x) for x in leave_all[:8]] if leave_best else [],
            "status_note": None if leave_best else "; ".join(sorted({n for x in leave_all for n in x.notes})) or "휴직 계획 산정 불가",
        },
        "disclaimer": (
            "본 결과는 등록된 정책 규칙에 따른 추정치입니다. '테스트용 가상 데이터'·'샘플' 표시 정책은 실제 금액이 아니며, "
            "공식 원문 확인 전에는 의사결정에 사용하지 마십시오. 전입은 실제 거주를 전제로 하며 위장전입은 주민등록법 위반 및 환수 대상입니다. "
            "'판단불가' 정책은 요건이 확인되지 않아 합산에서 제외했습니다."
        ),
    }
    best = top[0] if top else baseline
    result["combined"] = {
        "residence_key": best.key,
        "residence_npv": best.npv,
        "leave_net": leave_best.net if leave_best else None,
        "leave_gov_benefit": leave_best.gov_benefit if leave_best else None,
        "total_gov_benefit": best.benefit_total + (leave_best.gov_benefit if leave_best else 0),
        "total_net": best.npv + (leave_best.net if leave_best else 0),
    }
    return result


def ser_e(e: Event) -> dict:
    return {
        "date": e.date.isoformat(),
        "amount": e.amount,
        "value": e.value,
        "kind": e.kind,
        "category": e.category,
        "title": e.title,
        "value_type": e.value_type,
        "policy_id": e.policy_id,
        "note": e.note,
    }


def ser_r(r: PolicyResult) -> dict:
    p = r.policy
    return {
        "policy_id": p.id,
        "title": p.title,
        "level": p.level,
        "region_code": p.region_code,
        "region_name": p.region_name,
        "category": p.category,
        "data_status": p.data_status,
        "status": r.status,
        "total_value": r.total_value,
        "total_amount": r.total_amount,
        "qualify_date": r.qualify_date.isoformat() if r.qualify_date else None,
        "reasons": r.reasons,
        "notes": r.notes,
        "risks": r.risks,
        "lost_amount": r.lost_amount,
        "next_payment": next((ser_e(e) for e in sorted(r.events, key=lambda e: e.date)), None) if r.status == "eligible" else None,
    }


def ser_leave(x: LeaveResult) -> dict:
    return {
        "mother_months": x.plan.mother_months,
        "father_months": x.plan.father_months,
        "father_start_month": x.plan.father_start_month,
        "six_plus_six": x.six_plus_six,
        "gov_benefit": x.gov_benefit,
        "wage_foregone": x.wage_foregone,
        "net": x.net,
        "notes": x.notes,
        "events": [ser_e(e) for e in x.events],
    }


def yearly(events: list[Event]) -> list[dict]:
    agg: dict[int, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for e in events:
        bucket = "비용" if e.kind == "cost" else ("환수" if e.kind == "clawback" else e.category)
        agg[e.date.year][bucket] += e.value
    return [{"year": y, **dict(v)} for y, v in sorted(agg.items())]
