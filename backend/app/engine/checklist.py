"""임신 준비 → 임신 → 출산 → 양육 단계의 일자별 체크리스트 생성.

- 산모 상태(단계·예정일·실제 출생일·다태아·고위험 등)가 바뀌면 날짜가 다시 계산된다.
- 각 항목의 key 는 결정적이므로 상태가 바뀌어도 완료 여부가 유지된다.
- 최적화 결과(최적 전입 시나리오·휴직 계획·지자체 정책 지급일)가 있으면 해당 일정이 함께 들어간다.
- 법정 기한·지원 기준은 개정될 수 있으므로 각 항목에 '확인 필요' 여부를 표시한다.
"""

from dataclasses import asdict, dataclass, field
from datetime import date, timedelta

from .dates import add_months, pregnancy_start
from .profile import ProfileData


@dataclass
class Task:
    key: str
    date: date  # 시작(할 일 표시) 일자
    title: str
    phase: str  # preconception | pregnancy | birth | postpartum | infant | finance | residence | leave
    category: str  # admin | health | benefit | work | residence | prep
    detail: str = ""
    due: date | None = None  # 마감
    priority: int = 2  # 1 높음 · 2 보통 · 3 낮음
    verify: bool = False  # 공식 기준 재확인 필요
    policy_id: int | None = None
    source: str = "rule"  # rule | optimization
    links: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        d = asdict(self)
        d["date"] = self.date.isoformat()
        d["due"] = self.due.isoformat() if self.due else None
        return d


VACCINES = [  # (생후 개월, 이름)
    (0, "B형간염 1차(출생 직후)"),
    (0, "BCG(결핵) — 생후 4주 이내"),
    (1, "B형간염 2차"),
    (2, "DTaP·폴리오·Hib·폐렴구균·로타 1차"),
    (4, "DTaP·폴리오·Hib·폐렴구균·로타 2차"),
    (6, "DTaP·폴리오·Hib·폐렴구균 3차, B형간염 3차, 인플루엔자(매년)"),
    (12, "MMR·수두·A형간염 1차, Hib·폐렴구균 4차, 일본뇌염"),
    (15, "DTaP 4차"),
]
CHECKUPS = [  # 영유아 건강검진 (시작 개월, 종료 개월)
    (0, 1, "1차(생후 14~35일)"),
    (4, 6, "2차"),
    (9, 12, "3차"),
    (18, 24, "4차"),
    (30, 36, "5차"),
    (42, 48, "6차"),
    (54, 60, "7차"),
    (66, 71, "8차"),
]


def build_checklist(p: ProfileData, opt: dict | None = None, today: date | None = None) -> list[Task]:
    today = today or p.today()
    birth = p.birth_date()
    pstart = pregnancy_start(birth)
    born = p.actual_birth_date is not None
    T: list[Task] = []

    def wk(n: int) -> date:
        return pstart + timedelta(weeks=n)

    def add(*a, **k) -> None:
        T.append(Task(*a, **k))

    # ── 임신 준비 ──
    if p.pregnancy_stage == "planning":
        base = p.planned_conception_date or today
        add("pre_folic", base - timedelta(days=90), "엽산 복용 시작(임신 3개월 전부터)", "preconception", "health", "보건소 임신 준비 지원 확인", priority=1)
        add("pre_checkup", base - timedelta(days=90), "임신 사전건강관리(가임력 검사) 지원 신청", "preconception", "benefit", "보건소·e보건소. 부부 각각 신청", verify=True)
        add("pre_vaccine", base - timedelta(days=120), "풍진·B형간염·수두 항체 확인 및 접종", "preconception", "health", "생백신 접종 후 1개월 피임 권고")
        add("pre_work", base - timedelta(days=60), "회사 모성보호·난임치료휴가 제도 확인", "preconception", "work")
        add("pre_residence", today, "출산 지원 거주요건 확인(임신 전 전입 시 유리)", "preconception", "residence", "최적화 결과의 '전입 마감일' 확인", priority=1)

    if p.pregnancy_stage == "ended":
        add("loss_leave", today, "유산·사산휴가 신청(사업주)", "pregnancy", "work", "임신 주수에 따라 휴가 기간 상이 — 고용24 확인", priority=1, verify=True)
        add("loss_voucher", today, "국민행복카드 잔액 사용 기한 확인", "pregnancy", "benefit", verify=True)
        add("loss_care", today, "산모 건강 회복 진료·심리 상담 지원 확인(보건소·정신건강복지센터)", "pregnancy", "health")
        return T

    # ── 임신 ──
    add("preg_confirm", wk(5), "임신 확인 진료 및 임신확인서 발급", "pregnancy", "health", priority=1)
    add("preg_voucher", wk(6), "국민행복카드(임신·출산 진료비) 신청", "pregnancy", "benefit", "카드사·건강보험공단. 다태아는 지원액 추가", due=wk(12), priority=1, verify=True)
    add("preg_register", wk(6), "보건소 임산부 등록(엽산·철분제·모자보건수첩)", "pregnancy", "admin", due=wk(12))
    add("preg_childcare_wait", wk(8), "어린이집 입소대기 신청(임신 중 가능)", "pregnancy", "prep", "아이사랑(childcare.go.kr)", links=["https://www.childcare.go.kr/"])
    add("preg_short_hours_1", wk(6), "임신기 근로시간 단축 신청(임신 초기)", "pregnancy", "work", "적용 주수 범위는 개정 이력 확인", due=wk(12), verify=True)
    add("preg_nt", wk(11), "1차 기형아 검사(NT 등)", "pregnancy", "health", due=wk(14))
    add("preg_postnatal_center", wk(12), "산후조리원 상담·예약", "pregnancy", "prep", due=wk(20))
    add("preg_quad", wk(15), "2차 기형아 검사", "pregnancy", "health", due=wk(20))
    add("preg_anomaly", wk(20), "정밀 초음파", "pregnancy", "health", due=wk(24))
    add("preg_gdm", wk(24), "임신성 당뇨 검사", "pregnancy", "health", due=wk(28))
    add("preg_tdap", wk(27), "Tdap(백일해) 접종 — 산모·가족", "pregnancy", "health", due=wk(36))
    add("preg_short_hours_2", wk(32), "임신기 근로시간 단축 신청(임신 후기)", "pregnancy", "work", verify=True)
    add("preg_gbs", wk(35), "GBS 검사", "pregnancy", "health", due=wk(37))
    add("preg_maternity_req", birth - timedelta(days=75), "출산전후휴가 사용 신청(회사)", "pregnancy", "work", "출산 전후 90일(다태아 120일), 출산 후 45일 이상 확보", due=birth - timedelta(days=46), priority=1)
    add("preg_home_care", birth - timedelta(days=40), "산모·신생아 건강관리 서비스 신청", "pregnancy", "benefit", "출산 예정 40일 전부터 신청 가능 — 신청 기한은 보건소 확인", due=birth + timedelta(days=60), priority=1, verify=True)
    add("preg_bag", birth - timedelta(days=30), "출산 가방·신생아 용품 준비", "pregnancy", "prep")
    if p.multiples > 1:
        add("preg_multiples", wk(8), "다태아 추가 지원 확인(진료비·출산휴가 120일·지자체)", "pregnancy", "benefit", priority=1, verify=True)
    if p.high_risk_pregnancy or p.mother_conditions:
        cond = ", ".join(p.mother_conditions) or "고위험 임신"
        add("preg_highrisk", today, f"고위험 임산부 의료비 지원 확인({cond})", "pregnancy", "benefit", "분만 후 일정 기간 내 신청 — 보건소 확인", priority=1, verify=True)
        add("preg_highrisk_work", today, "의사 소견서 기반 근로시간 단축·휴가 상담", "pregnancy", "work")

    # ── 출산 ──
    add("birth_register", birth, "출생신고 + 행복출산 원스톱 서비스 신청", "birth", "admin", "첫만남이용권·부모급여·아동수당·지자체 출산지원금 일괄 신청(정부24·주민센터)", due=birth + timedelta(days=30), priority=1)
    add("birth_parent_pay", birth, "부모급여 신청(출생일 포함 60일 이내 신청 시 소급)", "birth", "benefit", due=birth + timedelta(days=59), priority=1, verify=True)
    add("birth_child_allow", birth, "아동수당 신청(60일 이내 신청 시 소급)", "birth", "benefit", due=birth + timedelta(days=59), priority=1, verify=True)
    add("birth_first_meet", birth, "첫만남이용권 신청·사용(사용기한 확인)", "birth", "benefit", due=add_months(birth, 12), verify=True)
    add("birth_insurance", birth, "건강보험 피부양자 등록", "birth", "admin", due=birth + timedelta(days=30))
    add("birth_screening", birth, "신생아 선천성 대사이상·난청 선별검사", "birth", "health", due=birth + timedelta(days=28))
    add("birth_spouse_leave", birth, "배우자 출산휴가 사용(분할 사용 가능)", "birth", "work", "사용 기한·일수는 개정 기준 확인", due=birth + timedelta(days=120), verify=True)
    add("birth_tax", date(birth.year + 1, 1, 15), "연말정산: 출산·입양 세액공제, 의료비 공제 반영", "finance", "benefit", due=date(birth.year + 1, 2, 28), verify=True)
    if p.has_mortgage:
        add("birth_mortgage", birth + timedelta(days=14), "신생아 특례 대환으로 주담대 금리 낮추기 상담", "finance", "benefit", "원금이 아니라 이자를 줄이는 제도 — 지금 금리와 특례금리(연 1.8~4.5%) 비교 후 진행", due=add_months(birth, 24), verify=True, links=["https://nhuf.molit.go.kr/"])

    for m, name in VACCINES:
        add(f"vac_{m}_{name[:6]}", add_months(birth, m), f"예방접종: {name}", "infant", "health")
    for a, b, name in CHECKUPS:
        add(f"checkup_{a}", add_months(birth, a) + (timedelta(days=14) if a == 0 else timedelta()), f"영유아 건강검진 {name}", "infant", "health", due=add_months(birth, b))

    # ── 최적화 결과 연동 ──
    if opt:
        top = (opt.get("top") or [None])[0]
        if top and top.get("move_date"):
            md = date.fromisoformat(top["move_date"])
            add("res_move", md - timedelta(days=30), f"전입 준비: {top['region_name']}", "pregnancy", "residence", "실거주 주택·이사·통근 확정. 위장전입 금지", due=md, priority=1, source="optimization")
            add("res_register", md, f"전입신고({top['region_name']}) — 14일 이내", "pregnancy", "residence", due=md + timedelta(days=14), priority=1, source="optimization")
        if top and top.get("return_date"):
            rd = date.fromisoformat(top["return_date"])
            add("res_return", rd, "복귀 전입 가능 시점(환수·지급중단 기간 경과 확인 후)", "infant", "residence", priority=1, source="optimization")
        eligible_ids = {x["policy_id"] for x in (top or {}).get("policies", []) or [] if x["status"] == "eligible"}
        for f in opt.get("feasibility", []):
            if top and f.get("candidate_region") == top.get("region_code") and f.get("hold_until") and f["policy_id"] in eligible_ids:
                add(f"res_hold_{f['policy_id']}", today if not born else birth, f"전출 금지 유지: {f['title']}", "infant", "residence", f"{f['hold_until']} 전 전출 시 지급중단·환수 위험", due=date.fromisoformat(f["hold_until"]), priority=1, source="optimization", policy_id=f["policy_id"])
        if top:
            seen = set()
            for pol in (opt.get("top") or [{}])[0].get("policies", []) or []:
                if pol["status"] != "eligible" or not pol.get("region_code") or pol["policy_id"] in seen:
                    continue
                seen.add(pol["policy_id"])
                qd = date.fromisoformat(pol["qualify_date"]) if pol.get("qualify_date") else birth
                add(f"pol_apply_{pol['policy_id']}", qd, f"신청: {pol['title']}", "birth", "benefit", "; ".join(pol.get("notes", [])), due=qd + timedelta(days=60), priority=1, source="optimization", policy_id=pol["policy_id"], verify=pol["data_status"] != "VERIFIED")
            for pol in top.get("policies", []) or []:
                if pol["status"] == "unknown" and pol.get("region_code"):
                    add(f"pol_check_{pol['policy_id']}", today, f"요건 확인 필요: {pol['title']}", "pregnancy", "admin", "; ".join(pol["reasons"]), priority=2, source="optimization", policy_id=pol["policy_id"], verify=True)
        lv = (opt.get("leave") or {}).get("best")
        if lv:
            if lv["mother_months"]:
                s = add_months(birth, 2)
                add("leave_mother", s - timedelta(days=30), f"육아휴직 신청(모, {lv['mother_months']}개월)", "postpartum", "work", "개시 30일 전 신청", due=s, priority=1, source="optimization")
            if lv["father_months"]:
                s = add_months(birth, lv["father_start_month"])
                add("leave_father", s - timedelta(days=30), f"육아휴직 신청(부, {lv['father_months']}개월{' · 6+6' if lv['six_plus_six'] else ''})", "postpartum", "work", "개시 30일 전 신청", due=s, priority=1, source="optimization")

    T.sort(key=lambda t: (t.date, t.priority))
    return T
