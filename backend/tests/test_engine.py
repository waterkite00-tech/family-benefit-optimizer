from datetime import date

from app.engine.dates import add_months
from app.engine.evaluate import EvalContext, evaluate_policy, horizon_end
from app.engine.leave import LeavePlan, evaluate_leave
from app.engine.optimizer import run_optimization
from app.engine.profile import CandidateRegion, ProfileData
from app.engine.residence import Stay, continuous_in_scope
from app.engine.rules import PolicyRule
from app.extraction.legal_rules import extract_rules
from app.seed.policies import policy_rows
from app.seed.regions import region_rows

PARENTS = {r["code"]: r["parent_code"] for r in region_rows()}
NAMES = {r["code"]: r["full_name"] for r in region_rows()}
BIRTH = date(2027, 8, 20)


def rules():
    out = []
    for i, r in enumerate(policy_rows(), start=1):
        out.append(PolicyRule(id=i, title=r["title"], category=r["category"], stage=r["stage"], region_code=r["region_code"],
                              benefit=r.get("benefit", {}), eligibility=r.get("eligibility", {}), residency=r.get("residency", {}),
                              exclusive_group=r.get("exclusive_group"), dedupe_key=r.get("dedupe_key"), data_status=r["data_status"]))
    return out


def ctx(p):
    return EvalContext(p, BIRTH, date(2026, 12, 25), date(2026, 12, 9), horizon_end(BIRTH, 18), PARENTS)


def by_title(t):
    return next(r for r in rules() if r.title.startswith(t))


def test_continuity_within_sigungu():
    stays = [Stay("4113510300", date(2026, 1, 1), date(2026, 6, 1)), Stay("4113500000", date(2026, 6, 1), None)]
    assert continuous_in_scope(stays, "4113000000", date(2027, 1, 1), PARENTS) == (date(2026, 1, 1), None)


def test_min_residency_fail_and_pass():
    p = ProfileData(analysis_date=date(2026, 12, 9))
    pol = by_title("[테스트] 괴산군")  # 출생 전 12개월, 부모 모두, 24개월 내 전출 환수
    late = [Stay("3611000000", date(2024, 1, 1), date(2027, 1, 1)), Stay("4376000000", date(2027, 1, 1), None)]
    r = evaluate_policy(pol, ctx(p), late, late)
    assert r.status == "ineligible" and "7개월" in r.reasons[0]
    early = [Stay("3611000000", date(2024, 1, 1), date(2026, 8, 1)), Stay("4376000000", date(2026, 8, 1), None)]
    r = evaluate_policy(pol, ctx(p), early, early)
    assert r.status == "eligible" and r.total_amount == 10_000_000


def test_both_parents_required():
    p = ProfileData(analysis_date=date(2026, 12, 9))
    pol = by_title("[테스트] 괴산군")
    mom = [Stay("4376000000", date(2026, 1, 1), None)]
    dad = [Stay("3611000000", date(2024, 1, 1), None)]
    assert evaluate_policy(pol, ctx(p), mom, dad).status == "ineligible"


def test_clawback_and_stop_on_move():
    p = ProfileData(analysis_date=date(2026, 12, 9))
    pol = by_title("[테스트] 괴산군")
    st = [Stay("4376000000", date(2026, 1, 1), add_months(BIRTH, 13)), Stay("3611000000", add_months(BIRTH, 13), None)]
    r = evaluate_policy(pol, ctx(p), st, st)
    assert r.status == "eligible"
    assert r.total_amount == 0  # 4,000,000 지급 후 전액 환수
    assert r.lost_amount == 6_000_000


def test_post_fulfillment():
    p = ProfileData(analysis_date=date(2026, 12, 9))
    pol = by_title("[테스트] 충북 출산육아수당")  # 6개월, 사후충족 12개월
    st = [Stay("4373000000", date(2027, 6, 1), None)]
    r = evaluate_policy(pol, ctx(p), st, st)
    assert r.status == "eligible" and r.qualify_date == date(2027, 12, 1)


def test_unknown_rules_not_guessed():
    p = ProfileData(analysis_date=date(2026, 12, 9))
    pol = by_title("[테스트] 공주시")
    st = [Stay("4415000000", date(2020, 1, 1), None)]
    r = evaluate_policy(pol, ctx(p), st, st)
    assert r.status == "unknown" and any("최소 거주기간" in x for x in r.reasons)


def test_unknown_residence_since():
    p = ProfileData(analysis_date=date(2026, 12, 9), current_residence_since=None)
    pol = by_title("세종 출생축하금")
    from app.engine.evaluate import UNKNOWN_START
    st = [Stay("3611000000", UNKNOWN_START, None)]
    assert evaluate_policy(pol, ctx(p), st, st).status == "unknown"


def test_six_plus_six():
    p = ProfileData(mother_monthly_wage=4_000_000, father_monthly_wage=5_000_000)
    r = evaluate_leave(LeavePlan(6, 6, 2), p, BIRTH)
    assert r.six_plus_six
    father = [e.amount for e in r.events if e.title == "육아휴직급여(부)"]
    assert father == [2_500_000, 2_500_000, 3_000_000, 3_500_000, 4_000_000, 4_500_000]


def test_optimizer_runs_and_respects_max_stay():
    p = ProfileData(analysis_date=date(2026, 12, 9), current_residence_since=date(2024, 1, 1),
                    mother_monthly_wage=4_000_000, father_monthly_wage=4_500_000, mortgage_balance=300_000_000, mortgage_rate_pct=4.2,
                    home_price=600_000_000,
                    candidate_regions=[CandidateRegion(region_code="4376000000", relatives_free_housing=True, moving_cost=1_000_000, max_stay_months=18),
                                       CandidateRegion(region_code="4373000000", relatives_free_housing=True, moving_cost=1_000_000)])
    res = run_optimization(p, rules(), PARENTS, NAMES)
    assert res["scenario_count"] > 10
    assert res["duplicates_removed"]
    for s in res["best_by_region"]:
        if s["region_code"] == "4376000000" and s["move_date"] and s["return_date"]:
            assert (date.fromisoformat(s["return_date"]) - date.fromisoformat(s["move_date"])).days <= 18 * 31
    goesan = [f for f in res["feasibility"] if f["region_code"] == "4376000000"]
    assert goesan and goesan[0]["status"] == "infeasible"  # 12개월 전 거주 필요 → 마감 지남
    assert res["stay_curves"]


def test_extract_rules():
    txt = "출생일 기준 6개월 이상 부모 모두 군에 주민등록을 두고 거주하여야 한다. 출생일부터 1년 이내에 신청하여야 한다. 지급 후 2년 이내 전출하는 경우 지급액을 환수한다. 다른 시·군으로 전출한 때에는 지급을 중지한다. 첫째 500만원을 분할 지급한다."
    r = extract_rules(txt)["residency"]
    assert r["min_months_before_anchor"] == 6 and r["who"] == "both"
    assert r["application_deadline_months"] == 12 and r["clawback_if_moved_within_months"] == 24 and r["stop_on_move"] is True


def test_checklist_reacts_to_status_and_optimization():
    from app.engine.checklist import build_checklist
    p = ProfileData(analysis_date=date(2026, 12, 9), current_residence_since=date(2024, 1, 1),
                    candidate_regions=[CandidateRegion(region_code="4376000000", relatives_free_housing=True)])
    opt = run_optimization(p, rules(), PARENTS, NAMES)
    keys = {t.key: t for t in build_checklist(p, opt)}
    assert "birth_register" in keys and keys["birth_register"].date == BIRTH
    # 괴산군 정책은 불충족이므로 전출 금지 항목이 생기면 안 됨
    goesan_ids = {x["policy_id"] for x in opt["feasibility"] if x["region_code"] == "4376000000"}
    assert not any(k == f"res_hold_{i}" for i in goesan_ids for k in keys)
    # 산모 상태 변경(예정일 변경·고위험) → 날짜 재계산 + 항목 추가
    p2 = p.model_copy(update={"due_date": date(2027, 8, 1), "high_risk_pregnancy": True})
    keys2 = {t.key: t for t in build_checklist(p2, None)}
    assert keys2["birth_register"].date == date(2027, 8, 1) and "preg_highrisk" in keys2


def test_sejong_birth_grant_official_rules():
    """세종 공식 안내 예시: 출생 3개월 전 전입 충족 / 출생일 전입 후 3개월 유지 충족 / 출생 후 전입 불충족."""
    p = ProfileData(analysis_date=date(2026, 12, 9))
    pol = by_title("세종 출생축하금")
    before = [Stay("3611000000", date(2027, 5, 20), None)]  # 출생 3개월 전
    r = evaluate_policy(pol, ctx(p), before, before)
    assert r.status == "eligible" and r.total_amount == 1_200_000 and r.qualify_date == BIRTH
    at_birth = [Stay("3611000000", BIRTH, None)]  # 출생일 전입 → 출생일부터 3개월 후 충족
    r = evaluate_policy(pol, ctx(p), at_birth, at_birth)
    assert r.status == "eligible" and r.qualify_date == date(2027, 11, 20)
    late = [Stay("3011000000", date(2020, 1, 1), date(2027, 9, 1)), Stay("3611000000", date(2027, 9, 1), None)]  # 출생 후 전입
    assert evaluate_policy(pol, ctx(p), late, late).status == "ineligible"
    short = [Stay("3611000000", BIRTH, date(2027, 10, 1)), Stay("3011000000", date(2027, 10, 1), None)]  # 3개월 못 채우고 전출
    assert evaluate_policy(pol, ctx(p), short, short).status == "ineligible"
    dad_only = [Stay("3011000000", date(2020, 1, 1), None)]
    mom = [Stay("3611000000", date(2020, 1, 1), None)]
    assert evaluate_policy(pol, ctx(p), dad_only, mom).status == "eligible"  # 부 또는 모
