"""엔진 파라미터. 모두 고시·법령 개정 시 갱신 필요(값마다 확인 상태 표기)."""

# 2026년 기준중위소득(월, 원) — 보건복지부 고시값으로 확인 후 사용할 것 [SAMPLE_UNVERIFIED]
MEDIAN_INCOME_2026 = {1: 2_564_238, 2: 4_199_292, 3: 5_359_036, 4: 6_494_738, 5: 7_556_719, 6: 8_555_952}

# 고용보험 모성보호 급여 파라미터(2025년 개정 기준) [SAMPLE_UNVERIFIED]
MATERNITY_MONTHLY_CAP = 2_200_000  # 출산전후휴가급여 월 상한(2026년 220만원)
LEAVE_FLOOR = 700_000  # 육아휴직급여 하한
LEAVE_GENERAL = [  # (개월 범위, 통상임금 대비 비율, 상한)
    (range(1, 4), 1.0, 2_500_000),
    (range(4, 7), 1.0, 2_000_000),
    (range(7, 19), 0.8, 1_600_000),
]
LEAVE_6_6_CAPS = [2_500_000, 2_500_000, 3_000_000, 3_500_000, 4_000_000, 4_500_000]  # 6+6 부모육아휴직제
LEAVE_6_6_CHILD_AGE_LIMIT_MONTHS = 18
LEAVE_BASE_MAX_MONTHS = 12
LEAVE_EXTENDED_MAX_MONTHS = 18  # 부모 모두 3개월 이상 사용 시

DATA_STATUS_LABEL = {
    "VERIFIED": "검증됨",
    "SAMPLE_UNVERIFIED": "샘플(공식값 확인 필요)",
    "TEST_FICTIONAL": "테스트용 가상 데이터",
    "COLLECTED_NEEDS_REVIEW": "수집됨(검토 필요)",
}
