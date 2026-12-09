// 기기 모드(정적 export) E2E: 첫 실행 동의 → 프로필 입력 → 최적화 → 체크리스트 완료 → 위젯 데이터 → 데이터 삭제
import puppeteer from "puppeteer-core";
const BASE = process.env.E2E_BASE || "http://localhost:4100";
const shot = process.argv[2];
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--window-size=430,932"] });
const page = await browser.newPage();
await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(BASE + "/", { waitUntil: "networkidle0" });
// 1) 첫 실행 동의
await page.waitForSelector("input[type=checkbox]");
await page.click("input[type=checkbox]");
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("시작하기")).click());
await new Promise((r) => setTimeout(r, 500));
const onboarded = await page.evaluate(() => localStorage.getItem("fbo.onboarded"));
// 2) 로컬 API 로 프로필 입력(설정 화면과 동일 경로)
const result = await page.evaluate(async () => {
  const { localApi } = window.__fbo || {};
  return null;
});
await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem("fbo.profile") || "{}");
  Object.assign(p, { current_residence_since: "2024-01-01", mother_monthly_wage: 4000000, father_monthly_wage: 4500000, mortgage_balance: 300000000, mortgage_rate_pct: 4.2, home_price: 600000000,
    candidate_regions: [{ region_code: "4376000000", can_reside: true, relatives_free_housing: true, moving_cost: 1500000, monthly_rent: 0, monthly_other_cost: 0, allow_mother_only: false, earliest_move_date: null, max_stay_months: 24 },
                        { region_code: "4373000000", can_reside: true, relatives_free_housing: false, moving_cost: 1500000, monthly_rent: 900000, monthly_other_cost: 0, allow_mother_only: false, earliest_move_date: null, max_stay_months: null }] });
  localStorage.setItem("fbo.profile", JSON.stringify(p));
});
// 3) 최적화 화면에서 실행 버튼 클릭
await page.goto(BASE + "/optimize/", { waitUntil: "networkidle0" });
const t0 = Date.now();
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("최적화 실행")).click());
await page.waitForFunction(() => document.body.innerText.includes("추천 조합"), { timeout: 30000 });
const optMs = Date.now() - t0;
const summary = await page.evaluate(() => document.querySelector("main").innerText.slice(0, 400));
await page.screenshot({ path: shot + "/dev_opt.png", fullPage: false });
// 4) 체크리스트 완료 처리
await page.goto(BASE + "/checklist/?view=all", { waitUntil: "networkidle0" });
await page.waitForSelector("button[aria-label='완료 표시']");
await page.click("button[aria-label='완료 표시']");
await new Promise((r) => setTimeout(r, 400));
const tasks = await page.evaluate(() => localStorage.getItem("fbo.tasks"));
// 5) 산모 상태 변경 → 이력
await page.goto(BASE + "/status/", { waitUntil: "networkidle0" });
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "임신성 당뇨").click());
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("상태 저장")).click());
await page.waitForFunction(() => document.body.innerText.includes("항목 변경됨"), { timeout: 30000 });
const hist = await page.evaluate(() => JSON.parse(localStorage.getItem("fbo.history") || "[]").length);
// 6) 홈 위젯
await page.goto(BASE + "/", { waitUntil: "networkidle0" });
await page.waitForFunction(() => document.body.innerText.includes("오늘 할 일"));
await page.screenshot({ path: shot + "/dev_home.png" });
const home = await page.evaluate(() => document.querySelector("main").innerText.slice(0, 300));
// 7) 개인정보 외부 전송 여부: 페이지가 요청한 URL 목록 확인
const external = await page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name).filter((u) => !u.startsWith(location.origin)));
console.log(JSON.stringify({ onboarded, optMs, summary, tasksSaved: !!tasks, history: hist, home, external, errors }, null, 1));
await browser.close();
