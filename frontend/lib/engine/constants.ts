// Python app/engine/constants.py 와 동일 [SAMPLE_UNVERIFIED — 고시·법령 확인 필요]
export const MEDIAN_INCOME_2026: Record<number, number> = { 1: 2_564_238, 2: 4_199_292, 3: 5_359_036, 4: 6_494_738, 5: 7_556_719, 6: 8_555_952 };
export const MATERNITY_MONTHLY_CAP = 2_200_000; // 2026년 220만원
export const LEAVE_FLOOR = 700_000;
export const LEAVE_GENERAL: [number, number, number, number][] = [ // [from, to, rate, cap]
  [1, 3, 1.0, 2_500_000],
  [4, 6, 1.0, 2_000_000],
  [7, 18, 0.8, 1_600_000],
];
export const LEAVE_6_6_CAPS = [2_500_000, 2_500_000, 3_000_000, 3_500_000, 4_000_000, 4_500_000];
export const LEAVE_6_6_CHILD_AGE_LIMIT_MONTHS = 18;
export const LEAVE_BASE_MAX_MONTHS = 12;
export const LEAVE_EXTENDED_MAX_MONTHS = 18;
export const DATA_STATUS_LABEL: Record<string, string> = {
  VERIFIED: "검증됨",
  SAMPLE_UNVERIFIED: "샘플(공식값 확인 필요)",
  TEST_FICTIONAL: "테스트용 가상 데이터",
  COLLECTED_NEEDS_REVIEW: "수집됨(검토 필요)",
};
export const STATUS_RANK: Record<string, number> = { VERIFIED: 4, SAMPLE_UNVERIFIED: 3, TEST_FICTIONAL: 2, COLLECTED_NEEDS_REVIEW: 1 };
