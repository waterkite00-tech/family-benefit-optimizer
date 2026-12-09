// 직장 모성보호·일가정양립 제도 추천 엔진.
// 원칙: (1) 판정에 필요한 정보가 없으면 '판단불가'로 두고 무엇이 필요한지 표시한다(추정 금지).
//       (2) 임금 손실이 없는 제도는 금액이 아니라 '확보되는 시간'으로 표시한다.
//       (3) 금액 기준은 2025년 개정 기준 샘플값 — 고용24·고용노동부 고시로 확인 필요(verify=true).
import { addDays, addMonths, daysBetween, maxD, monthsBetween, pregnancyStart, pyRound, type D } from "./dates";
import { birthDate, today as todayOf } from "./profile";
import type { Profile } from "./types";

// [SAMPLE_UNVERIFIED] 육아기 근로시간 단축급여 · 제도 기준
export const SHORT = {
  first10Cap: 2_200_000, // 매주 최초 10시간 단축분: 통상임금 100%, 월 상한
  restRate: 0.8,
  restCap: 1_500_000, // 나머지 단축분: 통상임금 80%, 월 상한
  minAfterHours: 15, // 단축 후 주 15~35시간
  maxAfterHours: 35,
  baseMonths: 12, // 기본 1년 + 육아휴직 미사용 기간 × 2 가산, 최대 3년
  maxMonths: 36,
  childAgeLimitMonths: 12 * 12, // 만 12세 이하(초6 이하)
  tenureMonths: 6, // 근속 6개월 미만이면 사업주가 거부할 수 있음
};
const PREG_EARLY_WEEKS = 12; // 임신 12주 이내
const PREG_LATE_WEEKS = 32; // 임신 32주 이후(2025 개정)
const LEAVE_START_MONTH = 2; // leave.ts 와 동일(모 육아휴직 시작: 출생 후 2개월)

export interface Program {
  key: string;
  title: string;
  who: "모" | "부" | "부모";
  status: "recommended" | "eligible" | "ineligible" | "unknown" | "info";
  period: { from: D; to: D } | null;
  gov_benefit: number | null; // 정부(고용보험) 지급액
  wage_effect: number | null; // 임금 변화(감소는 음수)
  time_hours: number | null; // 확보되는 시간
  apply_by: D | null; // 신청 기한
  how: string;
  basis: string;
  reasons: string[];
  verify: boolean;
}
export interface Phase { months: number; mother_hours: number; father_hours: number }
export interface ShortAlloc {
  phases: Phase[]; // 1단계(부모 함께) → 2단계(한 사람이 이어서) 순서
  mother_hours: number; // 1단계 기준(요약 표시용)
  father_hours: number;
  mother_months: number; // 실제 단축 사용 개월
  father_months: number;
  gov_benefit: number;
  wage_loss: number;
  net: number; // gov_benefit - wage_loss (음수 = 가구 소득 감소)
  covered_months: number;
  shortfall: string | null;
}

const workdays = (from: D, to: D) => {
  // [from, to) 사이 평일 수(공휴일 미반영 — 근사)
  let n = 0;
  for (let d = from; d < to; d = addDays(d, 1)) {
    const wd = new Date(d + "T00:00:00Z").getUTCDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
};

export function shortMonthlyBenefit(wage: number, weeklyHours: number, h: number): number {
  if (h <= 0) return 0;
  const first = Math.min(wage, SHORT.first10Cap) * (Math.min(h, 10) / weeklyHours);
  const rest = Math.min(wage * SHORT.restRate, SHORT.restCap) * (Math.max(h - 10, 0) / weeklyHours);
  return pyRound(first + rest);
}

function hourOptions(weekly: number): number[] {
  const out = [0];
  const minRed = Math.max(weekly - SHORT.maxAfterHours, 1);
  const maxRed = weekly - SHORT.minAfterHours;
  for (let h = Math.ceil(minRed / 5) * 5; h <= maxRed; h += 5) out.push(h);
  if (!out.includes(minRed) && minRed <= maxRed) out.push(minRed);
  return out.sort((a, b) => a - b);
}

/** 복직 후 돌봄 필요 시간을 부·모에게 배분하는 최소비용 계획(2단계 전수 탐색).
 *  1단계 a개월: (모 hm1, 부 hf1) / 2단계 N-a개월: (모 hm2, 부 hf2). 각자 사용 개월은 법정 한도 이내.
 *  목표: 필요 시간을 채우는 개월 최대 → 가구 소득 감소 최소 → 단축 시간 합 최소. */
export function optimizeShortHours(p: Profile, leave: { mother_months: number; father_months: number } | null): { status: string; reasons: string[]; best: ShortAlloc | null; alternatives: ShortAlloc[]; window: { from: D; to: D } | null } {
  const w = p.work;
  const birth = birthDate(p);
  const reasons: string[] = [];
  if (!w.care_need_hours_per_week) return { status: "info", reasons: ["설정 → 직장·근무 정보에서 '복직 후 줄이고 싶은 주당 시간'을 입력하면 최적 배분을 계산합니다."], best: null, alternatives: [], window: null };
  const mLeave = leave?.mother_months ?? 0;
  const from = addMonths(birth, LEAVE_START_MONTH + mLeave);
  const to = addMonths(birth, Math.min(w.care_need_until_months, SHORT.childAgeLimitMonths));
  if (to <= from) return { status: "info", reasons: ["돌봄 필요 기간이 모 육아휴직 종료 전에 끝납니다."], best: null, alternatives: [], window: { from, to } };
  const N = monthsBetween(from, to);
  const motherOk = p.employment !== "none" && p.mother_insured && w.mother_can_reduce;
  const fatherOk = p.employment === "dual" && p.father_insured && w.father_can_reduce;
  if (motherOk && p.mother_monthly_wage == null) reasons.push("모 통상임금 미입력");
  if (fatherOk && p.father_monthly_wage == null) reasons.push("부 통상임금 미입력");
  if (reasons.length) return { status: "unknown", reasons, best: null, alternatives: [], window: { from, to } };
  const maxM = (leaveMonths: number) => Math.min(SHORT.maxMonths, SHORT.baseMonths + 2 * Math.max(0, 12 - leaveMonths));
  const mMax = Math.min(N, maxM(mLeave));
  const fMax = Math.min(N, maxM(leave?.father_months ?? 0));
  const need = w.care_need_hours_per_week;
  const mw = p.mother_monthly_wage || 0;
  const fw = p.father_monthly_wage || 0;
  const monthNet = (hm: number, hf: number) => {
    const gov = shortMonthlyBenefit(mw, w.mother_weekly_hours, hm) + shortMonthlyBenefit(fw, w.father_weekly_hours, hf);
    const loss = pyRound((mw * hm) / w.mother_weekly_hours) + pyRound((fw * hf) / w.father_weekly_hours);
    return { gov, loss };
  };
  const pairs: [number, number][] = [];
  for (const hm of motherOk ? hourOptions(w.mother_weekly_hours) : [0])
    for (const hf of fatherOk ? hourOptions(w.father_weekly_hours) : [0]) {
      if (hm + hf < need) continue;
      if (hm && hf && Math.max(hm, hf) >= need) continue; // 한 명만으로 충분하면 둘 다 쓰는 조합 제외
      pairs.push([hm, hf]);
    }
  if (!pairs.length) return { status: "ineligible", reasons: ["부·모의 단축 가능 범위(주 15~35시간 근무)로 필요 시간을 채울 수 없습니다."], best: null, alternatives: [], window: { from, to } };
  const phase2 = [...pairs, [0, 0] as [number, number]]; // [0,0] = 필요 시간 미충족(남는 기간)
  const plans: ShortAlloc[] = [];
  const seen = new Set<string>();
  for (const [hm1, hf1] of pairs)
    for (const [hm2, hf2] of phase2)
      for (let a = 1; a <= N; a++) {
        const b = N - a;
        if (b === 0 && (hm2 || hf2)) continue;
        const mm = (hm1 ? a : 0) + (hm2 ? b : 0);
        const fm = (hf1 ? a : 0) + (hf2 ? b : 0);
        if (mm > mMax || fm > fMax) continue;
        const phases: Phase[] = [{ months: a, mother_hours: hm1, father_hours: hf1 }];
        if (b > 0) phases.push({ months: b, mother_hours: hm2, father_hours: hf2 });
        const sig = JSON.stringify(phases);
        if (seen.has(sig)) continue;
        seen.add(sig);
        const x1 = monthNet(hm1, hf1);
        const x2 = monthNet(hm2, hf2);
        const gov = x1.gov * a + x2.gov * b;
        const loss = x1.loss * a + x2.loss * b;
        const covered = a + (hm2 + hf2 >= need ? b : 0);
        plans.push({
          phases, mother_hours: hm1, father_hours: hf1, mother_months: mm, father_months: fm, gov_benefit: gov, wage_loss: loss, net: gov - loss, covered_months: covered,
          shortfall: covered < N ? `필요 기간 ${N}개월 중 ${N - covered}개월은 법정 사용 한도(1인 최대 ${SHORT.maxMonths}개월, 육아휴직 사용분 차감) 때문에 충족 불가` : null,
        });
      }
  const hoursUsed = (x: ShortAlloc) => x.phases.reduce((s, ph) => s + (ph.mother_hours + ph.father_hours) * ph.months, 0);
  // 동률이면 복직 직후(1단계)에 모가 함께 단축하는 계획을 우선(복직 적응기)
  plans.sort((x, y) => y.covered_months - x.covered_months || y.net - x.net || hoursUsed(x) - hoursUsed(y) || y.phases[0].mother_hours - x.phases[0].mother_hours);
  // 대안: 서로 다른 1단계 배분별 최선안
  const alts: ShortAlloc[] = [];
  const firstSeen = new Set<string>();
  for (const pl of plans) {
    // 단계 순서만 다른 같은 계획은 하나로(비용 동일)
    const k = pl.phases.map((ph) => `${ph.mother_hours}/${ph.father_hours}x${ph.months}`).sort().join("|");
    if (firstSeen.has(k)) continue;
    firstSeen.add(k);
    alts.push(pl);
    if (alts.length >= 6) break;
  }
  return { status: "recommended", reasons: [], best: plans[0], alternatives: alts, window: { from, to } };
}

export function workplacePrograms(p: Profile, opt: any | null) {
  const w = p.work;
  const today = todayOf(p);
  const birth = birthDate(p);
  const ps = pregnancyStart(birth);
  const wk = (n: number) => addDays(ps, n * 7);
  const motherEmployed = p.employment === "dual" || (p.employment === "single" && p.mother_insured);
  const fatherEmployed = p.employment !== "none" && (p.employment === "dual" || !p.mother_insured);
  const leave = opt?.leave?.best ?? null;
  const out: Program[] = [];
  const add = (x: Partial<Program> & Pick<Program, "key" | "title" | "who" | "status" | "how" | "basis">) =>
    out.push({ period: null, gov_benefit: null, wage_effect: null, time_hours: null, apply_by: null, reasons: [], verify: false, ...x });
  const tenure = (start: D | null, at: D) => (start ? monthsBetween(start, at) : null);

  if (!motherEmployed && p.employment !== "none") {
    add({ key: "info_mother_not_employed", title: "모 재직 정보 없음", who: "모", status: "info", how: "", basis: "", reasons: ["외벌이(부 근로) 설정 — 모 대상 직장 제도는 표시하지 않습니다."] });
  }

  if (motherEmployed && p.pregnancy_stage === "planning")
    add({ key: "fertility_leave", title: "난임치료휴가", who: "모", status: "eligible", how: "사용 3일 전 사업주에게 신청(의료기관 진단서)", basis: "남녀고용평등법 제18조의3", time_hours: 6 * 8, reasons: ["연 6일(그중 일부 유급) — 일수·유급일수는 개정 기준 확인"], verify: true });

  if (motherEmployed && p.pregnancy_stage === "ended")
    add({ key: "loss_leave", title: "유산·사산휴가", who: "모", status: "recommended", how: "사업주에게 청구(진단서). 임신 주수별 휴가일수 적용", basis: "근로기준법 제74조 제3항", reasons: ["임신 기간에 따라 5일~90일 — 고용24에서 급여 확인"], verify: true });

  if (motherEmployed && p.pregnancy_stage === "pregnant") {
    // 1) 임신기 근로시간 단축 — 임금 삭감 없음
    const windows: { from: D; to: D }[] = p.high_risk_pregnancy ? [{ from: ps, to: birth }] : [{ from: ps, to: wk(PREG_EARLY_WEEKS + 1) }, { from: wk(PREG_LATE_WEEKS), to: birth }];
    const remaining = windows.map((x) => ({ from: maxD(x.from, today), to: x.to })).filter((x) => x.from < x.to);
    const hoursPerDay = 2;
    const hours = remaining.reduce((s, x) => s + workdays(x.from, x.to) * hoursPerDay, 0);
    const next = remaining[0];
    add({
      key: "preg_short_hours", title: "임신기 근로시간 단축(1일 2시간, 임금 유지)", who: "모",
      status: remaining.length ? "recommended" : "ineligible",
      period: next ?? null, time_hours: remaining.length ? hours : 0, wage_effect: 0, apply_by: next ? maxD(today, addDays(next.from, -3)) : null, // 이미 사용 가능 기간이면 '지금' 신청
      how: "사용 개시 예정일 3일 전까지 의사 진단서를 첨부해 서면 신청. 임금 삭감 금지",
      basis: "근로기준법 제74조 제7항",
      reasons: [
        p.high_risk_pregnancy ? "고위험 임신 — 임신 전 기간 사용 가능(의사 진단 필요, 개정 기준 확인)" : `대상 기간: 임신 ${PREG_EARLY_WEEKS}주 이내 · ${PREG_LATE_WEEKS}주 이후`,
        ...remaining.map((x) => `남은 사용 가능 기간 ${x.from} ~ ${addDays(x.to, -1)} (평일 약 ${workdays(x.from, x.to)}일)`),
        ...(remaining.length ? [] : ["현재 날짜 기준 사용 가능 기간이 지났습니다."]),
        "1일 근로시간이 8시간 미만이면 단축 후 6시간까지만 단축",
      ],
      verify: true,
    });
    // 2) 출퇴근 시간 조정
    add({ key: "preg_flex", title: "임신기 업무 시작·종료 시간 변경", who: "모", status: "eligible", period: { from: maxD(ps, today), to: birth }, wage_effect: 0,
      how: "변경 예정일 3일 전까지 서면 신청(1일 소정근로시간 유지)", basis: "근로기준법 제74조 제9항", reasons: ["출퇴근 혼잡 시간을 피하는 데 유리 — 단축과 함께 사용 가능 여부는 회사와 협의"], verify: true });
    // 3) 태아검진 시간(유급)
    const visits: D[] = [];
    for (let d = wk(4); d < birth; ) {
      if (d >= today) visits.push(d);
      const weekNo = Math.floor(daysBetween(ps, d) / 7);
      d = addDays(d, weekNo < 28 ? 28 : weekNo < 36 ? 14 : 7);
    }
    add({ key: "prenatal_time", title: "태아검진 시간 허용(유급)", who: "모", status: visits.length ? "recommended" : "info", wage_effect: 0, time_hours: visits.length * 3,
      period: visits.length ? { from: visits[0], to: visits[visits.length - 1] } : null,
      how: "검진 일정 사전 통보. 검진 시간은 임금 삭감 불가", basis: "근로기준법 제74조의2",
      reasons: [`남은 정기검진 약 ${visits.length}회(28주까지 4주마다, 36주까지 2주마다, 이후 매주 기준) — 1회 3시간으로 가정한 시간`] });
    // 4) 시간외·야간·휴일 근로 제한, 쉬운 업무 전환
    add({ key: "preg_overtime", title: "시간외근로 금지 · 야간/휴일근로 제한", who: "모", status: w.mother_night_or_shift ? "recommended" : "info",
      how: "임신 중 시간외근로는 금지. 야간·휴일근로는 본인 명시 청구 + 고용노동부 인가 시에만 가능", basis: "근로기준법 제74조 제5항, 제70조",
      reasons: w.mother_night_or_shift ? ["현재 야간·교대·장시간 근무로 설정됨 — 근무 조정 요청 권장"] : [] });
    add({ key: "preg_easy_work", title: "쉬운 종류의 근로로 전환 요구", who: "모", status: w.mother_night_or_shift || p.high_risk_pregnancy || p.mother_conditions.length ? "recommended" : "info",
      how: "사업주에게 요구(서면 권장). 사업주는 전환해야 함", basis: "근로기준법 제74조 제5항", reasons: p.mother_conditions.length ? [`현재 상태: ${p.mother_conditions.join(", ")}`] : [] });
    // 5) 출산전후휴가 분할 사용
    if (p.high_risk_pregnancy || p.mother_conditions.length)
      add({ key: "maternity_split", title: "출산전후휴가 분할 사용(출산 전)", who: "모", status: "eligible",
        how: "유산·사산 경험, 만 40세 이상, 유산·조산 위험 진단 시 출산 전 어느 때나 나누어 사용(출산 후 45일 이상 확보)", basis: "근로기준법 제74조 제2항",
        reasons: ["해당 사유 확인을 위해 의사 진단서 필요"], verify: true });
  }

  // 6) 배우자 출산휴가
  if (fatherEmployed && p.married && p.pregnancy_stage !== "ended")
    add({ key: "spouse_leave", title: "배우자 출산휴가(20일, 유급)", who: "부", status: today <= addDays(birth, 120) ? "recommended" : "ineligible",
      period: { from: birth, to: addDays(birth, 120) }, wage_effect: 0, time_hours: 20 * 8, apply_by: addDays(birth, 120),
      how: "출산일부터 120일 이내 사용, 3회까지 분할 가능. 우선지원대상기업은 고용보험에서 급여 지원", basis: "남녀고용평등법 제18조의2",
      reasons: ["일수·분할 횟수·지원 범위는 개정 기준 확인"], verify: true });

  // 7) 육아휴직 자격(근속·계약) 점검 — 기간 최적화는 '혜택 최적화'의 휴직 계획과 연동
  if (motherEmployed && p.pregnancy_stage !== "ended") {
    const startM = addMonths(birth, LEAVE_START_MONTH);
    const t = tenure(w.mother_employment_start, startM);
    const reasons: string[] = [];
    let status: Program["status"] = "eligible";
    if (t == null) { status = "unknown"; reasons.push("모 입사일 미입력 — 근속 6개월·고용보험 피보험기간 180일 요건 판정 불가"); }
    else if (t < SHORT.tenureMonths) { status = "ineligible"; reasons.push(`휴직 개시 예정일 기준 근속 ${t}개월 < 6개월 — 사업주가 거부할 수 있고 급여 요건(피보험기간 180일) 미충족 가능`); }
    else reasons.push(`휴직 개시 예정일 기준 근속 ${t}개월`);
    if (w.mother_contract_end && leave && w.mother_contract_end < addMonths(startM, leave.mother_months))
      reasons.push(`기간제 계약 만료(${w.mother_contract_end})가 휴직 종료 전 — 계약 만료 시 휴직도 종료되므로 갱신 여부 확인 필요`);
    add({ key: "parental_leave_check", title: `육아휴직 ${leave ? `(최적 계획: 모 ${leave.mother_months}개월 · 부 ${leave.father_months}개월${leave.six_plus_six ? " · 6+6" : ""})` : ""}`, who: "부모",
      status: leave && status === "eligible" ? "recommended" : status, period: leave ? { from: startM, to: addMonths(startM, leave.mother_months) } : null,
      gov_benefit: leave?.gov_benefit ?? null, wage_effect: leave ? -leave.wage_foregone : null, apply_by: addDays(startM, -30),
      how: "개시 예정일 30일 전까지 사업주에게 신청, 급여는 휴직 개시 1개월 후부터 고용24 신청", basis: "남녀고용평등법 제19조, 고용보험법 제70조", reasons, verify: true });
  }

  // 8) 육아기 근로시간 단축 — 부·모 최적 배분
  const sh = optimizeShortHours(p, leave);
  const shReasons = [...sh.reasons];
  const b = sh.best;
  if (b) {
    let cur = sh.window!.from;
    for (const ph of b.phases) {
      const nx = addMonths(cur, ph.months);
      shReasons.push(`${cur} ~ ${addDays(nx, -1)} (${ph.months}개월): ${ph.mother_hours + ph.father_hours === 0 ? "단축 없음(한도 소진)" : `모 주 ${ph.mother_hours}시간 · 부 주 ${ph.father_hours}시간 단축`}`);
      cur = nx;
    }
    if (b.shortfall) shReasons.push(b.shortfall);
    const single = sh.alternatives.find((a) => a.phases.every((ph) => ph.father_hours === 0) && a.covered_months <= b.covered_months);
    if (single && single !== b && b.net > single.net) shReasons.push(`모 혼자 줄이는 계획보다 가구 소득이 ${(b.net - single.net).toLocaleString("ko-KR")}원 덜 감소합니다(최초 10시간 100% 지급 구간을 두 사람이 각각 활용).`);
    const tw = p.work;
    for (const [who, start] of [["모", tw.mother_employment_start], ["부", tw.father_employment_start]] as const) {
      const hours = who === "모" ? b.mother_hours : b.father_hours;
      if (!hours) continue;
      const t = tenure(start, sh.window!.from);
      if (t == null) shReasons.push(`${who} 입사일 미입력 — 근속 6개월 요건 판정 불가`);
      else if (t < SHORT.tenureMonths) shReasons.push(`${who} 근속 ${t}개월 < 6개월 — 사업주가 거부할 수 있음`);
    }
  }
  add({ key: "childcare_short_hours", title: "육아기 근로시간 단축(부·모 배분 최적화)", who: "부모",
    status: sh.status as Program["status"], period: sh.window, gov_benefit: b?.gov_benefit ?? null, wage_effect: b ? -b.wage_loss : null,
    time_hours: b ? Math.round((b.phases.reduce((t, ph) => t + (ph.mother_hours + ph.father_hours) * ph.months, 0) * 52) / 12) : null,
    apply_by: sh.window ? addDays(sh.window.from, -30) : null,
    how: "개시 예정일 30일 전까지 사업주에게 신청(주 15~35시간 근무). 급여는 고용24에서 신청",
    basis: "남녀고용평등법 제19조의2, 고용보험법 제73조의2", reasons: shReasons, verify: true });

  // 9) 수유시간
  if (motherEmployed && leave && p.pregnancy_stage !== "ended") {
    const back = addMonths(birth, LEAVE_START_MONTH + leave.mother_months);
    const end = addMonths(birth, 12);
    if (back < end) {
      const from = maxD(back, today);
      add({ key: "nursing_time", title: "수유시간(1일 2회 각 30분, 유급)", who: "모", status: "recommended", period: { from, to: end }, wage_effect: 0,
        time_hours: workdays(from, end), how: "생후 1년 미만 자녀가 있는 여성 근로자가 청구", basis: "근로기준법 제75조" });
    }
  }
  // 10) 가족돌봄휴가
  if (p.employment !== "none")
    add({ key: "family_care_leave", title: "가족돌봄휴가(연 10일)", who: "부모", status: "info", how: "자녀 질병·등원 문제 등으로 일 단위 사용. 무급이 원칙(회사 규정 확인)", basis: "남녀고용평등법 제22조의2", verify: true });
  // 11) 회사 자체 제도
  const companyTotal = w.company_programs.reduce((s, c) => s + (c.amount || 0), 0);
  for (const [i, c] of w.company_programs.entries())
    add({ key: `company_${i}`, title: `[회사] ${c.name}`, who: "부모", status: "eligible", gov_benefit: null, wage_effect: c.amount ?? null, how: c.note || "사내 규정 확인", basis: "사내 규정" });

  const order = { recommended: 0, eligible: 1, unknown: 2, info: 3, ineligible: 4 } as const;
  out.sort((a, b2) => order[a.status] - order[b2.status]);
  return {
    programs: out,
    short_hours: sh,
    summary: {
      recommended: out.filter((x) => x.status === "recommended").length,
      unknown: out.filter((x) => x.status === "unknown").length,
      time_hours: out.filter((x) => x.status === "recommended" || x.status === "eligible").reduce((s, x) => s + (x.time_hours || 0), 0),
      company_total: companyTotal,
      next_action: out.filter((x) => x.apply_by && x.apply_by >= today && (x.status === "recommended" || x.status === "eligible")).sort((a, b2) => (a.apply_by! < b2.apply_by! ? -1 : 1))[0] ?? null,
    },
  };
}
export type WorkplaceResult = ReturnType<typeof workplacePrograms>;

/** 체크리스트용 신청 일정 */
export function workplaceTasks(p: Profile, opt: any | null) {
  const r = workplacePrograms(p, opt);
  return r.programs
    .filter((x) => (x.status === "recommended" || x.status === "eligible") && x.apply_by && x.key !== "parental_leave_check")
    .map((x) => ({
      key: `wp_${x.key}`, date: x.key === "spouse_leave" ? x.period!.from : x.apply_by!, title: `신청: ${x.title}`, phase: "pregnancy", category: "work",
      detail: x.how, due: x.key === "spouse_leave" ? x.apply_by : x.period?.from ?? null, priority: 1, verify: x.verify, policy_id: null, source: "workplace", links: ["https://www.work24.go.kr/"],
    }));
}
