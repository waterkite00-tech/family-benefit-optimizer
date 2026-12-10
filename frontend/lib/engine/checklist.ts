// Python app/engine/checklist.py 이식 — 일자별 체크리스트
import { addDays, addMonths, mk, pregnancyStart, type D } from "./dates";
import { birthDate, today as todayOf } from "./profile";
import type { Profile } from "./types";

export interface Task {
  key: string;
  date: D;
  title: string;
  phase: string;
  category: string;
  detail: string;
  due: D | null;
  priority: number;
  verify: boolean;
  policy_id: number | null;
  source: string;
  links: string[];
}
type Opt = Partial<Omit<Task, "key" | "date" | "title" | "phase" | "category">>;

const VACCINES: [number, string][] = [
  [0, "B형간염 1차(출생 직후)"],
  [0, "BCG(결핵) — 생후 4주 이내"],
  [1, "B형간염 2차"],
  [2, "DTaP·폴리오·Hib·폐렴구균·로타 1차"],
  [4, "DTaP·폴리오·Hib·폐렴구균·로타 2차"],
  [6, "DTaP·폴리오·Hib·폐렴구균 3차, B형간염 3차, 인플루엔자(매년)"],
  [12, "MMR·수두·A형간염 1차, Hib·폐렴구균 4차, 일본뇌염"],
  [15, "DTaP 4차"],
];
const CHECKUPS: [number, number, string][] = [
  [0, 1, "1차(생후 14~35일)"], [4, 6, "2차"], [9, 12, "3차"], [18, 24, "4차"],
  [30, 36, "5차"], [42, 48, "6차"], [54, 60, "7차"], [66, 71, "8차"],
];

export function buildChecklist(p: Profile, opt: any | null, todayIn?: D): Task[] {
  const today = todayIn || todayOf(p);
  const birth = birthDate(p);
  const pstart = pregnancyStart(birth);
  const born = p.actual_birth_date != null;
  const T: Task[] = [];
  const wk = (n: number) => addDays(pstart, n * 7);
  const add = (key: string, date: D, title: string, phase: string, category: string, detail = "", o: Opt = {}) =>
    T.push({ key, date, title, phase, category, detail, due: o.due ?? null, priority: o.priority ?? 2, verify: o.verify ?? false, policy_id: o.policy_id ?? null, source: o.source ?? "rule", links: o.links ?? [] });

  if (p.pregnancy_stage === "planning") {
    const base = p.planned_conception_date || today;
    add("pre_folic", addDays(base, -90), "엽산 복용 시작(임신 3개월 전부터)", "preconception", "health", "보건소 임신 준비 지원 확인", { priority: 1 });
    add("pre_checkup", addDays(base, -90), "임신 사전건강관리(가임력 검사) 지원 신청", "preconception", "benefit", "보건소·e보건소. 부부 각각 신청", { verify: true });
    add("pre_vaccine", addDays(base, -120), "풍진·B형간염·수두 항체 확인 및 접종", "preconception", "health", "생백신 접종 후 1개월 피임 권고");
    add("pre_work", addDays(base, -60), "회사 모성보호·난임치료휴가 제도 확인", "preconception", "work");
    add("pre_residence", today, "출산 지원 거주요건 확인(임신 전 전입 시 유리)", "preconception", "residence", "최적화 결과의 '전입 마감일' 확인", { priority: 1 });
  }
  if (p.pregnancy_stage === "ended") {
    add("loss_leave", today, "유산·사산휴가 신청(사업주)", "pregnancy", "work", "임신 주수에 따라 휴가 기간 상이 — 고용24 확인", { priority: 1, verify: true });
    add("loss_voucher", today, "국민행복카드 잔액 사용 기한 확인", "pregnancy", "benefit", "", { verify: true });
    add("loss_care", today, "산모 건강 회복 진료·심리 상담 지원 확인(보건소·정신건강복지센터)", "pregnancy", "health");
    return T;
  }

  add("preg_confirm", wk(5), "임신 확인 진료 및 임신확인서 발급", "pregnancy", "health", "", { priority: 1 });
  add("preg_voucher", wk(6), "국민행복카드(임신·출산 진료비) 신청", "pregnancy", "benefit", "카드사·건강보험공단. 다태아는 지원액 추가", { due: wk(12), priority: 1, verify: true });
  add("preg_register", wk(6), "보건소 임산부 등록(엽산·철분제·모자보건수첩)", "pregnancy", "admin", "", { due: wk(12) });
  add("preg_childcare_wait", wk(8), "어린이집 입소대기 신청(임신 중 가능)", "pregnancy", "prep", "아이사랑(childcare.go.kr)", { links: ["https://www.childcare.go.kr/"] });
  add("preg_short_hours_1", wk(6), "임신기 근로시간 단축 신청(임신 초기)", "pregnancy", "work", "적용 주수 범위는 개정 이력 확인", { due: wk(12), verify: true });
  add("preg_nt", wk(11), "1차 기형아 검사(NT 등)", "pregnancy", "health", "", { due: wk(14) });
  add("preg_postnatal_center", wk(12), "산후조리원 상담·예약", "pregnancy", "prep", "", { due: wk(20) });
  add("preg_quad", wk(15), "2차 기형아 검사", "pregnancy", "health", "", { due: wk(20) });
  add("preg_anomaly", wk(20), "정밀 초음파", "pregnancy", "health", "", { due: wk(24) });
  add("preg_gdm", wk(24), "임신성 당뇨 검사", "pregnancy", "health", "", { due: wk(28) });
  add("preg_tdap", wk(27), "Tdap(백일해) 접종 — 산모·가족", "pregnancy", "health", "", { due: wk(36) });
  add("preg_short_hours_2", wk(32), "임신기 근로시간 단축 신청(임신 후기)", "pregnancy", "work", "", { verify: true });
  add("preg_gbs", wk(35), "GBS 검사", "pregnancy", "health", "", { due: wk(37) });
  add("preg_maternity_req", addDays(birth, -75), "출산전후휴가 사용 신청(회사)", "pregnancy", "work", "출산 전후 90일(다태아 120일), 출산 후 45일 이상 확보", { due: addDays(birth, -46), priority: 1 });
  add("preg_home_care", addDays(birth, -40), "산모·신생아 건강관리 서비스 신청", "pregnancy", "benefit", "출산 예정 40일 전부터 신청 가능 — 신청 기한은 보건소 확인", { due: addDays(birth, 60), priority: 1, verify: true });
  add("preg_bag", addDays(birth, -30), "출산 가방·신생아 용품 준비", "pregnancy", "prep");
  if (p.multiples > 1) add("preg_multiples", wk(8), "다태아 추가 지원 확인(진료비·출산휴가 120일·지자체)", "pregnancy", "benefit", "", { priority: 1, verify: true });
  if (p.high_risk_pregnancy || p.mother_conditions.length) {
    const cond = p.mother_conditions.join(", ") || "고위험 임신";
    add("preg_highrisk", today, `고위험 임산부 의료비 지원 확인(${cond})`, "pregnancy", "benefit", "분만 후 일정 기간 내 신청 — 보건소 확인", { priority: 1, verify: true });
    add("preg_highrisk_work", today, "의사 소견서 기반 근로시간 단축·휴가 상담", "pregnancy", "work");
  }

  add("birth_register", birth, "출생신고 + 행복출산 원스톱 서비스 신청", "birth", "admin", "첫만남이용권·부모급여·아동수당·지자체 출산지원금 일괄 신청(정부24·주민센터)", { due: addDays(birth, 30), priority: 1 });
  add("birth_parent_pay", birth, "부모급여 신청(출생일 포함 60일 이내 신청 시 소급)", "birth", "benefit", "", { due: addDays(birth, 59), priority: 1, verify: true });
  add("birth_child_allow", birth, "아동수당 신청(60일 이내 신청 시 소급)", "birth", "benefit", "", { due: addDays(birth, 59), priority: 1, verify: true });
  add("birth_first_meet", birth, "첫만남이용권 신청·사용(사용기한 확인)", "birth", "benefit", "", { due: addMonths(birth, 12), verify: true });
  add("birth_insurance", birth, "건강보험 피부양자 등록", "birth", "admin", "", { due: addDays(birth, 30) });
  add("birth_screening", birth, "신생아 선천성 대사이상·난청 선별검사", "birth", "health", "", { due: addDays(birth, 28) });
  add("birth_spouse_leave", birth, "배우자 출산휴가 사용(분할 사용 가능)", "birth", "work", "사용 기한·일수는 개정 기준 확인", { due: addDays(birth, 120), verify: true });
  const by = +birth.slice(0, 4) + 1;
  add("birth_tax", mk(by, 1, 15), "연말정산: 출산·입양 세액공제, 의료비 공제 반영", "finance", "benefit", "", { due: mk(by, 2, 28), verify: true });
  if (p.has_mortgage)
    add("birth_mortgage", addDays(birth, 14), "신생아 특례 대환으로 주담대 금리 낮추기 상담", "finance", "benefit", "원금이 아니라 이자를 줄이는 제도 — 지금 금리와 특례금리(연 1.8~4.5%) 비교 후 진행", { due: addMonths(birth, 24), verify: true, links: ["https://nhuf.molit.go.kr/"] });

  for (const [m, name] of VACCINES) add(`vac_${m}_${name.slice(0, 6)}`, addMonths(birth, m), `예방접종: ${name}`, "infant", "health");
  for (const [a, b, name] of CHECKUPS) add(`checkup_${a}`, a === 0 ? addDays(addMonths(birth, a), 14) : addMonths(birth, a), `영유아 건강검진 ${name}`, "infant", "health", "", { due: addMonths(birth, b) });

  if (opt) {
    const top = (opt.top || [null])[0];
    if (top && top.move_date) {
      const md = top.move_date as D;
      add("res_move", addDays(md, -30), `전입 준비: ${top.region_name}`, "pregnancy", "residence", "실거주 주택·이사·통근 확정. 위장전입 금지", { due: md, priority: 1, source: "optimization" });
      add("res_register", md, `전입신고(${top.region_name}) — 14일 이내`, "pregnancy", "residence", "", { due: addDays(md, 14), priority: 1, source: "optimization" });
    }
    if (top && top.return_date) add("res_return", top.return_date, "복귀 전입 가능 시점(환수·지급중단 기간 경과 확인 후)", "infant", "residence", "", { priority: 1, source: "optimization" });
    const eligibleIds = new Set(((top && top.policies) || []).filter((x: any) => x.status === "eligible").map((x: any) => x.policy_id));
    for (const f of opt.feasibility || [])
      if (top && f.candidate_region === top.region_code && f.hold_until && eligibleIds.has(f.policy_id))
        add(`res_hold_${f.policy_id}`, born ? birth : today, `전출 금지 유지: ${f.title}`, "infant", "residence", `${f.hold_until} 전 전출 시 지급중단·환수 위험`, { due: f.hold_until, priority: 1, source: "optimization", policy_id: f.policy_id });
    if (top) {
      const seen = new Set<number>();
      for (const pol of top.policies || []) {
        if (pol.status !== "eligible" || !pol.region_code || seen.has(pol.policy_id)) continue;
        seen.add(pol.policy_id);
        const qd = (pol.qualify_date as D) || birth;
        add(`pol_apply_${pol.policy_id}`, qd, `신청: ${pol.title}`, "birth", "benefit", (pol.notes || []).join("; "), { due: addDays(qd, 60), priority: 1, source: "optimization", policy_id: pol.policy_id, verify: pol.data_status !== "VERIFIED" });
      }
      for (const pol of top.policies || [])
        if (pol.status === "unknown" && pol.region_code)
          add(`pol_check_${pol.policy_id}`, today, `요건 확인 필요: ${pol.title}`, "pregnancy", "admin", pol.reasons.join("; "), { priority: 2, source: "optimization", policy_id: pol.policy_id, verify: true });
    }
    const lv = opt.leave?.best;
    if (lv) {
      if (lv.mother_months) {
        const s = addMonths(birth, 2);
        add("leave_mother", addDays(s, -30), `육아휴직 신청(모, ${lv.mother_months}개월)`, "postpartum", "work", "개시 30일 전 신청", { due: s, priority: 1, source: "optimization" });
      }
      if (lv.father_months) {
        const s = addMonths(birth, lv.father_start_month);
        add("leave_father", addDays(s, -30), `육아휴직 신청(부, ${lv.father_months}개월${lv.six_plus_six ? " · 6+6" : ""})`, "postpartum", "work", "개시 30일 전 신청", { due: s, priority: 1, source: "optimization" });
      }
    }
  }
  return T.map((t, i) => [t, i] as const)
    .sort(([a, ia], [b, ib]) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.priority - b.priority || ia - ib))
    .map(([t]) => t);
}
