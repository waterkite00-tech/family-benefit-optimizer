// 처음 쓰는 사람(저장 데이터 없음) 화면 확인
import puppeteer from "puppeteer-core";
const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 1500, isMobile: true });
const errors = []; p.on("pageerror", (e) => errors.push(e.message));
await p.goto(process.argv[2] + "/", { waitUntil: "networkidle0" });
await p.evaluate(() => localStorage.clear());
await p.goto(process.argv[2] + "/", { waitUntil: "networkidle0" });
await p.screenshot({ path: process.argv[3] + "/fresh_onboard.png" });
await p.click("input[type=checkbox]");
await p.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.textContent.includes("시작하기")).click());
await new Promise((r) => setTimeout(r, 800));
await p.screenshot({ path: process.argv[3] + "/fresh_home.png" });
await p.goto(process.argv[2] + "/feedback/", { waitUntil: "networkidle0" });
const fb = await p.evaluate(() => document.querySelector("pre").textContent);
console.log(JSON.stringify({ errors, fb }));
await b.close();
