"""정책 규칙 스키마.

원칙: 원문에서 확인되지 않은 요건은 None 으로 둔다. 엔진은 None 을 임의로 추정하지 않고
'판단불가(확인필요)' 로 분류하여 합산에서 제외한다.
"""

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field


class Tier(BaseModel):
    from_month: int  # 자녀 개월령(출생월=0, 음수=임신 중)
    to_month: int  # 포함
    amount: int


class Installment(BaseModel):
    offset_months: int  # 출생일 기준 개월
    amount: int


class Benefit(BaseModel):
    kind: Literal["lump", "installments", "monthly", "annual", "calculator", "info"] = "info"
    value_type: Literal["cash", "voucher", "local_currency", "tax_credit", "interest_subsidy", "service", "info"] = "cash"
    amount: int | None = None
    amount_by_order: dict[str, int] | None = None  # {"1":..., "2":..., "3+":...}
    per_child: bool = False  # 다태아 시 자녀 수만큼
    installments: list[Installment] | None = None
    installments_by_order: dict[str, list[Installment]] | None = None
    tiers: list[Tier] | None = None
    start_month: int = 0
    end_month: int = 0
    payment_delay_months: int = 0
    cash_equivalent_ratio: float = 1.0  # 바우처·지역화폐 환금 가치 비율(사용자 조정)
    calculator: str | None = None
    params: dict = Field(default_factory=dict)


class Eligibility(BaseModel):
    birth_orders: list[int] | None = None  # 3 은 '셋째 이상'
    max_income_median_pct: float | None = None
    max_household_income: int | None = None
    requires_dual_income: bool | None = None
    requires_homeowner: bool | None = None
    requires_mortgage: bool | None = None
    max_home_price: int | None = None
    requires_high_risk: bool | None = None
    child_born_from: date | None = None  # 경과규정: 적용 출생일 시작
    child_born_until: date | None = None
    unverified_conditions: list[str] = Field(default_factory=list)  # 원문 확인이 필요한 조건(판단불가 처리)


class Residency(BaseModel):
    """지자체 정책의 거주 요건. None = 원문 미확인."""

    anchor: Literal["birth", "pregnancy", "application"] | None = "birth"
    min_months_before_anchor: int | None = None
    who: Literal["mother", "either", "both"] | None = None  # 주민등록 요구 대상(자녀는 모와 동일 세대로 가정)
    post_fulfillment_allowed: bool | None = None  # 출생 후 거주기간 사후 충족 허용
    post_fulfillment_deadline_months: int | None = None
    # 사후충족 기간을 어디서부터 세는지: move_in(전입일부터 누적) | anchor(출생일 등 기준일부터, 예: 세종 '출생일 포함 3개월 이상')
    post_fulfillment_from: Literal["move_in", "anchor"] = "move_in"
    application_deadline_months: int | None = None  # 출생 후 신청기한
    stop_on_move: bool | None = None  # 전출 시 잔여 지급 중단
    clawback_if_moved_within_months: int | None = None  # 출생 후 N개월 내 전출 시 환수
    clawback_ratio: float = 1.0
    real_residence_required: bool = True  # 실거주 요건(위장전입 불가)
    evidence: list[str] = Field(default_factory=list)  # 원문 근거 문장


class PolicyRule(BaseModel):
    id: int
    title: str
    category: str
    stage: str
    region_code: str | None = None
    region_name: str | None = None
    level: str = "national"
    benefit: Benefit = Field(default_factory=Benefit)
    eligibility: Eligibility = Field(default_factory=Eligibility)
    residency: Residency = Field(default_factory=Residency)
    exclusive_group: str | None = None
    dedupe_key: str | None = None
    data_status: str = "COLLECTED_NEEDS_REVIEW"
    source_url: str | None = None
    legal_basis: str | None = None
    notes: str | None = None


STATUS_RANK = {"VERIFIED": 4, "SAMPLE_UNVERIFIED": 3, "TEST_FICTIONAL": 2, "COLLECTED_NEEDS_REVIEW": 1}


def missing_residency_fields(r: Residency) -> list[str]:
    """지자체 정책 판정에 꼭 필요한데 원문에서 확인되지 않은 항목."""
    missing = []
    if r.anchor is None:
        missing.append("거주요건 기준일(출생일/신청일)")
    if r.min_months_before_anchor is None:
        missing.append("기준일 전 최소 거주기간")
    if r.who is None:
        missing.append("주민등록 대상(모/부모 중 1인/부모 모두)")
    if r.stop_on_move is None:
        missing.append("전출 시 지급 중단 여부")
    if r.anchor == "application" and r.application_deadline_months is None:
        missing.append("출생 후 신청기한")
    if r.post_fulfillment_allowed is None:
        missing.append("사후 충족 허용 여부")
    if r.post_fulfillment_allowed and r.post_fulfillment_deadline_months is None:
        missing.append("사후 충족 기한")
    return missing
