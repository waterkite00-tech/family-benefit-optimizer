// 신청 안내: 체크리스트에서 '신청 방법·서류' 열기 → 서류 체크 저장 확인, 세종 거주자는 세종 전용 안내
import puppeteer from "puppeteer-core";
const BASE = process.env.E2E_BASE || "http://localhost:4100";
const shot = process.argv[2];
const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 1800, isMobile: true });
const errors = []; p.on("pageerror", (e) => errors.push(e.message));
await p.goto(BASE + "/", { waitUntil: "networkidle0" });
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("fbo.onboarded", "true"); localStorage.setItem("fbo.profile", JSON.stringify({ current_residence_since: "2024-01-01" })); });
await p.goto(BASE + "/checklist/?view=all", { waitUntil: "networkidle0" });
await p.waitForFunction(() => [...document.querySelectorAll("button")].some((x) => x.textContent.includes("신청 방법·서류")));
const count = await p.evaluate(() => [...document.querySelectorAll("button")].filter((x) => x.textContent.includes("신청 방법·서류")).length);
// 산모·신생아 건강관리 항목의 안내 열기
await p.evaluate(() => {
  const item = [...document.querySelectorAll("main .rounded-xl")].find((e) => e.textContent.includes("산모·신생아 건강관리 서비스 신청"));
  [...item.querySelectorAll("button")].find((x) => x.textContent.includes("신청 방법·서류")).click();
});
await p.waitForFunction(() => document.body.innerText.includes("준비 서류"));
const title = await p.evaluate(() => document.querySelector(".fixed h3").textContent);
const deadline = await p.evaluate(() => document.body.innerText.includes("출산일로부터 60일까지"));
await p.evaluate(() => document.querySelector(".fixed input[type=checkbox]").click());
await new Promise((r) => setTimeout(r, 300));
const saved = await p.evaluate(() => localStorage.getItem("fbo.docs"));
await p.screenshot({ path: shot + "/guide_sheet.png" });
await p.goto(BASE + "/guides/", { waitUntil: "networkidle0" });
const n = await p.evaluate(() => document.querySelectorAll("main .rounded-2xl").length);
console.log(JSON.stringify({ errors, count, title, deadline, saved: !!saved && saved.includes("true"), guideCards: n }));
await b.close();
