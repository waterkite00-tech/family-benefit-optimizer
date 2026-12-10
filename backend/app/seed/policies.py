"""시드 정책.

- SAMPLE_UNVERIFIED : 2025~2026년 공개 제도를 바탕으로 한 샘플. 금액·기준은 공식 원문으로 재확인 필요.
- TEST_FICTIONAL    : 기능 확인용 '가상' 지자체 정책. 실제 지자체 제도가 아니며 제목에 [테스트] 표시.
API 키 등록 후 수집기를 실행하면 실제 데이터(COLLECTED_NEEDS_REVIEW)가 추가되고, 검토 후 VERIFIED 로 전환한다.
"""

S, T = "SAMPLE_UNVERIFIED", "TEST_FICTIONAL"


def _res(min_m, who="mother", post=False, post_dl=None, stop=True, claw=0, anchor="birth", app_dl=None, ev=None):
    return dict(anchor=anchor, min_months_before_anchor=min_m, who=who, post_fulfillment_allowed=post,
                post_fulfillment_deadline_months=post_dl, stop_on_move=stop, clawback_if_moved_within_months=claw,
                application_deadline_months=app_dl, evidence=ev or ["[테스트] 가상 규칙"])


NATIONAL = [
    dict(title="임신·출산 진료비 지원(국민행복카드)", category="pregnancy_medical", stage="pregnancy", dedupe_key="pregnancy_medical",
         benefit=dict(kind="lump", value_type="voucher", amount=1_000_000, per_child=True),
         residency=dict(anchor="pregnancy"), legal_basis="국민건강보험법 시행령", source_url="https://www.nhis.or.kr/",
         notes="단태아 100만원·다태아 태아당 100만원(2024~) 기준 — 확인 필요. 분만취약지 추가 지원 별도."),
    dict(title="[테스트-중복수집] 국민행복카드 임신·출산 진료비", category="pregnancy_medical", stage="pregnancy", dedupe_key="pregnancy_medical",
         data_status="COLLECTED_NEEDS_REVIEW", benefit=dict(kind="lump", value_type="voucher", amount=1_000_000),
         residency=dict(anchor="pregnancy"), notes="동일 정책의 다른 출처 수집본 — 중복 제거 기능 확인용"),
    dict(title="첫만남이용권", category="birth_grant", stage="birth", dedupe_key="first_meeting_voucher",
         benefit=dict(kind="lump", value_type="voucher", amount_by_order={"1": 2_000_000, "2": 3_000_000, "3+": 3_000_000}, per_child=True),
         eligibility=dict(child_born_until="2026-12-31"),
         legal_basis="저출산·고령사회기본법, 사회보장급여법", source_url="https://www.bokjiro.go.kr/",
         notes="첫째 200만원, 둘째 이상 300만원(국민행복카드 바우처, 사용기간 2년). 2027.1.1 이후 출생아는 아이맞이지원금으로 통합(2026.12.2 국회 예산 통과, 아동수당법 개정 진행)"),
    dict(title="부모급여", category="parent_allowance", stage="infant", dedupe_key="parent_allowance",
         benefit=dict(kind="monthly", value_type="cash", per_child=True,
                      tiers=[dict(from_month=0, to_month=11, amount=1_000_000), dict(from_month=12, to_month=23, amount=500_000)]),
         eligibility=dict(child_born_until="2026-12-31"),
         legal_basis="아동수당법", source_url="https://www.bokjiro.go.kr/",
         notes="2027.1.1 이후 출생아는 아동기본수당·아이맞이지원금으로 통합. 어린이집 이용 시 보육료 바우처 차감 후 현금 지급(총액 동일 가정)"),
    dict(title="아동수당", category="child_allowance", stage="child", dedupe_key="child_allowance",
         benefit=dict(kind="monthly", value_type="cash", amount=100_000, start_month=0, end_month=107, per_child=True),
         eligibility=dict(child_born_until="2026-12-31"),
         legal_basis="아동수당법", notes="2026년까지 출생아 기준(2027년 10세 미만으로 단계 확대). 지급연령 확대(만 9세 미만) 개정 반영값 — 연도별 단계 상향·비수도권 추가지급 여부 확인 필요"),
    # ── 2027.1.1 이후 출생아 개편 급여 (2026.12.2 국회 예산 통과, 2027.7 시행 목표, 아동수당법 개정 진행 중)
    #    상반기 출생아는 기존 급여를 먼저 받고 7월 이후 차액 정산 → 출생아 기준 총액은 개편 급여와 동일하게 모델링
    dict(title="아이맞이지원금(2027년 출생아~)", category="birth_grant", stage="birth", dedupe_key="child_welcome_grant",
         benefit=dict(kind="installments", value_type="cash", per_child=True, installments_by_order={
             "1": [dict(offset_months=o, amount=2_500_000) for o in (0, 3, 6, 9)],
             "2": [dict(offset_months=o, amount=3_000_000) for o in (0, 3, 6, 9)],
             "3+": [dict(offset_months=o, amount=3_750_000) for o in (0, 3, 6, 9)]}),
         eligibility=dict(child_born_from="2027-01-01"), legal_basis="아동수당법(개정 추진)",
         source_url="https://www.etoday.co.kr/news/view/2656357",
         notes="첫째 1,000만·둘째 1,200만·셋째 이상 1,500만원, 출생 후 1년간 분기별 4회. 첫만남이용권·부모급여·아동수당을 통합. 국회 예산 통과(2026.12.2), 세부 기준은 복지부 시행 공고로 확인"),
    dict(title="아이맞이지원금 우대지역 가산(+500만원)", category="birth_grant", stage="birth", dedupe_key="child_welcome_grant_bonus",
         benefit=dict(kind="installments", value_type="cash", per_child=True,
                      installments=[dict(offset_months=o, amount=1_250_000) for o in (0, 3, 6, 9)]),
         eligibility=dict(child_born_from="2027-01-01", unverified_conditions=["우대지역 명단 미발표(행정안전부 지방우대지수로 결정 예정) — 거주지 포함 여부 미확정"]),
         source_url="https://www.etoday.co.kr/news/view/2656357",
         notes="우대지역 거주 시 첫째 1,500만·둘째 1,700만·셋째 이상 2,000만원. 지급월 15일 주소 기준으로 금액 결정(보도)"),
    dict(title="아동기본수당(2027년 출생아~, 13세 미만)", category="child_allowance", stage="child", dedupe_key="child_basic_allowance",
         benefit=dict(kind="monthly", value_type="cash", amount=200_000, start_month=0, end_month=155, per_child=True),
         eligibility=dict(child_born_from="2027-01-01"), legal_basis="아동수당법(개정 추진)",
         source_url="https://www.etoday.co.kr/news/view/2656096",
         notes="월 20만원(현금 10만 + 지역사랑상품권 10만), 0세~12세 마지막 달. 2027.7 시행, 상반기 출생아는 차액 정산"),
    dict(title="아동기본수당 우대지역 가산(월 +10만원)", category="child_allowance", stage="child", dedupe_key="child_basic_allowance_bonus",
         benefit=dict(kind="monthly", value_type="cash", amount=100_000, start_month=0, end_month=155, per_child=True),
         eligibility=dict(child_born_from="2027-01-01", unverified_conditions=["우대지역 명단 미발표 — 거주지 포함 여부 미확정"]),
         source_url="https://www.etoday.co.kr/news/view/2656357", notes="우대지역 월 30만원(현금 15만 + 상품권 15만)"),
    dict(title="가정보육 가산금(0~1세, 어린이집 미이용)", category="parent_allowance", stage="infant", dedupe_key="home_care_bonus",
         benefit=dict(kind="monthly", value_type="cash", amount=300_000, start_month=0, end_month=23, per_child=True),
         eligibility=dict(child_born_from="2027-01-01", unverified_conditions=["어린이집을 이용하지 않고 가정에서 보육하는지 여부"]),
         source_url="https://www.etoday.co.kr/news/view/2656357",
         notes="0~1세 가정보육 시 월 30만원 추가(우대지역 최대 월 60만원). 어린이집 이용 개월은 제외"),
    dict(title="산모·신생아 건강관리 서비스(정부지원분)", category="postpartum_care", stage="birth", dedupe_key="home_care_service",
         benefit=dict(kind="lump", value_type="service", amount=None),
         eligibility=dict(unverified_conditions=["소득 구간·출산 순위·태아 유형별 정부지원금 표"]),
         notes="정부지원금이 소득·서비스 유형별로 달라 표 확인 전에는 '판단불가'로 처리"),
    dict(title="양육수당(가정양육, 24개월~취학 전)", category="parent_allowance", stage="child", dedupe_key="home_care_allowance",
         benefit=dict(kind="monthly", value_type="cash", amount=100_000, start_month=24, end_month=85),
         eligibility=dict(unverified_conditions=["어린이집·유치원·종일제 아이돌봄 미이용(가정양육) 여부"]),
         source_url="https://www.sejong.go.kr/life/sub01_010111.do",
         notes="어린이집 등을 이용하지 않는 가정양육 아동 월 10만원(농어촌·장애아동 별도). 이용 여부 입력 기능 전까지 판단불가"),
    dict(title="출산·입양 세액공제", category="tax", stage="birth", dedupe_key="birth_tax_credit",
         benefit=dict(kind="annual", value_type="tax_credit", amount_by_order={"1": 300_000, "2": 500_000, "3+": 700_000}, start_month=6, end_month=6),
         legal_basis="소득세법 제59조의2", notes="출생 연도 귀속 연말정산(다음 해 초) — 6개월 시점으로 근사"),
    dict(title="자녀세액공제(8세 이상)", category="tax", stage="child", dedupe_key="child_tax_credit",
         benefit=dict(kind="annual", value_type="tax_credit", amount_by_order={"1": 250_000, "2": 300_000, "3+": 400_000}, start_month=96, end_month=215),
         legal_basis="소득세법 제59조의2", notes="자녀 수별 공제액 구조 — 개정 확인 필요"),
    dict(title="신생아 특례 디딤돌 대출(대환) 이자 절감", category="housing", stage="birth", dedupe_key="newborn_mortgage",
         benefit=dict(kind="calculator", value_type="interest_subsidy", calculator="newborn_mortgage",
                      params=dict(special_rate_pct=3.0, years=5, max_balance=400_000_000, start_after_birth_months=3)),
         eligibility=dict(requires_mortgage=True, max_home_price=900_000_000, max_household_income=200_000_000,
                          unverified_conditions=["대환 소득기준: 공식 안내에 부부합산 1.3억 이하로 적혀 있고 맞벌이 2억 적용 여부는 페이지마다 달라 은행 확인 필요",
                                                 "부부 순자산 5.11억원 이하(2026년 기준, 집값에서 대출을 뺀 금액 포함)",
                                                 "대출 접수일 기준 출생 2년 이내 자녀, 전용 85㎡ 이하"]),
         source_url="https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030802.jsp",
         notes="공식 금리 범위 연 1.8~4.5%(소득·만기별), 특례금리 기본 5년(추가 출산 1명당 5년 연장, 최장 20년). 계산은 대표값 3.0% 가정 — 실제 금리는 수탁은행 심사. 대환 한도는 4억과 기존 대출 잔액 중 작은 금액"),
    dict(title="고위험 임산부 의료비 지원", category="pregnancy_medical", stage="pregnancy", dedupe_key="high_risk_medical",
         benefit=dict(kind="lump", value_type="cash", amount=None), eligibility=dict(requires_high_risk=True),
         notes="실제 진료비의 일정 비율(상한 있음) — 진료비 입력 기능 전까지 금액 판단불가"),
    dict(title="출산전후휴가급여", category="leave", stage="birth", dedupe_key="maternity_leave",
         benefit=dict(kind="calculator", calculator="maternity_leave"), legal_basis="고용보험법", source_url="https://www.work24.go.kr/"),
    dict(title="육아휴직급여(6+6 부모육아휴직제 포함)", category="leave", stage="infant", dedupe_key="parental_leave",
         benefit=dict(kind="calculator", calculator="parental_leave"), legal_basis="고용보험법", source_url="https://www.work24.go.kr/"),
]

LOCAL = [
    ("3000000000", dict(title="[테스트] 대전 양육기본수당", category="parent_allowance", stage="infant",
        benefit=dict(kind="monthly", value_type="cash", tiers=[dict(from_month=0, to_month=23, amount=300_000)]),
        residency=_res(0, who="either", anchor="application", app_dl=24))),
    ("3020000000", dict(title="[테스트] 유성구 출산장려금", category="birth_grant", stage="birth",
        benefit=dict(kind="lump", value_type="cash", amount_by_order={"1": 500_000, "2": 1_000_000, "3+": 2_000_000}),
        residency=_res(3))),
    ("3023000000", dict(title="[테스트] 대덕구 출산축하금", category="birth_grant", stage="birth",
        benefit=dict(kind="lump", value_type="cash", amount=1_000_000), residency=_res(6))),
    ("4400000000", dict(title="[테스트] 충남 아기수당", category="parent_allowance", stage="infant",
        benefit=dict(kind="monthly", value_type="cash", tiers=[dict(from_month=0, to_month=11, amount=100_000)]),
        residency=_res(0))),
    ("4479000000", dict(title="[테스트] 청양군 출산장려금(분할)", category="birth_grant", stage="birth",
        benefit=dict(kind="installments", value_type="cash", installments=[dict(offset_months=o, amount=1_000_000) for o in (0, 12, 24, 36, 48)]),
        residency=_res(6, who="both", post=True, post_dl=6, claw=12))),
    ("4479000000", dict(title="[테스트] 청양군 산후조리비", category="postpartum_care", stage="birth",
        benefit=dict(kind="lump", value_type="local_currency", amount=1_000_000), residency=_res(3))),
    ("4415000000", dict(title="[테스트] 공주시 출산장려금(요건 미확인 예시)", category="birth_grant", stage="birth",
        benefit=dict(kind="lump", value_type="cash", amount=1_000_000),
        residency=dict(anchor="birth", min_months_before_anchor=None, who=None, stop_on_move=None, post_fulfillment_allowed=None,
                       evidence=[]),
        notes="거주요건이 원문에서 확인되지 않은 상태를 재현 — 엔진은 추정하지 않고 '판단불가' 처리")),
    ("4300000000", dict(title="[테스트] 충북 출산육아수당(분할)", category="birth_grant", stage="birth",
        benefit=dict(kind="installments", value_type="cash", installments=[
            dict(offset_months=0, amount=3_000_000), dict(offset_months=12, amount=1_000_000), dict(offset_months=24, amount=2_000_000),
            dict(offset_months=36, amount=2_000_000), dict(offset_months=48, amount=2_000_000)]),
        residency=_res(6, post=True, post_dl=12))),
    ("4311000000", dict(title="[테스트] 청주시 출산장려금", category="birth_grant", stage="birth",
        benefit=dict(kind="lump", value_type="cash", amount=300_000), residency=_res(1))),
    ("4311325300", dict(title="[테스트] 오송읍 출생아 환영 꾸러미", category="birth_grant", stage="birth",
        benefit=dict(kind="lump", value_type="service", amount=200_000, cash_equivalent_ratio=0.5), residency=_res(0))),
    ("4373000000", dict(title="[테스트] 옥천군 출산장려금(분할)", category="birth_grant", stage="birth",
        benefit=dict(kind="installments", value_type="cash", installments=[dict(offset_months=0, amount=1_000_000), dict(offset_months=12, amount=1_000_000)]),
        residency=_res(6, post=True, post_dl=12))),
    ("4376000000", dict(title="[테스트] 괴산군 출산장려금(분할)", category="birth_grant", stage="birth",
        benefit=dict(kind="installments", value_type="cash", installments=[dict(offset_months=o, amount=2_000_000) for o in (0, 12, 24, 36, 48)]),
        residency=_res(12, who="both", claw=24))),
    ("4100000000", dict(title="[테스트] 경기 산후조리비", category="postpartum_care", stage="birth",
        benefit=dict(kind="lump", value_type="local_currency", amount=500_000), residency=_res(0, anchor="application", app_dl=12))),
    ("4113000000", dict(title="[테스트] 성남시 출산지원금", category="birth_grant", stage="birth",
        benefit=dict(kind="lump", value_type="cash", amount=1_000_000), residency=_res(3))),
    ("4146000000", dict(title="[테스트] 용인시 출산지원금", category="birth_grant", stage="birth",
        benefit=dict(kind="lump", value_type="cash", amount=300_000), residency=_res(6, post=True, post_dl=6))),
    ("3100000000", dict(title="[테스트] 울산 출산지원금", category="birth_grant", stage="birth",
        benefit=dict(kind="lump", value_type="cash", amount=2_000_000), residency=_res(6))),
    ("3171000000", dict(title="[테스트] 울주군 출산장려금(분할)", category="birth_grant", stage="birth",
        benefit=dict(kind="installments", value_type="cash", installments=[dict(offset_months=0, amount=1_000_000), dict(offset_months=12, amount=1_000_000)]),
        residency=_res(6, stop=True))),
]


# 공식 원문으로 검증한 지자체 정책(VERIFIED)
VERIFIED_LOCAL = [
    ("3611000000", "sejong-birth-grant-2026", dict(
        title="세종 출생축하금", category="birth_grant", stage="birth", provider="세종특별자치시 인구여성가족과(044-300-3716)",
        benefit=dict(kind="lump", value_type="local_currency", amount=1_200_000, per_child=True, payment_delay_months=1),
        residency=dict(anchor="birth", min_months_before_anchor=3, who="either", post_fulfillment_allowed=True,
                       post_fulfillment_from="anchor", post_fulfillment_deadline_months=6, application_deadline_months=6,
                       stop_on_move=True, clawback_if_moved_within_months=0, evidence=[
                           "신생아의 출생일을 기준으로 3개월 이전부터 시에 계속 주민등록을 두고 거주하는 부 또는 모",
                           "신생아의 출생일을 포함하여 3개월 이상 계속 시에 주민등록을 두고 거주하는 부 또는 모",
                           "출생 신고 후 6개월 이내 지급 신청",
                           "금액 : 출생아당 1회 / 120만원 지역화폐(여민전)지급",
                           "출생축하금 신청한 달의 익월 25일 지급",
                           "[원문에 없음] 지급 전 전출 시 처리·환수 규정 → 지급 전 전출은 미지급으로 보수적 가정(문의 필요)"]),
        source_url="https://www.sejong.go.kr/life/sub01_010110.do",
        apply_method="정부24에서 '세종시 출산축하금' 별도 신청(행복출산 통합신청 체크만으로는 처리 안 됨) 또는 읍면동 방문. 온라인 출생신고 시 2~3일 후 신청",
        legal_basis="세종특별자치시 출산 장려 관련 조례(원문 확인 권장)",
        notes="공식 안내 페이지 확인일 2026-11-11. 출생순위 무관 1회. 세종시에 출생신고 필요")),
]


def policy_rows() -> list[dict]:
    import copy

    rows = []
    for i, p in enumerate(copy.deepcopy(NATIONAL)):
        rows.append(dict(source="seed", external_id=f"nat-{i}", data_status=p.pop("data_status", S), region_code=None,
                         provider="중앙정부", eligibility=p.pop("eligibility", {}), residency=p.pop("residency", {}), **p))
    for code, ext, p in copy.deepcopy(VERIFIED_LOCAL):
        rows.append(dict(source="seed", external_id=ext, data_status="VERIFIED", region_code=code,
                         eligibility=p.pop("eligibility", {}), **p))
    for i, (code, p) in enumerate(copy.deepcopy(LOCAL)):
        rows.append(dict(source="seed", external_id=f"loc-{i}", data_status=T, region_code=code, provider="[테스트] 가상 지자체",
                         eligibility=p.pop("eligibility", {}), **p))
    return rows
