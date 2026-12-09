import { addDays, todayKST, type D } from "./dates";
import type { CandidateRegion, Profile } from "./types";

export const DEFAULT_INTEREST = [
  "3611000000", "3011000000", "3014000000", "3017000000", "3020000000", "3023000000",
  "4479000000", "4415000000", "4311325300", "4373000000", "4376000000", "4113510300", "4146000000", "3171025600",
];
export const newCandidate = (code: string): CandidateRegion => ({
  region_code: code, can_reside: true, relatives_free_housing: false, moving_cost: 0, monthly_rent: 0,
  monthly_other_cost: 0, allow_mother_only: false, earliest_move_date: null, max_stay_months: null,
});
export const defaultWork = () => ({
  mother_employment_start: null, father_employment_start: null, mother_weekly_hours: 40, father_weekly_hours: 40,
  mother_contract_end: null, mother_night_or_shift: false, mother_can_reduce: true, father_can_reduce: true,
  care_need_hours_per_week: 0, care_need_until_months: 36, company_programs: [],
});
export function defaultProfile(): Profile {
  return {
    current_region_code: "3611000000", current_residence_since: null, married: true, employment: "dual",
    mother_insured: true, father_insured: true, mother_monthly_wage: null, father_monthly_wage: null,
    mother_employer_size: "large", father_employer_size: "large", household_annual_income: null, assets: null,
    birth_order: 1, pregnancy_stage: "pregnant", planned_conception_date: null, due_date: "2027-08-20",
    actual_birth_date: null, multiples: 1, high_risk_pregnancy: false, mother_conditions: [], mother_status_note: null,
    owns_home: true, home_region_code: "3611000000", home_price: null, has_mortgage: true, mortgage_balance: null,
    mortgage_rate_pct: null, own_home_rental_income_monthly: 0, analysis_date: null, horizon_child_age_years: 18,
    discount_rate_pct: 0, voucher_ratio: 1, local_currency_ratio: 1, interest_regions: [...DEFAULT_INTEREST],
    candidate_regions: DEFAULT_INTEREST.filter((c) => c !== "3611000000").map(newCandidate),
    leave: { mother_min_months: 12, mother_max_months: 18, father_min_months: 0, father_max_months: 6, objective: "net_cash" },
    search_post_birth_moves: true, max_post_birth_move_months: 12,
    work: defaultWork(),
  };
}
export const today = (p: Profile): D => p.analysis_date || todayKST();
export function birthDate(p: Profile): D {
  if (p.actual_birth_date) return p.actual_birth_date;
  if (p.pregnancy_stage === "planning" && p.planned_conception_date) return addDays(p.planned_conception_date, 266);
  return p.due_date;
}
export function annualIncome(p: Profile): number | null {
  if (p.household_annual_income != null) return p.household_annual_income;
  const wages = [p.mother_monthly_wage, p.father_monthly_wage].filter((w): w is number => w != null);
  if (p.employment === "dual" && wages.length < 2) return null;
  if (!wages.length) return null;
  return wages.reduce((a, b) => a + b, 0) * 12;
}
export const householdSizeAfterBirth = (p: Profile) => (p.married ? 2 : 1) + (p.birth_order - 1) + p.multiples;
