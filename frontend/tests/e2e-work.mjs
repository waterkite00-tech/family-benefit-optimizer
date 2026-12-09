import puppeteer from "puppeteer-core";
const BASE = process.env.E2E_BASE || "http://localhost:4100";
const shot = process.argv[2];
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 430, height: 2400, isMobile: true });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(BASE + "/", { waitUntil: "networkidle0" });
await page.evaluate(() => {
  localStorage.setItem("fbo.onboarded", "true");
  localStorage.setItem("fbo.profile", JSON.stringify({ current_residence_since: "2024-01-01", mother_monthly_wage: 4000000, father_monthly_wage: 4500000, candidate_regions: [],
    work: { mother_employment_start: "2020-03-01", father_employment_start: "2019-01-01", care_need_hours_per_week: 20, care_need_until_months: 36,
      company_programs: [{ name: "출산축하금", amount: 1000000, note: "출생 후 인사팀 신청" }, { name: "재택근무(주 2일)", amount: null, note: "팀장 승인" }] } }));
});
await page.goto(BASE + "/optimize/", { waitUntil: "networkidle0" });
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("최적화 실행")).click());
await page.waitForFunction(() => document.body.innerText.includes("추천 조합"), { timeout: 30000 });
await page.goto(BASE + "/work/", { waitUntil: "networkidle0" });
await page.waitForFunction(() => document.body.innerText.includes("직장 제도 추천"));
await page.screenshot({ path: shot + "/work.png" });
const cl = await page.evaluate(async () => (await fetch("/data/dataset.json")).ok);
await page.goto(BASE + "/checklist/?view=all", { waitUntil: "networkidle0" });
const wpTasks = await page.evaluate(() => [...document.querySelectorAll("main .text-sm.font-medium")].map((e) => e.textContent).filter((t) => t.startsWith("신청:")));
console.log(JSON.stringify({ errors, wpTasks }, null, 1));
await browser.close();
