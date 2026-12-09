import type { D } from "./dates";

export interface Tier { from_month: number; to_month: number; amount: number }
export interface Installment { offset_months: number; amount: number }
export interface Benefit {
  kind: "lump" | "installments" | "monthly" | "annual" | "calculator" | "info";
  value_type: string;
  amount: number | null;
  amount_by_order: Record<string, number> | null;
  per_child: boolean;
  installments: Installment[] | null;
  installments_by_order: Record<string, Installment[]> | null;
  tiers: Tier[] | null;
  start_month: number;
  end_month: number;
  payment_delay_months: number;
  cash_equivalent_ratio: number;
  calculator: string | null;
  params: Record<string, any>;
}
export interface Eligibility {
  birth_orders: number[] | null;
  max_income_median_pct: number | null;
  max_household_income: number | null;
  requires_dual_income: boolean | null;
  requires_homeowner: boolean | null;
  requires_mortgage: boolean | null;
  max_home_price: number | null;
  requires_high_risk: boolean | null;
  child_born_from: D | null;
  child_born_until: D | null;
  unverified_conditions: string[];
}
export interface Residency {
  anchor: "birth" | "pregnancy" | "application" | null;
  min_months_before_anchor: number | null;
  who: "mother" | "either" | "both" | null;
  post_fulfillment_allowed: boolean | null;
  post_fulfillment_deadline_months: number | null;
  post_fulfillment_from?: "move_in" | "anchor";
  application_deadline_months: number | null;
  stop_on_move: boolean | null;
  clawback_if_moved_within_months: number | null;
  clawback_ratio: number;
  real_residence_required: boolean;
  evidence: string[];
}
export interface PolicyRule {
  id: number;
  title: string;
  category: string;
  stage: string;
  region_code: string | null;
  region_name: string | null;
  level: string;
  benefit: Benefit;
  eligibility: Eligibility;
  residency: Residency;
  exclusive_group: string | null;
  dedupe_key: string | null;
  data_status: string;
  source_url: string | null;
  legal_basis: string | null;
  notes: string | null;
  include_in_optimization?: boolean;
  [k: string]: any;
}
export interface CandidateRegion {
  region_code: string;
  can_reside: boolean;
  relatives_free_housing: boolean;
  moving_cost: number;
  monthly_rent: number;
  monthly_other_cost: number;
  allow_mother_only: boolean;
  earliest_move_date: D | null;
  max_stay_months: number | null;
}
export interface LeaveConstraints {
  mother_min_months: number;
  mother_max_months: number;
  father_min_months: number;
  father_max_months: number;
  objective: "net_cash" | "gov_benefit";
}
export interface Profile {
  current_region_code: string;
  current_residence_since: D | null;
  married: boolean;
  employment: "dual" | "single" | "none";
  mother_insured: boolean;
  father_insured: boolean;
  mother_monthly_wage: number | null;
  father_monthly_wage: number | null;
  mother_employer_size: "priority" | "large";
  father_employer_size: "priority" | "large";
  household_annual_income: number | null;
  assets: number | null;
  birth_order: number;
  pregnancy_stage: "planning" | "pregnant" | "postpartum" | "ended";
  planned_conception_date: D | null;
  due_date: D;
  actual_birth_date: D | null;
  multiples: number;
  high_risk_pregnancy: boolean;
  mother_conditions: string[];
  mother_status_note: string | null;
  owns_home: boolean;
  home_region_code: string | null;
  home_price: number | null;
  has_mortgage: boolean;
  mortgage_balance: number | null;
  mortgage_rate_pct: number | null;
  own_home_rental_income_monthly: number;
  analysis_date: D | null;
  horizon_child_age_years: number;
  discount_rate_pct: number;
  voucher_ratio: number;
  local_currency_ratio: number;
  interest_regions: string[];
  candidate_regions: CandidateRegion[];
  leave: LeaveConstraints;
  search_post_birth_moves: boolean;
  max_post_birth_move_months: number;
  work: WorkInfo;
}
export interface CompanyProgram { name: string; amount: number | null; note: string }
export interface WorkInfo {
  mother_employment_start: D | null; // 입사일(근속·피보험기간 판정)
  father_employment_start: D | null;
  mother_weekly_hours: number; // 주 소정근로시간
  father_weekly_hours: number;
  mother_contract_end: D | null; // 기간제 계약 만료일
  mother_night_or_shift: boolean; // 야간·교대·장시간 근무 여부
  mother_can_reduce: boolean; // 직무상 단축근무 가능 여부(회사 협의)
  father_can_reduce: boolean;
  care_need_hours_per_week: number; // 복직 후 부모가 함께 줄이고 싶은 주당 근로시간 합계
  care_need_until_months: number; // 그 필요가 자녀 몇 개월까지인지
  company_programs: CompanyProgram[]; // 회사 자체 제도(출산축하금, 재택, 사내 어린이집 등)
}
