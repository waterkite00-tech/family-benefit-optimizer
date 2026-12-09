// 직장 제도 엔진 점검(npx tsx tests/workplace.test.ts)
import assert from "assert";
import { defaultProfile } from "../lib/engine/profile";
import { optimizeShortHours, shortMonthlyBenefit, workplacePrograms } from "../lib/engine/workplace";

const p = defaultProfile();
Object.assign(p, { analysis_date: "2026-12-09", mother_monthly_wage: 4_000_000, father_monthly_wage: 4_500_000 });
const leave = { mother_months: 12, father_months: 1, father_start_month: 2, six_plus_six: true, gov_benefit: 33_700_000, wage_foregone: 56_500_000 };

// 단축급여: 4,000,000원, 주 40시간, 10시간 단축 → 220만 상한 × 10/40 = 550,000
assert.equal(shortMonthlyBenefit(4_000_000, 40, 10), 550_000);
// 20시간: 550,000 + min(320만,150만) × 10/40 = 925,000
assert.equal(shortMonthlyBenefit(4_000_000, 40, 20), 925_000);

// 정보 없으면 판단불가(추정 금지)
let r = workplacePrograms(p, { leave: { best: leave } });
assert.equal(r.programs.find((x) => x.key === "parental_leave_check")!.status, "unknown");
assert.equal(r.programs.find((x) => x.key === "childcare_short_hours")!.status, "info");

// 임신기 단축: 오늘(임신 3주) 기준 12주 이내 + 32주 이후 구간이 남아 있어야 함
const ps = r.programs.find((x) => x.key === "preg_short_hours")!;
assert.equal(ps.status, "recommended");
assert.ok(ps.time_hours! > 100, `time ${ps.time_hours}`);

// 부부 배분: 주 20시간 필요 → 모 10 + 부 10 이 모 20 단독보다 유리해야 함
p.work = { ...p.work, care_need_hours_per_week: 20, care_need_until_months: 36, mother_employment_start: "2020-03-01", father_employment_start: "2019-01-01" };
const sh = optimizeShortHours(p, leave);
assert.equal(sh.status, "recommended");
// 1단계: 모 10 + 부 10 (각자 최초 10시간 100% 구간 활용), 모 한도(12개월) 소진 후 부가 이어서 20시간
assert.equal(sh.best!.covered_months, 22);
assert.deepEqual(sh.best!.phases[0], { months: 12, mother_hours: 10, father_hours: 10 });
assert.deepEqual(sh.best!.phases[1], { months: 10, mother_hours: 0, father_hours: 20 });
const solo = sh.alternatives.find((a) => a.phases[0].mother_hours === 20 && a.phases[0].father_hours === 0)!; // 모 단독 20시간(이후 부)
assert.ok(sh.best!.net > solo.net, "배분이 단독보다 손실이 적어야 함");

// 근속 6개월 미만 → 불충족 표시
p.work.mother_employment_start = "2027-06-01";
r = workplacePrograms(p, { leave: { best: leave } });
assert.equal(r.programs.find((x) => x.key === "parental_leave_check")!.status, "ineligible");

// 고위험 → 임신 전 기간 단축 가능
p.high_risk_pregnancy = true;
r = workplacePrograms(p, { leave: { best: leave } });
assert.ok(r.programs.find((x) => x.key === "preg_short_hours")!.reasons[0].includes("고위험"));
console.log("workplace tests OK", JSON.stringify({ best: sh.best, soloNet: solo.net }));
