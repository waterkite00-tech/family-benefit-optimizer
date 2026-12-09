// Python 엔진과 TypeScript 엔진이 같은 입력에서 같은 결과를 내는지 검사
import { readFileSync } from "fs";
import { execFileSync } from "child_process";
import { runOptimization } from "../lib/engine/optimizer";
import { buildChecklist } from "../lib/engine/checklist";
import { defaultProfile } from "../lib/engine/profile";
import type { PolicyRule } from "../lib/engine/types";

const [dsPath, casesPath, pyOut, py, backend] = process.argv.slice(2);
execFileSync(py, ["tests_parity_py.py", dsPath, casesPath, pyOut], { cwd: backend, stdio: "inherit", env: { ...process.env, PYTHONPATH: backend, PYTHONIOENCODING: "utf-8" } });
const ds = JSON.parse(readFileSync(dsPath, "utf8"));
const cases = JSON.parse(readFileSync(casesPath, "utf8"));
const expected = JSON.parse(readFileSync(pyOut, "utf8"));
const parents = Object.fromEntries(ds.regions.map((r: any) => [r.code, r.parent_code]));
const names = Object.fromEntries(ds.regions.map((r: any) => [r.code, r.full_name]));
const rules: PolicyRule[] = ds.policies.filter((p: any) => p.include_in_optimization);

function diff(a: any, b: any, path: string, out: string[]) {
  if (out.length > 15) return;
  if (typeof a === "number" && typeof b === "number") { if (a !== b) out.push(`${path}: py=${a} ts=${b}`); return; }
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") { if (a !== b) out.push(`${path}: py=${JSON.stringify(a)} ts=${JSON.stringify(b)}`); return; }
  if (Array.isArray(a) !== Array.isArray(b)) { out.push(`${path}: type`); return; }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) diff(a[k], b[k], `${path}.${k}`, out);
}
let failed = 0;
for (const c of cases) {
  const base = defaultProfile();
  const prof: any = { ...base, ...c.profile, leave: { ...base.leave, ...(c.profile.leave || {}) }, work: base.work };
  if (c.profile.candidate_regions) prof.candidate_regions = c.profile.candidate_regions.map((x: any) => ({
    can_reside: true, relatives_free_housing: false, moving_cost: 0, monthly_rent: 0, monthly_other_cost: 0, allow_mother_only: false, earliest_move_date: null, max_stay_months: null, ...x }));
  const t0 = Date.now();
  const opt = runOptimization(prof, rules, parents, names);
  const ms = Date.now() - t0;
  const cl = buildChecklist(prof, JSON.parse(JSON.stringify(opt)));
  const errs: string[] = [];
  diff(expected[c.name].opt, JSON.parse(JSON.stringify(opt)), "opt", errs);
  diff(expected[c.name].checklist, cl, "checklist", errs);
  console.log(`${errs.length ? "FAIL" : "OK  "} ${c.name}: scenarios=${opt.scenario_count} top=${opt.top[0]?.region_name} npv=${opt.top[0]?.npv} tasks=${cl.length} (${ms}ms)`);
  errs.forEach((e) => console.log("   ", e));
  if (errs.length) failed++;
}
process.exit(failed ? 1 : 0);
