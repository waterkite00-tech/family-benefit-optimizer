// 신청 안내(어디서·어떻게·무슨 서류로). 공식 원문으로 확인한 내용은 level="official", 언론·안내 요약은 "secondary".
// 원문에 없는 내용은 쓰지 않는다. 바뀌기 쉬운 값(기한·금액·서류)은 checked(확인일)과 출처를 함께 둔다.
import { isWithin, type Parents } from "./engine/residence";

export interface Doc { name: string; note?: string; when?: string }
export interface Guide {
  id: string;
  title: string;
  region_code?: string; // 지역 전용 안내(해당 지역 거주자에게 우선 표시)
  level: "official" | "secondary";
  checked: string; // 확인일
  summary: string;
  deadline: string;
  who?: string;
  online?: { name: string; url: string; path?: string }[];
  offline?: { place: string; address?: string; note?: string }[];
  steps: string[];
  docs: Doc[];
  tips?: string[];
  phone?: { label: string; tel: string }[];
  sources: { label: string; url: string }[];
}

const SJ = "3611000000";
const SJ_SOUTH = { place: "세종 남부통합보건지소 아동모성팀", address: "세종시 새롬로 14, 새롬종합복지센터 3층 313호", note: "조치원읍 보건소 출산지원 업무 중단 → 이곳에서 신청" };

export const GUIDES: Guide[] = [
  {
    id: "pregnancy_voucher",
    title: "임신·출산 진료비(국민행복카드) 신청",
    level: "secondary",
    checked: "2026-12-09",
    summary: "임신 확인 후 국민행복카드에 진료비 바우처(단태아 100만원, 다태아 140만원 안내)를 받습니다. 소득 기준 없음.",
    deadline: "임신 확인 후 바로(늦게 신청해도 금액은 같지만 사용 기간이 줄어듦). 사용기한: 분만예정일(출산일) 기준 2년",
    who: "건강보험 가입자·피부양자인 임신부",
    online: [
      { name: "정부24 맘편한 임신", url: "https://www.gov.kr/portal/fertility.do" },
      { name: "국민건강보험공단", url: "https://www.nhis.or.kr/" },
      { name: "카드사 홈페이지·앱(국민행복카드 발급사)", url: "https://www.voucher.go.kr/" },
    ],
    offline: [{ place: "국민건강보험공단 지사 또는 카드사·은행 창구" }],
    steps: [
      "산부인과에서 임신 확인 후 ‘건강보험 임신·출산 진료비 지급 신청서’(또는 임신확인서) 받기",
      "국민행복카드가 없으면 카드 발급 신청, 있으면 바우처만 추가 신청",
      "바우처 등록 확인: 카드사 앱 또는 voucher.go.kr 잔액 조회",
    ],
    docs: [{ name: "임신·출산 진료비 지급 신청서(병원 발급)", note: "병원이 전산으로 등록하면 생략되는 경우 있음" }, { name: "신분증" }],
    tips: ["카드 발급만으로는 바우처가 자동 지급되지 않으니 바우처 신청 여부를 꼭 확인", "분만취약지 거주 시 추가 지원 안내가 있음 — 공단에 확인"],
    phone: [{ label: "국민건강보험공단", tel: "1577-1000" }],
    sources: [{ label: "국민건강보험공단", url: "https://www.nhis.or.kr/" }, { label: "정부24 맘편한 임신", url: "https://www.gov.kr/portal/fertility.do" }],
  },
  {
    id: "sejong_pregnancy_register",
    title: "세종 임산부 등록 · 엽산/철분제 · 임산부 자동차 표지증",
    region_code: SJ,
    level: "official",
    checked: "2026-11-11",
    summary: "세종시 주민등록 임산부 등록. 엽산(임신 12주 미만, 2갑 이내), 철분제(16주~분만 전, 5갑 이내: 첫 등록 2갑 + 20주 이후 3갑), 자동차 표지증(1대).",
    deadline: "엽산은 임신 12주 미만에만 지급 — 임신 확인 직후 등록",
    who: "주민등록지 기준 세종시 임산부",
    online: [{ name: "정부24 맘편한 임신(택배 착불 수령 가능)", url: "https://www.gov.kr/portal/fertility.do" }],
    offline: [SJ_SOUTH, { place: "각 읍면동 주민센터", note: "본인만 신청 가능. 영양제·주차증은 보건지소 직접 수령 또는 착불 택배" }],
    steps: ["신분증과 산모수첩(또는 임신확인서) 준비", "정부24 맘편한 임신 또는 남부통합보건지소 방문 신청", "임신 20주 이후 철분제 추가(3갑) 받으러 재방문"],
    docs: [
      { name: "세종 주소가 확인되는 신분증", note: "운전면허증·복지카드 가능" },
      { name: "산모수첩 또는 임신확인서" },
      { name: "(배우자가 주차증 대리 신청 시) 임산부·배우자 신분증, 임신확인서" },
    ],
    phone: [{ label: "남부통합보건지소", tel: "044-301-2424" }, { label: "남부통합보건지소", tel: "044-301-2422" }],
    sources: [{ label: "세종시보건소 임산부 지원", url: "https://www.sejong.go.kr/health/sub03_04_10.do" }],
  },
  {
    id: "pregnancy_register",
    title: "보건소 임산부 등록 · 엽산/철분제",
    level: "secondary",
    checked: "2026-12-09",
    summary: "주소지 보건소에 임산부로 등록하면 엽산·철분제 등 모자보건 서비스를 받습니다(지역별 품목·수량 상이).",
    deadline: "엽산은 임신 초기(12주 전후)까지만 지급하는 곳이 많아 임신 확인 직후 등록",
    online: [{ name: "정부24 맘편한 임신", url: "https://www.gov.kr/portal/fertility.do" }],
    offline: [{ place: "주민등록 주소지 관할 보건소" }],
    steps: ["신분증·임신확인서 준비", "정부24 맘편한 임신 또는 보건소 방문 등록"],
    docs: [{ name: "신분증" }, { name: "임신확인서 또는 산모수첩" }],
    sources: [{ label: "정부24 임산부 엽산제·철분제 지원", url: "https://www.gov.kr/portal/service/serviceInfo/SD0000016094" }],
  },
  {
    id: "sejong_postpartum_care",
    title: "세종 산모·신생아 건강관리(산후도우미) 신청",
    region_code: SJ,
    level: "official",
    checked: "2026-12-07",
    summary: "건강관리사가 집으로 방문하는 바우처 서비스. 소득(건강보험료) 기준으로 유형 판정, 서비스 일수는 태아 유형·출산 순위별로 다름(단태아 첫째: 단축 5일·표준 10일·연장 15일). 본인부담금 있음.",
    deadline: "출산예정일 40일 전부터 출산일로부터 60일까지 신청. 바우처는 출산일로부터 90일 이내 사용",
    who: "세종시 주민등록 산모",
    online: [{ name: "복지로 → ‘산모신생아건강관리’", url: "https://www.bokjiro.go.kr/" }],
    offline: [{ ...SJ_SOUTH, address: "새롬종합복지센터 3층 아동모성팀" }],
    steps: [
      "출산 40일 전부터 신청 가능 — 제공기관(산후관리센터)도 미리 알아보기",
      "복지로 온라인(서류 업로드) 또는 남부통합보건지소 방문 신청",
      "처리 결과 문자 수신 후 제공기관과 서비스 일정 계약",
    ],
    docs: [
      { name: "산모수첩", when: "방문 신청" },
      { name: "산모 신분증", when: "방문 신청" },
      { name: "남편 신분증", when: "남편이 방문할 때" },
      { name: "위임장", when: "산모·남편이 아닌 사람이 방문할 때" },
      { name: "산모수첩 또는 임신확인서", when: "출산 전 신청" },
      { name: "출생증명서", when: "출산 후 신청" },
      { name: "가족관계증명서", when: "복지로 온라인 신청(필수)" },
      { name: "재직(경력)증명서(휴직기간 명시) + 최근월 급여명세서", when: "1개월 이상 휴직 중인 경우" },
    ],
    tips: ["맞벌이는 소득이 높은 사람 100% + 낮은 사람 50%로 건강보험료 합산 판정", "결과에 이의가 있으면 통보일로부터 20일 이내 이의신청"],
    phone: [{ label: "남부통합보건지소 아동모성팀", tel: "044-301-2423" }],
    sources: [{ label: "세종시보건소 산모·신생아 건강관리 지원", url: "https://www.sejong.go.kr/health/sub03_04_02.do" }],
  },
  {
    id: "postpartum_care",
    title: "산모·신생아 건강관리(산후도우미) 신청",
    level: "secondary",
    checked: "2026-12-09",
    summary: "건강관리사 방문 바우처. 소득 기준·서비스 일수·본인부담금은 지역과 유형에 따라 다름.",
    deadline: "출산예정일 40일 전부터 출산 후 60일까지(지자체 공지 확인)",
    online: [{ name: "복지로", url: "https://www.bokjiro.go.kr/" }],
    offline: [{ place: "주민등록 주소지 관할 보건소" }],
    steps: ["관할 보건소 공지에서 신청 기간·서류 확인", "복지로 또는 보건소 방문 신청", "승인 후 제공기관과 계약"],
    docs: [{ name: "산모 신분증" }, { name: "산모수첩 또는 임신확인서(출산 전)·출생증명서(출산 후)" }, { name: "건강보험료 확인 서류(필요 시)" }],
    sources: [{ label: "정부24 산모신생아 건강관리 서비스", url: "https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13520000043" }],
  },
  {
    id: "birth_onestop",
    title: "출생신고 + 행복출산 원스톱(첫만남이용권·부모급여·아동수당)",
    level: "secondary",
    checked: "2026-12-09",
    summary: "출생신고와 함께 첫만남이용권(첫째 200만원·둘째 이상 300만원 바우처), 부모급여(0세 월 100만원·1세 월 50만원), 아동수당(월 10만원)을 한 번에 신청합니다.",
    deadline: "출생신고: 출생 후 1개월 이내. 부모급여·아동수당은 출생일 포함 60일 이내 신청해야 출생월부터 받음(안내 기준 — 주민센터 확인)",
    who: "부 또는 모(대리인은 방문 신청, 직계가족 범위는 주민센터 확인)",
    online: [{ name: "정부24 → 원스톱 서비스 → 행복출산", url: "https://www.gov.kr/" }],
    offline: [{ place: "주민등록 주소지 읍·면·동 행정복지센터(주민센터)" }],
    steps: [
      "병원에서 출생증명서 받기",
      "주민센터에서 출생신고하면서 ‘행복출산 원스톱’ 신청서 함께 작성 — 또는 출생신고 처리 후 정부24에서 온라인 신청",
      "첫만남이용권은 국민행복카드로 지급 → 카드가 없으면 미리 발급",
      "지자체 출산지원금은 원스톱으로 안 되는 곳이 있음(세종은 별도 신청 필수)",
    ],
    docs: [
      { name: "출생증명서(병원 발급)" },
      { name: "신고인 신분증" },
      { name: "부모급여·아동수당 받을 통장 사본", note: "아동 또는 보호자 명의 — 주민센터 확인" },
      { name: "국민행복카드", note: "첫만남이용권 지급용" },
      { name: "(대리인 방문 시) 출산자 신분증 등" },
    ],
    tips: ["첫만남이용권 사용기간은 출생일부터 2년(안내 기준)", "2027년 7월 이후 출생아는 ‘아이맞이지원금’ 개편 정부안 — 확정 내용 확인"],
    phone: [{ label: "보건복지상담센터", tel: "129" }],
    sources: [{ label: "정부24", url: "https://www.gov.kr/" }, { label: "복지로", url: "https://www.bokjiro.go.kr/" }],
  },
  {
    id: "sejong_birth_grant",
    title: "세종 출생축하금(120만원 여민전) 신청",
    region_code: SJ,
    level: "official",
    checked: "2026-11-11",
    summary: "출생아당 1회 120만원을 지역화폐(여민전)로 지급. 부 또는 모가 출생 3개월 전부터 세종 거주, 또는 출생일부터 3개월 이상 세종 거주.",
    deadline: "출생신고 후 6개월 이내. 신청한 달의 다음 달 25일 지급",
    who: "세종시에 출생신고 한 부 또는 모",
    online: [{ name: "정부24 → 검색 ‘세종시 출산축하금’ → 신청하기", url: "https://plus.gov.kr/" }],
    offline: [{ place: "주소지 읍·면·동 행정복지센터" }],
    steps: [
      "세종시에 출생신고(온라인 출생신고는 2~3일 뒤 반영되니 그 후 신청)",
      "정부24에서 ‘세종시 출산축하금’ 별도 신청 — 행복출산 통합신청에서 체크만 하면 처리되지 않음",
      "출생일 이후 전입했다면 출생일부터 3개월을 채운 뒤 신청",
    ],
    docs: [
      { name: "출산서비스 통합처리 신청서", when: "방문 신청" },
      { name: "출생증명서" },
      { name: "가족관계증명서", when: "출생신고 완료 후 신청하는 경우" },
      { name: "신분증" },
    ],
    phone: [{ label: "세종시 인구정책팀", tel: "044-300-3716" }],
    sources: [{ label: "세종시 출생축하금 지원안내", url: "https://www.sejong.go.kr/life/sub01_010110.do" }],
  },
  {
    id: "maternity_leave",
    title: "출산전후휴가 + 출산전후휴가급여",
    level: "secondary",
    checked: "2026-12-09",
    summary: "출산 전후 90일(다태아 120일), 출산 후 45일 이상. 급여는 고용보험에서 지급(기업 규모에 따라 지급 구간 다름).",
    deadline: "휴가: 회사와 미리 일정 협의. 급여: 휴가 시작 1개월 후부터, 휴가 종료 후 12개월 이내 신청",
    who: "고용보험 피보험 단위기간 180일 이상(휴가 종료일 기준)",
    online: [{ name: "고용24 → 개인 → 출산휴가·육아휴직 → 출산전후휴가급여", url: "https://www.work24.go.kr/" }],
    offline: [{ place: "관할 고용센터(방문·우편)" }],
    steps: ["회사에 휴가 기간 신청", "회사가 고용24에 ‘출산전후휴가 확인서’ 제출(먼저 돼야 함)", "본인이 고용24에서 급여 신청"],
    docs: [{ name: "출산전후휴가 확인서", note: "회사가 제출" }, { name: "통상임금 확인 자료", note: "회사가 확인서와 함께 제출" }, { name: "본인 명의 통장" }],
    phone: [{ label: "고용노동부 고객상담센터", tel: "1350" }],
    sources: [{ label: "고용24", url: "https://www.work24.go.kr/" }],
  },
  {
    id: "parental_leave",
    title: "육아휴직 + 육아휴직급여(6+6 포함)",
    level: "secondary",
    checked: "2026-12-09",
    summary: "급여 상한(안내 기준): 1~3개월 월 250만원, 4~6개월 월 200만원, 7개월~ 통상임금 80% 월 160만원. 부모가 함께 쓰면 6+6 특례.",
    deadline: "휴직: 개시 예정일 30일 전까지 회사에 신청(회사 규정 확인). 급여: 휴직 시작 1개월 후부터, 종료 후 12개월 이내",
    who: "고용보험 피보험 단위기간 180일 이상",
    online: [{ name: "고용24 → 개인 → 출산휴가·육아휴직 → 육아휴직 → 육아휴직급여 신청", url: "https://www.work24.go.kr/" }],
    offline: [{ place: "관할 고용센터(방문·우편)" }],
    steps: ["회사에 휴직 신청(서면)", "회사가 고용24에 ‘육아휴직 확인서’ 제출", "본인이 고용24에서 급여 신청(매월 또는 일괄)"],
    docs: [{ name: "육아휴직 확인서", note: "회사가 제출" }, { name: "본인 명의 통장" }, { name: "(6+6) 배우자 육아휴직 사실 확인 자료", note: "고용24 안내 확인" }],
    tips: ["휴직 중 주 15시간 이상 일하거나 월 150만원 이상 소득이 있으면 신고 대상(고용24 안내)"],
    phone: [{ label: "고용노동부 고객상담센터", tel: "1350" }],
    sources: [{ label: "고용24", url: "https://www.work24.go.kr/" }],
  },
  {
    id: "preg_short_hours",
    title: "임신기 근로시간 단축(하루 2시간, 임금 그대로)",
    level: "official",
    checked: "2026-12-09",
    summary: "임신 12주 이내 또는 32주 이후(2025.2.23 시행), 고위험 임신은 의사 진단 아래 전 기간. 출근 2시간 늦추기·퇴근 당기기 등 방식 자유, 임금 삭감 금지.",
    deadline: "단축 개시 예정일 3일 전까지 서면(전자문서 포함) 신청",
    who: "임신 중인 근로자",
    offline: [{ place: "회사(인사팀·관리자)에 서면 제출", note: "법정 양식 없음 — 회사 양식 또는 자유 양식" }],
    steps: ["병원에서 진단서 받기", "신청서에 임신기간, 단축 개시·종료 예정일, 근무 시작·종료 시각 적기", "개시 3일 전까지 진단서와 함께 회사에 제출"],
    docs: [
      { name: "근로시간 단축 신청서", note: "임신기간·개시/종료 예정일·근무 시작/종료 시각 기재" },
      { name: "의사 진단서", note: "같은 임신으로 재신청할 때는 다시 내지 않아도 됨" },
    ],
    tips: ["회사가 거부하거나 불이익을 주면 고용노동부 1350 상담"],
    phone: [{ label: "고용노동부 고객상담센터", tel: "1350" }],
    sources: [
      { label: "근로기준법 시행령(국가법령정보센터)", url: "https://www.law.go.kr/" },
      { label: "고용노동부 빠른인터넷상담 답변", url: "https://www.moel.go.kr/minwon/fastcounsel/fastcounselView.do?inetDcssMngId=202501020331475400366" },
    ],
  },
  {
    id: "childcare_short_hours",
    title: "육아기 근로시간 단축 + 단축급여",
    level: "secondary",
    checked: "2026-12-09",
    summary: "주 15~35시간으로 단축. 주당 최초 10시간 단축분은 통상임금 100%(상한), 나머지는 80%(상한)를 고용보험에서 지원.",
    deadline: "단축 개시 예정일 30일 전까지 회사에 신청(법령 확인 필요). 급여: 고용24 신청",
    online: [{ name: "고용24 → 개인 → 출산휴가·육아휴직 → 육아기 근로시간 단축급여", url: "https://www.work24.go.kr/" }],
    offline: [{ place: "회사에 서면 신청 후, 관할 고용센터" }],
    steps: ["회사와 단축 시간·기간 협의 후 서면 신청", "회사가 고용24에 확인서 제출", "본인이 고용24에서 단축급여 신청"],
    docs: [{ name: "육아기 근로시간 단축 신청서(회사 양식)" }, { name: "육아기 근로시간 단축 확인서", note: "회사가 제출" }, { name: "본인 명의 통장" }],
    phone: [{ label: "고용노동부 고객상담센터", tel: "1350" }],
    sources: [{ label: "고용24", url: "https://www.work24.go.kr/" }],
  },
  {
    id: "spouse_leave",
    title: "배우자 출산휴가(20일)",
    level: "secondary",
    checked: "2026-12-09",
    summary: "배우자 출산 시 20일 유급휴가, 출산일부터 120일 이내 사용, 분할 사용 가능. 우선지원대상기업은 고용보험에서 급여 지원.",
    deadline: "출산일부터 120일 이내 사용",
    online: [{ name: "고용24(우선지원대상기업 급여 신청)", url: "https://www.work24.go.kr/" }],
    offline: [{ place: "회사에 휴가 신청" }],
    steps: ["회사에 사용 일정 신청", "우선지원대상기업이면 회사 확인서 제출 후 고용24에서 급여 신청"],
    docs: [{ name: "휴가 신청서(회사 양식)" }, { name: "가족관계증명서 또는 출생증명서", note: "회사 요청 시" }],
    phone: [{ label: "고용노동부 고객상담센터", tel: "1350" }],
    sources: [{ label: "고용24", url: "https://www.work24.go.kr/" }],
  },
  {
    id: "sejong_high_risk",
    title: "세종 고위험 임산부 의료비 지원",
    region_code: SJ,
    level: "official",
    checked: "2026-11-11",
    summary: "고위험 임신질환(19종) 진단 후 입원치료 시, 비급여 등 제외 금액의 90%(의료급여 수급자 100%), 한도 300만원. 소득 기준 없음.",
    deadline: "분만일로부터 6개월 이내",
    who: "세종시 거주, 고위험 임신질환 진단·입원치료",
    online: [{ name: "e보건소 공공보건포털", url: "https://www.e-health.go.kr/" }],
    offline: [SJ_SOUTH],
    steps: ["입원 중·퇴원 시 진단서와 진료비 서류를 빠짐없이 발급", "분만 후 6개월 안에 e보건소·아이마중 앱 또는 방문 신청"],
    docs: [
      { name: "신청서 및 개인정보활용 동의서" },
      { name: "의사 진단서", note: "질병명·최초 진단일·질병코드·입원기간·임신주수 명시" },
      { name: "입퇴원 진료확인서" },
      { name: "진료비 영수증" },
      { name: "진료비 상세내역서" },
      { name: "산모 신분증, 통장 사본" },
      { name: "출생증명서(사산 시 사산증명서)" },
      { name: "가족관계증명서", when: "필요 시" },
      { name: "위임장, 위임자 신분증 사본, 수임자 신분증", when: "대리 신청" },
    ],
    phone: [{ label: "남부통합보건지소", tel: "044-301-2425" }],
    sources: [{ label: "세종시보건소 고위험 임산부 의료비 지원", url: "https://www.sejong.go.kr/health/sub03_04_09.do" }],
  },
  {
    id: "sejong_preconception",
    title: "세종 임신 사전건강관리(가임력 검사비)",
    region_code: SJ,
    level: "official",
    checked: "2026-11-11",
    summary: "세종 주소 20~49세 남녀 가임력 검사비: 여성 최대 13만원(AMH·부인과 초음파), 남성 최대 5만원(정액검사). 주기별 1회, 최대 3회.",
    deadline: "검사 전에 먼저 신청(소급 불가) → 신청일부터 3개월 이내 검사 → 검사일부터 1개월 이내 청구",
    online: [{ name: "e보건소", url: "https://www.e-health.go.kr/" }],
    offline: [SJ_SOUTH],
    steps: ["e보건소 또는 보건지소에서 사전 신청", "검사 의뢰서로 병원 검사(3개월 이내)", "1개월 이내 비용 청구"],
    docs: [
      { name: "신청서·개인정보 동의서", when: "방문 신청(온라인은 서류 없음)" },
      { name: "주민등록등본 또는 행정정보 공동이용 동의서", when: "방문 신청" },
      { name: "청구서, 외래 진료비 계산서·영수증, 세부산정내역, 본인 명의 통장 사본", when: "검사 후 청구" },
    ],
    tips: ["예산 소진 시 지원 중단"],
    phone: [{ label: "남부통합보건지소", tel: "044-301-2425" }],
    sources: [{ label: "세종시보건소 임신 사전건강관리 지원", url: "https://www.sejong.go.kr/health/sub03_04_18.do" }],
  },
  {
    id: "sejong_home_visit",
    title: "세종 생애 초기 건강관리(간호사 가정방문)",
    region_code: SJ,
    level: "official",
    checked: "2026-11-11",
    summary: "간호사·사회복지사가 집으로 방문(출산 후 8주 이내 1회, 필요 시 만 24개월까지 지속 방문). 소득 무관, 무료.",
    deadline: "임신 중 ~ 출산 후 8주 이내",
    online: [{ name: "e보건소", url: "https://www.e-health.go.kr/" }, { name: "세종시보건소 온라인 신청", url: "https://www.sejong.go.kr/prog/petition/501/list.do" }],
    offline: [SJ_SOUTH],
    steps: ["임신 중 또는 출산 후 8주 안에 신청", "방문 동의서 작성 후 일정 안내"],
    docs: [{ name: "별도 서류 안내 없음(방문 시 등록·동의서 작성)" }],
    phone: [{ label: "남부통합보건지소", tel: "044-301-2471" }],
    sources: [{ label: "세종시보건소 임산부 지원", url: "https://www.sejong.go.kr/health/sub03_04_10.do" }],
  },
  {
    id: "sejong_breast_pump",
    title: "세종 유축기 대여(1개월)",
    region_code: SJ,
    level: "official",
    checked: "2026-11-11",
    summary: "세종 임산부 대상 유축기(스펙트라S2+) 1개월 무료 대여, 소모품은 개인 구입.",
    deadline: "출산 후 필요 시(방문 신청)",
    offline: [SJ_SOUTH],
    steps: ["재고 문의 후 방문", "서류 확인 후 대여"],
    docs: [{ name: "세종 주소가 확인되는 신분증" }, { name: "출생증명서" }],
    phone: [{ label: "남부통합보건지소", tel: "044-301-2424" }],
    sources: [{ label: "세종시보건소 임산부 지원", url: "https://www.sejong.go.kr/health/sub03_04_10.do" }],
  },
  {
    id: "newborn_mortgage",
    title: "신생아 특례 대출(대환)로 주담대 금리 낮추기",
    level: "official",
    checked: "2026-12-09",
    summary: "원금을 줄여주는 제도가 아니라, 기존 주택담보대출을 낮은 특례금리 대출로 갈아타서 이자를 줄이는 제도입니다. 공식 금리 범위는 연 1.8~4.5%(소득·만기별)이고, 특례금리는 기본 5년 적용됩니다(추가 출산 1명당 5년 연장, 최장 20년). 내 금리가 특례금리보다 높을 때만 이득입니다.",
    deadline: "대출 접수일 기준 아이가 태어난 지 2년 이내(2023.1.1 이후 출생, 태아는 해당 없음)",
    online: [{ name: "주택도시기금 기금e든든(자격 자가진단·금리 확인·신청)", url: "https://enhuf.molit.go.kr/" }],
    offline: [{ place: "수탁은행 영업점(우리·KB국민·IBK기업·NH농협·신한·하나 등)" }],
    steps: [
      "출생신고 후 기금e든든에서 자격 자가진단·예상 금리 확인",
      "지금 금리와 비교 — 특례금리가 더 낮을 때만 진행",
      "요건 확인: 1주택 세대주, 집 평가액 9억 이하·전용 85㎡ 이하, 부부 순자산 5.11억 이하(2026년 기준, 집값-대출 포함), 소득 기준",
      "대환 소득기준 확인: 공식 안내에 부부합산 1.3억 이하로 적혀 있고, 맞벌이 2억 적용 여부는 페이지마다 달라 은행에 꼭 물어보기",
      "한도: 4억원과 기존 대출 잔액 중 작은 금액(LTV 70%·DTI 60%)",
      "온라인 신청 또는 수탁은행 상담 → 서류 제출·심사",
      "앱의 '주담대 금리 낮추기 계산기'로 갈아탈 때 이득부터 계산",
    ],
    docs: [
      { name: "신분증" },
      { name: "주민등록등본·가족관계증명서", note: "출생 자녀 확인" },
      { name: "소득 증빙(부부 모두)", note: "원천징수영수증 등" },
      { name: "기존 주택담보대출 잔액·상환 내역", note: "기존 은행에서 발급" },
      { name: "등기사항증명서 등 주택 관련 서류", note: "은행 안내에 따라 추가" },
    ],
    phone: [{ label: "주택도시보증공사", tel: "1566-9009" }],
    sources: [
      { label: "주택도시기금 신생아 특례 대환대출", url: "https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030802.jsp" },
      { label: "주택도시기금 신생아 특례 디딤돌", url: "https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030801.jsp" },
    ],
  },
  {
    id: "year_end_tax",
    title: "연말정산: 출산·입양 세액공제",
    level: "secondary",
    checked: "2026-12-09",
    summary: "출생 연도 귀속 연말정산에서 출산·입양 세액공제와 자녀 관련 공제를 반영합니다.",
    deadline: "출생 다음 해 1~2월 회사 연말정산",
    online: [{ name: "홈택스 연말정산 간소화", url: "https://www.hometax.go.kr/" }],
    steps: ["부양가족에 자녀 추가", "회사 연말정산 서류 제출"],
    docs: [{ name: "가족관계증명서", note: "회사·간소화 자료에서 확인되지 않을 때" }],
    phone: [{ label: "국세청", tel: "126" }],
    sources: [{ label: "국세청", url: "https://www.nts.go.kr/" }],
  },
];

const BY_ID = Object.fromEntries(GUIDES.map((g) => [g.id, g]));

// 체크리스트 항목 → 안내(지역 전용 안내 우선)
const TASK_MAP: [RegExp, string[]][] = [
  [/^preg_voucher$/, ["pregnancy_voucher"]],
  [/^preg_register$/, ["sejong_pregnancy_register", "pregnancy_register"]],
  [/^preg_home_care$/, ["sejong_postpartum_care", "postpartum_care"]],
  [/^(birth_register|birth_parent_pay|birth_child_allow|birth_first_meet)$/, ["birth_onestop"]],
  [/^preg_maternity_req$/, ["maternity_leave"]],
  [/^(leave_mother|leave_father)$/, ["parental_leave"]],
  [/^(preg_short_hours_1|preg_short_hours_2|wp_preg_short_hours)$/, ["preg_short_hours"]],
  [/^wp_childcare_short_hours$/, ["childcare_short_hours"]],
  [/^(birth_spouse_leave|wp_spouse_leave)$/, ["spouse_leave"]],
  [/^preg_highrisk$/, ["sejong_high_risk"]],
  [/^pre_checkup$/, ["sejong_preconception"]],
  [/^birth_mortgage$/, ["newborn_mortgage"]],
  [/^birth_tax$/, ["year_end_tax"]],
  [/^(sj_home_visit)$/, ["sejong_home_visit"]],
  [/^(sj_breast_pump)$/, ["sejong_breast_pump"]],
  [/^(perk_iron1|perk_iron2)$/, ["sejong_pregnancy_register"]],
];

const usable = (g: Guide, region: string, parents: Parents) => !g.region_code || isWithin(region, g.region_code, parents);

export function guideForTask(task: { key: string; title: string }, region: string, parents: Parents): Guide | null {
  if (task.key.startsWith("pol_apply_") && task.title.includes("세종 출생축하금")) return BY_ID.sejong_birth_grant;
  for (const [re, ids] of TASK_MAP) if (re.test(task.key)) for (const id of ids) if (BY_ID[id] && usable(BY_ID[id], region, parents)) return BY_ID[id];
  return null;
}

export function guidesFor(region: string, parents: Parents): Guide[] {
  // 지역 전용 안내가 있으면 같은 주제의 일반 안내는 숨김
  const regional = GUIDES.filter((g) => g.region_code && isWithin(region, g.region_code, parents)).map((g) => g.id);
  const hide = new Set<string>();
  if (regional.includes("sejong_pregnancy_register")) hide.add("pregnancy_register");
  if (regional.includes("sejong_postpartum_care")) hide.add("postpartum_care");
  return GUIDES.filter((g) => usable(g, region, parents) && !hide.has(g.id));
}

export const guideById = (id: string) => BY_ID[id] ?? null;

/** 세종 거주자 전용 추가 할 일(체크리스트) — 기본 체크리스트에는 없는 지역 서비스 */
export function regionalGuideTasks(region: string, parents: Parents, birth: string, addDays: (d: string, n: number) => string) {
  if (!isWithin(region, "3611000000", parents)) return [];
  return [
    { key: "sj_home_visit", date: addDays(birth, -60), title: "세종 생애 초기 건강관리(간호사 가정방문) 신청", phase: "pregnancy", category: "health", detail: "임신 중~출산 후 8주 이내, 무료", due: addDays(birth, 56), priority: 2, verify: false, policy_id: null, source: "guide", links: [] },
    { key: "sj_breast_pump", date: addDays(birth, 3), title: "세종 유축기 대여(필요 시)", phase: "postpartum", category: "prep", detail: "남부통합보건지소, 1개월 무료 대여", due: null, priority: 3, verify: false, policy_id: null, source: "guide", links: [] },
  ];
}
