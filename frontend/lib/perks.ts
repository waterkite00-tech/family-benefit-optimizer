// 무료·현물·생활 혜택(보건소 물품, 무료 검사, 교통·주차 할인, 매장 혜택). 현금 지원금이 아니라 '받으러 가야 하는 것'.
// level: official(기관 공식 페이지) | secondary(언론·안내 요약 — 방문 전 확인)
import { addDays, daysBetween, pregnancyStart, type D } from "./engine/dates";
import { isWithin, type Parents } from "./engine/residence";

export interface Perk {
  id: string;
  title: string;
  cat: "보건소 물품" | "무료 검사" | "교통·주차" | "방문·대여 서비스" | "매장·생활" | "조건부 지원";
  regions?: string[]; // 없으면 전국
  value: string; // 무엇을 받는지
  window: { from_week?: number; to_week?: number; from_child_month?: number; to_child_month?: number; note: string };
  how: string;
  docs?: string[];
  where?: string;
  phone?: { label: string; tel: string };
  condition?: string; // 조건부 혜택의 조건
  guide_id?: string;
  level: "official" | "secondary";
  checked: string;
  source: { label: string; url: string };
}

const SJ = "3611000000";
const DJ = "3000000000";
const SOUTH = "세종 남부통합보건지소 아동모성팀(새롬종합복지센터 3층 313호)";
const SJ_PREG = { label: "세종시보건소 임산부 지원", url: "https://www.sejong.go.kr/health/sub03_04_10.do" };
const SJ_MOM = { label: "세종시보건소 맘편한 임신 통합서비스", url: "https://www.sejong.go.kr/health/sub03_04_16.do" };

export const PERKS: Perk[] = [
  { id: "folic", title: "엽산제", cat: "보건소 물품", regions: [SJ], value: "엽산 2갑 이내(최대 약 3개월분), 무료", window: { to_week: 12, note: "임신 12주 미만(임신 후 3개월까지)" },
    how: "임산부 등록 시 함께 수령. 정부24 맘편한 임신으로 신청하면 착불 택배 가능", docs: ["세종 주소 신분증", "산모수첩 또는 임신확인서"], where: SOUTH,
    phone: { label: "남부통합보건지소", tel: "044-301-2424" }, guide_id: "sejong_pregnancy_register", level: "official", checked: "2026-11-11", source: SJ_PREG },
  { id: "iron1", title: "철분제(1차 2갑)", cat: "보건소 물품", regions: [SJ], value: "철분제 2갑, 무료(총 5갑 중)", window: { from_week: 16, note: "임신 16주부터 분만 전까지" },
    how: "임산부 등록 후 16주 이후 수령", docs: ["세종 주소 신분증", "산모수첩"], where: SOUTH, phone: { label: "남부통합보건지소", tel: "044-301-2424" },
    guide_id: "sejong_pregnancy_register", level: "official", checked: "2026-11-11", source: SJ_PREG },
  { id: "iron2", title: "철분제(2차 3갑)", cat: "보건소 물품", regions: [SJ], value: "철분제 3갑 추가, 무료", window: { from_week: 20, note: "임신 20주 이후 재방문" },
    how: "20주 이후 남부통합보건지소 재방문", docs: ["세종 주소 신분증", "산모수첩"], where: SOUTH, phone: { label: "남부통합보건지소", tel: "044-301-2424" },
    level: "official", checked: "2026-11-11", source: SJ_PREG },
  { id: "prenatal_test", title: "초기 임신부 산전검사(5종 혈액검사)", cat: "무료 검사", regions: [SJ], value: "혈액형·B형간염·매독·에이즈·헤모글로빈 검사 무료", window: { to_week: 12, note: "임신 12주 이내" },
    how: "남부통합보건지소 3층 임상병리실, 평일 09:00~16:30 방문. 결과는 G-health(g-health.kr) 통합검사결과조회", docs: ["신분증", "주민등록등본(행정정보 동의 시 생략)", "임신확인서 또는 산모수첩"], where: SOUTH,
    phone: { label: "남부통합보건지소", tel: "044-301-2422" }, level: "official", checked: "2026-11-11", source: { label: "세종시보건소 신혼부부·초기임신부 건강검진", url: "https://www.sejong.go.kr/health/sub03_04_17.do" } },
  { id: "newlywed_test", title: "신혼부부 건강검진(임신 준비)", cat: "무료 검사", regions: [SJ], value: "매독·에이즈·혈액형·B형간염·헤모글로빈·풍진항체(여성) 검사, 평생 1회", window: { to_week: 0, note: "임신 준비 중(결혼 시점 무관)" },
    how: "남부통합보건지소 평일 09:00~16:30", docs: ["신분증", "주민등록등본(동의 시 생략)", "배우자와 주소가 다르면 가족관계증명서"], where: SOUTH,
    phone: { label: "남부통합보건지소", tel: "044-301-2422" }, level: "official", checked: "2026-11-11", source: { label: "세종시보건소 신혼부부·초기임신부 건강검진", url: "https://www.sejong.go.kr/health/sub03_04_17.do" } },
  { id: "mch_book", title: "모자보건수첩", cat: "보건소 물품", regions: [SJ], value: "모자보건수첩 배부", window: { note: "임산부 등록 시" },
    how: "임산부 등록(정부24 맘편한 임신 또는 방문) 시 수령", level: "official", checked: "2026-11-11", source: SJ_MOM, guide_id: "sejong_pregnancy_register" },
  { id: "car_sign", title: "임산부 자동차 표지", cat: "교통·주차", regions: [SJ], value: "세종시 공영주차장 주차요금 50% 할인(차량 1대)", window: { note: "임신 중" },
    how: "임산부 등록 때 신청. 정부24 신청 시 착불 택배. 배우자 대리 신청은 임산부·배우자 신분증과 임신확인서 지참", where: SOUTH,
    phone: { label: "남부통합보건지소", tel: "044-301-2424" }, level: "official", checked: "2026-11-11", source: SJ_MOM },
  { id: "badge", title: "임산부 배지", cat: "교통·주차", value: "대중교통 임산부 배려석 양보 요청 표시(배지 자체에 할인은 없음)", window: { note: "임신 확인 후" },
    how: "보건소 임산부 등록 시 받음(일부 지역은 지하철 역무실 배부). 유료 거래는 금지", level: "secondary", checked: "2026-12-09",
    source: { label: "머니투데이(2026.7)", url: "https://www.mt.co.kr/society/2026/07/21/2026072115221750923" } },
  { id: "ktx", title: "맘편한 KTX", cat: "교통·주차", value: "KTX 특실을 일반실 요금으로 이용", window: { to_child_month: 12, note: "신청일부터 출산예정일 + 1년까지" },
    how: "정부24 → 원스톱서비스 → 맘편한 임신에서 함께 신청 후 코레일 이용", phone: { label: "코레일", tel: "1544-7788" }, level: "official", checked: "2026-11-11", source: SJ_MOM },
  { id: "srt", title: "SRT 임산부 할인", cat: "교통·주차", value: "지정 좌석 30% 할인(세부 조건은 SR 확인)", window: { to_child_month: 12, note: "신청일부터 출산예정일 + 1년까지" },
    how: "정부24 맘편한 임신으로 신청 후 SRT 이용", phone: { label: "에스알", tel: "1800-1472" }, level: "official", checked: "2026-11-11", source: SJ_MOM },
  { id: "airport", title: "공항·항공사 임산부 우선 수속", cat: "교통·주차", value: "전용 카운터·우선 탑승 등(항공사·공항별 상이)", window: { note: "임신 중" },
    how: "탑승 항공사 고객센터·홈페이지에서 조건 확인(임신 주수별 탑승 제한도 함께 확인)", level: "secondary", checked: "2026-12-09",
    source: { label: "머니투데이(2026.7)", url: "https://www.mt.co.kr/society/2026/07/21/2026072115221750923" } },
  { id: "sungsimdang", title: "성심당 임산부 우선 입장·할인", cat: "매장·생활", regions: [DJ, SJ], value: "임산부 본인 + 동반 1명 대기 없이 입장, 결제 5% 할인(일부 매장·선착순 제품 제외)", window: { note: "임신 중" },
    how: "임산부 배지만으로는 불가 — 임신확인서 또는 산모수첩 + 신분증 지참(출산예정일·신분 대조). 조건이 바뀔 수 있어 방문 전 성심당 공식 안내 확인", docs: ["임신확인서 또는 산모수첩", "신분증"],
    level: "secondary", checked: "2026-12-09", source: { label: "한국경제(2026.7)", url: "https://www.hankyung.com/article/202607229224v" } },
  { id: "home_visit", title: "생애 초기 건강관리(간호사 가정방문)", cat: "방문·대여 서비스", regions: [SJ], value: "간호사·사회복지사 가정방문(출산 후 8주 내 1회, 필요 시 24개월까지), 소득 무관", window: { to_child_month: 2, note: "임신 중 ~ 출산 후 8주" },
    how: "e보건소 또는 남부통합보건지소 신청", guide_id: "sejong_home_visit", level: "official", checked: "2026-11-11", source: SJ_PREG },
  { id: "breast_pump", title: "유축기 대여", cat: "방문·대여 서비스", regions: [SJ], value: "유축기(스펙트라S2+) 1개월 무료 대여", window: { from_child_month: 0, to_child_month: 12, note: "출산 후" },
    how: "남부통합보건지소 방문(소모품은 개인 구입)", docs: ["세종 주소 신분증", "출생증명서"], where: SOUTH, guide_id: "sejong_breast_pump", level: "official", checked: "2026-11-11", source: SJ_PREG },
  { id: "postpartum_voucher", title: "산모·신생아 건강관리(산후도우미 바우처)", cat: "방문·대여 서비스", regions: [SJ], value: "건강관리사 가정방문 서비스(본인부담금 있음)", window: { from_week: 34, to_child_month: 2, note: "출산예정일 40일 전 ~ 출산 후 60일 신청" },
    how: "복지로 또는 남부통합보건지소. ※ 시 ‘맘편한 임신’ 안내에는 ‘출산 후 30일’로 적혀 있어 페이지 간 차이 — 044-301-2423 확인 권장", guide_id: "sejong_postpartum_care", level: "official", checked: "2026-12-07",
    source: { label: "세종시보건소 산모·신생아 건강관리", url: "https://www.sejong.go.kr/health/sub03_04_02.do" } },
  { id: "metabolic", title: "신생아 선천성대사이상 검사비", cat: "무료 검사", regions: [SJ], value: "외래 선별검사 본인부담금 일부 지원(최대 2회), 확진검사 7만원 한도", window: { from_child_month: 0, to_child_month: 12, note: "검사는 출생 후 28일 이내, 비용 신청은 출생일부터 1년 이내" },
    how: "e보건소 공공보건포털·아이마중 앱 또는 남부통합보건지소(입원 중 검사는 대상 아님 여부 병원 확인)", docs: ["신청서·개인정보 동의서", "검사비 영수증", "검사비 상세내역서", "통장 사본"],
    phone: { label: "남부통합보건지소", tel: "044-301-2425" }, level: "official", checked: "2026-11-11", source: { label: "세종시보건소 선천성대사이상검사", url: "https://www.sejong.go.kr/health/sub03_04_04.do" } },
  { id: "hearing", title: "신생아 난청 선별검사비", cat: "무료 검사", regions: [SJ], value: "외래 선별검사 본인부담금 일부 지원(최대 2회, 입원 중 검사는 본인부담 없음), 확진검사 7만원 한도", window: { from_child_month: 0, to_child_month: 12, note: "검사는 출생 후 28일 이내, 비용 신청은 출생일부터 1년 이내" },
    how: "e보건소·아이마중 앱 또는 남부통합보건지소", docs: ["신분증", "검사비 영수증", "검사비 세부내역서", "검사 결과지", "통장 사본"], phone: { label: "남부통합보건지소", tel: "044-301-2425" },
    level: "official", checked: "2026-11-11", source: { label: "세종시보건소 선천성 난청검사", url: "https://www.sejong.go.kr/health/sub03_04_05.do" } },
  { id: "infant_checkup", title: "영유아 건강검진(8회)", cat: "무료 검사", value: "생후 14~35일부터 66~71개월까지 8회 검진(문진·진찰·발달평가·구강검진)", window: { from_child_month: 0, to_child_month: 71, note: "검진 시기별(체크리스트에 날짜 표시)" },
    how: "검진기관에 전화 예약 후 방문(보건소에서는 검진 안 함). 검진기관은 건강보험공단 홈페이지에서 조회", docs: ["건강보험증", "건강검진표"], phone: { label: "국민건강보험공단", tel: "1577-1000" },
    level: "official", checked: "2026-11-11", source: { label: "세종시보건소 영유아 건강검진", url: "https://www.sejong.go.kr/health/sub03_04_07.do" } },
  { id: "nutrition_plus", title: "영양플러스(보충식품 패키지)", cat: "조건부 지원", regions: [SJ], value: "보충식품 패키지(예: 쌀·감자·당근·달걀·우유 등), 월 1회 영양교육·빈혈검사", window: { note: "임신부·출산수유부·66개월 미만 영유아" },
    condition: "기준중위소득 80% 이하 + 영양 위험요인(임신부는 소득만 충족해도 가능). 친환경 농산물 꾸러미 참여자 제외", how: "전화 예약 → 소득·재산 조사 → 영양평가 → 선정 통보",
    docs: ["주민등록등본(동의 시 생략)", "산모수첩 또는 임신 확인 서류"], phone: { label: "세종시보건소 영양플러스", tel: "044-301-2115" }, level: "official", checked: "2026-11-11",
    source: { label: "세종시보건소 영양플러스", url: "https://www.sejong.go.kr/health/sub03_02_09.do" } },
  { id: "diaper", title: "기저귀·조제분유 지원", cat: "조건부 지원", regions: [SJ], value: "기저귀 월 9만원, 조제분유 월 11만원(모유수유 불가 시)", window: { from_child_month: 0, to_child_month: 24, note: "출생일 포함 60일 이내 신청 시 24개월분" },
    condition: "기초생활·차상위·한부모 가구, 또는 기준중위소득 100% 이하 장애인·다자녀(2명 이상) 가구", how: "복지로 '저소득층 기저귀·조제분유 지원사업' 또는 남부통합보건지소",
    phone: { label: "남부통합보건지소", tel: "044-301-2423" }, level: "official", checked: "2026-12-07", source: { label: "세종시보건소 기저귀·조제분유 지원", url: "https://www.sejong.go.kr/health/sub03_04_08.do" } },
  { id: "energy_voucher", title: "에너지바우처", cat: "조건부 지원", value: "난방·냉방비 바우처", window: { note: "모집 기간 내" },
    condition: "생계·의료·주거·교육급여 수급 가구 중 임산부 포함 등 요건(공고 확인)", how: "맘편한 임신 통합서비스 항목 — 주민센터·정부24 확인", level: "official", checked: "2026-11-11", source: SJ_MOM },
];

export type PerkStatus = "now" | "soon" | "after_birth" | "passed" | "always" | "conditional";
export const PERK_STATUS_LABEL: Record<PerkStatus, string> = {
  now: "지금 받을 수 있음",
  soon: "곧 받을 수 있음",
  after_birth: "출산 후",
  passed: "기간 지남",
  always: "임신 중 언제든",
  conditional: "해당 시",
};

export function perkStatus(k: Perk, ctx: { stage: string; birth: D; today: D }): { status: PerkStatus; from?: D; to?: D } {
  if (k.condition) return { status: "conditional" };
  const ps = pregnancyStart(ctx.birth);
  const w = k.window;
  const born = ctx.stage === "postpartum";
  const wk = (n: number) => addDays(ps, n * 7);
  const cm = (n: number) => addDays(ctx.birth, Math.round(n * 30.4));
  if (w.to_week === 0) return { status: ctx.stage === "planning" ? "now" : "passed" };
  let from: D | undefined;
  let to: D | undefined;
  if (w.from_week != null) from = wk(w.from_week);
  if (w.to_week != null) to = wk(w.to_week);
  if (w.from_child_month != null) from = cm(w.from_child_month);
  if (w.to_child_month != null) to = cm(w.to_child_month);
  if (from == null && to == null) return { status: born ? "passed" : "always" };
  if (from == null && w.to_week != null) from = ps;
  if (to == null && w.from_week != null) to = ctx.birth;
  if (from && ctx.today < from) return { status: from >= ctx.birth && !born ? "after_birth" : "soon", from, to };
  if (to && ctx.today > to) return { status: "passed", from, to };
  return { status: "now", from, to };
}

export function perksFor(region: string, parents: Parents): Perk[] {
  return PERKS.filter((k) => !k.regions || k.regions.some((r) => isWithin(region, r, parents)));
}

/** 체크리스트용: 날짜가 정해진 현물 혜택 수령 일정(세종 거주자) */
export function perkTasks(region: string, parents: Parents, birth: D) {
  const ps = pregnancyStart(birth);
  const wk = (n: number) => addDays(ps, n * 7);
  const t = (key: string, date: D, title: string, detail: string, due: D | null, phase = "pregnancy") => ({
    key, date, title, phase, category: "benefit", detail, due, priority: 2, verify: false, policy_id: null, source: "perk", links: [] as string[],
  });
  const out = [
    t("prep_docs", wk(5), "산모수첩·임신확인서 받고 신분증과 함께 챙기기", "엽산·철분제, 무료 산전검사, 주차표지, 성심당 우선입장 등에서 확인함. 임신확인서는 산부인과, 모자보건수첩은 보건소 등록 때 받음", wk(8)),
  ];
  if (isWithin(region, SJ, parents)) {
    out.push(t("perk_prenatal_test", wk(5), "무료 산전검사(5종 혈액검사) 받기", "남부통합보건지소 평일 09:00~16:30", wk(12)));
    out.push(t("perk_iron1", wk(16), "철분제 1차(2갑) 받기", "남부통합보건지소 또는 정부24 맘편한 임신", null));
    out.push(t("perk_iron2", wk(20), "철분제 2차(3갑) 받으러 재방문", "임신 20주 이후", birth));
    out.push(t("perk_ktx", wk(8), "맘편한 KTX·SRT 할인 신청", "정부24 맘편한 임신", null));
    out.push(t("perk_newborn_claim", addDays(birth, 7), "신생아 선천성대사이상·난청 검사비 신청", "출생일부터 1년 이내, e보건소·아이마중 앱", addDays(birth, 365), "birth"));
  }
  return out;
}

/** 들고 다니면 혜택을 받는 서류(혜택 카드의 준비물에서 자동 집계) */
export const KIT = [
  { id: "id", name: "신분증", how: "주소가 확인되는 신분증(세종 보건소는 운전면허증·복지카드 가능)", match: /신분증/ },
  { id: "mombook", name: "산모수첩 또는 임신확인서", how: "임신확인서는 산부인과에서, 모자보건수첩은 보건소 임산부 등록 때 받음. 기관마다 원본·사본 인정 여부가 달라 원본 지참이 안전", match: /산모수첩|임신확인서|임신 확인 서류/ },
];
export function carryKit(items: { k: Perk; s: { status: PerkStatus } }[]) {
  const usable = items.filter((x) => x.s.status !== "passed" && x.s.status !== "conditional");
  return KIT.map((kit) => ({ ...kit, perks: usable.filter((x) => (x.k.docs || []).some((d) => kit.match.test(d))).map((x) => x.k) }));
}

export const daysLeft = (today: D, to?: D) => (to ? daysBetween(today, to) : null);
