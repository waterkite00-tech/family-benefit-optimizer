// 무료 혜택: 세종 거주 임신 3주 기준 상태 표시 + 체크리스트 연동
import puppeteer from "puppeteer-core";
const BASE = process.env.E2E_BASE || "http://localhost:4100";
const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 2600, isMobile: true });
const errors = []; p.on("pageerror", (e) => errors.push(e.message));
await p.goto(BASE + "/", { waitUntil: "networkidle0" });
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("fbo.onboarded", "true"); localStorage.setItem("fbo.profile", JSON.stringify({ current_residence_since: "2024-01-01", analysis_date: "2026-12-09" })); });
await p.goto(BASE + "/perks/", { waitUntil: "networkidle0" });
await p.waitForFunction(() => document.body.innerText.includes("무료·생활 혜택"));
const status = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll("main .rounded-2xl")].map((c) => [c.querySelector(".font-semibold")?.textContent, c.querySelector(".rounded-full")?.textContent])));
await p.screenshot({ path: process.argv[2] + "/perks.png" });
await p.goto(BASE + "/checklist/?view=all", { waitUntil: "networkidle0" });
const tasks = await p.evaluate(() => [...document.querySelectorAll("main .text-sm.font-medium")].map((e) => e.textContent).filter((t) => /철분|산전검사|KTX|검사비/.test(t)));
console.log(JSON.stringify({ errors, status, tasks }, null, 1));
await b.close();
