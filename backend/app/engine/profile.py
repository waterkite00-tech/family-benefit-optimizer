from datetime import date, datetime
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field

DEFAULT_INTEREST = [
    "3611000000",  # 세종특별자치시
    "3011000000", "3014000000", "3017000000", "3020000000", "3023000000",  # 대전 5개 자치구
    "4479000000",  # 충남 청양군
    "4415000000",  # 충남 공주시
    "4311325300",  # 충북 청주시 흥덕구 오송읍
    "4373000000",  # 충북 옥천군
    "4376000000",  # 충북 괴산군
    "4113510300",  # 경기 성남시 분당구 정자동
    "4146000000",  # 경기 용인시
    "3171025600",  # 울산 울주군 삼남읍
]


class CandidateRegion(BaseModel):
    region_code: str
    can_reside: bool = True  # 실제 전입·실거주 가능 여부(불가 지역은 탐색 제외)
    relatives_free_housing: bool = False  # 친족 주택 무상거주 가능
    moving_cost: int = 0  # 편도 이사 비용
    monthly_rent: int = 0  # 무상거주가 아닐 때 월 주거비
    monthly_other_cost: int = 0  # 통근·이중생활비 등 월 추가비용
    allow_mother_only: bool = False  # 모·자녀만 전입(부는 현 거주지 유지) 허용
    earliest_move_date: date | None = None  # 이 날짜 이전에는 전입 불가
    max_stay_months: int | None = None  # 전입 후 실제 유지 가능한 최대 기간(개월). None = 제한 없음(영구 이주 가능)


class LeaveConstraints(BaseModel):
    mother_min_months: int = 12  # 희망 최소 휴직 기간(사용자 조정)
    mother_max_months: int = 18
    father_min_months: int = 0
    father_max_months: int = 6
    objective: Literal["net_cash", "gov_benefit"] = "net_cash"


class CompanyProgram(BaseModel):
    name: str
    amount: int | None = None
    note: str = ""


class WorkInfo(BaseModel):
    """직장 제도 추천용(계산은 프론트엔드 TS 엔진 workplace.ts)."""

    mother_employment_start: date | None = None
    father_employment_start: date | None = None
    mother_weekly_hours: int = 40
    father_weekly_hours: int = 40
    mother_contract_end: date | None = None
    mother_night_or_shift: bool = False
    mother_can_reduce: bool = True
    father_can_reduce: bool = True
    care_need_hours_per_week: int = 0
    care_need_until_months: int = 36
    company_programs: list[CompanyProgram] = Field(default_factory=list)


class ProfileData(BaseModel):
    current_region_code: str = "3611000000"
    current_residence_since: date | None = None  # 현 거주지 전입일(미입력 시 거주기간 요건 판단불가)
    married: bool = True
    employment: Literal["dual", "single", "none"] = "dual"
    mother_insured: bool = True  # 고용보험 피보험자
    father_insured: bool = True
    mother_monthly_wage: int | None = None  # 통상임금(월)
    father_monthly_wage: int | None = None
    mother_employer_size: Literal["priority", "large"] = "large"  # 우선지원대상기업 / 대규모기업
    father_employer_size: Literal["priority", "large"] = "large"
    household_annual_income: int | None = None  # 미입력 시 월급여 합 × 12
    assets: int | None = None
    birth_order: int = 1
    # 산모 상태(수시 변경 가능 — /api/mother-status 로 변경 시 이력 기록 후 여기 반영)
    pregnancy_stage: Literal["planning", "pregnant", "postpartum", "ended"] = "pregnant"
    planned_conception_date: date | None = None  # 임신 준비 단계에서 예상 임신 시점
    due_date: date = date(2027, 8, 20)
    actual_birth_date: date | None = None
    multiples: int = 1
    high_risk_pregnancy: bool = False
    mother_conditions: list[str] = Field(default_factory=list)  # 예: 임신성 당뇨, 조산 위험, 입원
    mother_status_note: str | None = None
    owns_home: bool = True
    home_region_code: str | None = "3611000000"
    home_price: int | None = None
    has_mortgage: bool = True
    mortgage_balance: int | None = None
    mortgage_rate_pct: float | None = None
    own_home_rental_income_monthly: int = 0  # 전출 기간 보유주택 임대수입(있을 때)
    analysis_date: date | None = None  # None → 시스템 현재 날짜(Asia/Seoul)
    horizon_child_age_years: int = 18
    discount_rate_pct: float = 0.0
    voucher_ratio: float = 1.0
    local_currency_ratio: float = 1.0
    interest_regions: list[str] = Field(default_factory=lambda: list(DEFAULT_INTEREST))
    candidate_regions: list[CandidateRegion] = Field(
        default_factory=lambda: [CandidateRegion(region_code=c) for c in DEFAULT_INTEREST if c != "3611000000"]
    )
    leave: LeaveConstraints = Field(default_factory=LeaveConstraints)
    search_post_birth_moves: bool = True  # 출생 후 중간 전입도 탐색
    max_post_birth_move_months: int = 12
    work: WorkInfo = Field(default_factory=WorkInfo)

    def today(self) -> date:
        return self.analysis_date or datetime.now(ZoneInfo("Asia/Seoul")).date()

    def birth_date(self) -> date:
        """분석 기준 출생일: 실제 출생일 > 출산 예정일 > (준비 단계) 예상 임신일 + 280일."""
        if self.actual_birth_date:
            return self.actual_birth_date
        if self.pregnancy_stage == "planning" and self.planned_conception_date:
            from datetime import timedelta

            return self.planned_conception_date + timedelta(days=266)
        return self.due_date

    def annual_income(self) -> int | None:
        if self.household_annual_income is not None:
            return self.household_annual_income
        wages = [w for w in (self.mother_monthly_wage, self.father_monthly_wage) if w is not None]
        if self.employment == "dual" and len(wages) < 2:
            return None
        if not wages:
            return None
        return sum(wages) * 12

    def household_size_after_birth(self) -> int:
        parents = 2 if self.married else 1
        return parents + (self.birth_order - 1) + self.multiples
