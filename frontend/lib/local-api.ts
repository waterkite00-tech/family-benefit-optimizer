// 기기 모드 API: 서버(FastAPI)와 같은 경로·응답 형태를 폰 안에서 처리한다. 개인정보는 기기 밖으로 나가지 않는다.
import { DATA_STATUS_LABEL } from "./engine/constants";
import { addDays, daysBetween, pregnancyStart, todayKST } from "./engine/dates";
import { buildChecklist } from "./engine/checklist";
import { workplaceTasks } from "./engine/workplace";
import { regionalGuideTasks } from "./guides";
import { perkTasks } from "./perks";
import { runOptimization } from "./engine/optimizer";
import { annualIncome, birthDate, defaultProfile, householdSizeAfterBirth, today as todayOf } from "./engine/profile";
import type { PolicyRule, Profile } from "./engine/types";
import { PREMIUM_PRODUCT_ID, Store, WidgetBridge, isNative, pushWidget } from "./native";
import { clearAll, getJSON, setJSON } from "./storage";
import { withBase } from "./base";

const K = { profile: "fbo.profile", opt: "fbo.opt", optProfile: "fbo.optProfile", tasks: "fbo.tasks", history: "fbo.history", overrides: "fbo.policyOverrides", dataset: "fbo.dataset", premium: "fbo.premium" };
const DATASET_URL = process.env.NEXT_PUBLIC_DATASET_URL || "";
const STAGE: Record<string, string> = { planning: "임신 준비", pregnant: "임신 중", postpartum: "출산 후", ended: "임신 종료" };

let dsCache: any = null;
async function dataset() {
  if (dsCache) return dsCache;
  const stored = await getJSON<any>(K.dataset, null);
  const bundled = await fetch(withBase("/data/dataset.json")).then((r) => r.json());
  dsCache = stored && stored.generated_at > bundled.generated_at ? stored : bundled;
  return dsCache;
}
/** 원격 데이터셋(검증된 정책) 갱신. 실패하면 기존 데이터 유지. 개인정보는 보내지 않는다(GET only). */
export async function refreshDataset(): Promise<{ updated: boolean; version: string }> {
  const cur = await dataset();
  if (!DATASET_URL) return { updated: false, version: cur.version };
  try {
    const remote = await fetch(DATASET_URL, { cache: "no-store" }).then((r) => r.json());
    if (remote?.version && remote.version !== cur.version && remote.generated_at > cur.generated_at) {
      await setJSON(K.dataset, remote);
      dsCache = remote;
      return { updated: true, version: remote.version };
    }
  } catch {
    /* 오프라인 */
  }
  return { updated: false, version: cur.version };
}

async function profile(): Promise<Profile> {
  const base = defaultProfile();
  const p = await getJSON<any>(K.profile, {});
  // 마이그레이션: 예전 기본값 '부 최대 6개월'은 법정 한도가 아니라 잘못된 기본값이었음 → 18개월로 교정(1회)
  if (!(await getJSON<boolean>("fbo.mig.father18", false))) {
    if (p.leave && p.leave.father_max_months === 6) {
      p.leave.father_max_months = 18;
      await setJSON(K.profile, p);
    }
    await setJSON("fbo.mig.father18", true);
  }
  return { ...base, ...p, leave: { ...base.leave, ...(p.leave || {}) }, work: { ...base.work, ...(p.work || {}) } } as Profile;
}
async function premium(): Promise<boolean> {
  if (isNative()) {
    try {
      const { ids } = await Store.entitlements();
      const ok = ids.includes(PREMIUM_PRODUCT_ID);
      await setJSON(K.premium, ok);
      return ok;
    } catch {
      return getJSON(K.premium, false);
    }
  }
  return getJSON(K.premium, true); // 웹 미리보기는 전체 기능
}
async function policies(): Promise<PolicyRule[]> {
  const ds = await dataset();
  const ov = await getJSON<Record<string, any>>(K.overrides, {});
  return ds.policies.map((p: PolicyRule) => ({ ...p, ...(ov[p.id] || {}) }));
}
async function maps() {
  const ds = await dataset();
  const parents: Record<string, string | null> = {};
  const names: Record<string, string> = {};
  for (const r of ds.regions) {
    parents[r.code] = r.parent_code;
    names[r.code] = r.full_name;
  }
  return { parents, names, regions: ds.regions as any[] };
}

async function optimize() {
  const p = await profile();
  const isPremium = await premium();
  const { parents, names } = await maps();
  const pols = (await policies()).filter((x) => x.include_in_optimization);
  // 무료: 현 거주지 기준 혜택·체크리스트. 프리미엄: 전입·유지기간 시나리오 탐색 + 휴직 대안.
  const run = isPremium ? p : { ...p, candidate_regions: [] };
  const res: any = runOptimization(run, pols, parents, names);
  if (!isPremium) {
    res.locked = true;
    res.leave.alternatives = [];
  }
  await setJSON(K.opt, res);
  await setJSON(K.optProfile, p);
  await syncWidget();
  return { run_id: 0, ...res };
}

async function checklist() {
  const p = await profile();
  const opt = await getJSON<any>(K.opt, null);
  const st = await getJSON<Record<string, { status: string; note: string | null }>>(K.tasks, {});
  const { parents } = await maps();
  const tasks = [...buildChecklist(p, opt), ...workplaceTasks(p, opt), ...regionalGuideTasks(p.current_region_code, parents, birthDate(p), addDays), ...perkTasks(p.current_region_code, parents, birthDate(p))].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.priority - b.priority));
  return tasks.map((t) => ({ ...t, status: st[t.key]?.status || "todo", note: st[t.key]?.note || null }));
}

async function widgets() {
  const p = await profile();
  const today = todayOf(p);
  const birth = birthDate(p);
  const items = await checklist();
  const open = items.filter((i) => i.status === "todo");
  const week = addDays(today, 7);
  const opt = await getJSON<any>(K.opt, null);
  const optProfile = await getJSON<any>(K.optProfile, null);
  const top = opt?.top?.[0] || null;
  const payments = top?.events ? top.events.filter((e: any) => e.date >= today && e.kind === "benefit").slice(0, 5) : [];
  let move_deadline = null;
  if (opt && top) {
    const fs = opt.feasibility.filter((f: any) => f.candidate_region === top.region_code && f.latest_move_in);
    const live = fs.filter((f: any) => f.status === "feasible" || f.status === "partial");
    const pool = live.length ? live : fs;
    if (pool.length) {
      const f = pool.reduce((a: any, b: any) => (a.latest_move_in <= b.latest_move_in ? a : b));
      move_deadline = { date: f.latest_move_in, policy: f.title, status: f.status, days_left: daysBetween(today, f.latest_move_in) };
    }
  }
  return {
    today,
    dday: {
      stage: p.pregnancy_stage, birth_date: birth, days_to_birth: daysBetween(today, birth),
      gestational_weeks: p.pregnancy_stage === "pregnant" ? Math.floor(daysBetween(pregnancyStart(birth), today) / 7) : null,
      baby_age_days: p.actual_birth_date ? daysBetween(p.actual_birth_date, today) : null,
    },
    mother: { stage: p.pregnancy_stage, high_risk: p.high_risk_pregnancy, multiples: p.multiples, conditions: p.mother_conditions, note: p.mother_status_note },
    tasks: {
      today: open.filter((i) => i.date <= today && (i.due || "9999") >= today).slice(0, 8),
      overdue: open.filter((i) => i.due && i.due < today).slice(0, 8),
      this_week: open.filter((i) => today < i.date && i.date <= week).slice(0, 8),
      done: items.filter((i) => i.status === "done").length,
      total: items.length,
    },
    benefit: !opt ? null : {
      stale: JSON.stringify(optProfile) !== JSON.stringify(p), best_region: top?.region_name, move_date: top?.move_date, npv: top?.npv,
      delta_vs_baseline: top?.delta_vs_baseline, total_with_leave: opt.combined.total_net, next_payments: payments,
    },
    move_deadline,
  };
}

async function compact() {
  const w: any = await widgets();
  const d = w.dday;
  const dot = (s: string) => s.replace(/-/g, ".");
  const headline = d.baby_age_days != null ? `생후 ${d.baby_age_days}일` : `D-${Math.max(d.days_to_birth, 0)}`;
  const sub = d.baby_age_days != null ? `출생 ${dot(d.birth_date)}` : `${d.gestational_weeks != null ? `임신 ${d.gestational_weeks}주 · ` : ""}출산 ${dot(d.birth_date)}`;
  const flags = [...(w.mother.high_risk ? ["고위험"] : []), ...(w.mother.multiples > 1 ? [`다태아 ${w.mother.multiples}`] : []), ...w.mother.conditions];
  const seen = new Set<string>();
  const tasks: any[] = [];
  for (const [t, od] of [...w.tasks.overdue.map((x: any) => [x, true]), ...[...w.tasks.today, ...w.tasks.this_week].map((x: any) => [x, false])]) {
    if (seen.has(t.key)) continue;
    seen.add(t.key);
    tasks.push({ key: t.key, title: t.title, due: t.due, overdue: od, important: t.priority === 1 });
  }
  const pay = w.benefit?.next_payments || [];
  const md = w.move_deadline;
  // 네이티브 위젯은 앱을 열지 않아도 날짜가 바뀌면 D-day·할 일을 스스로 다시 계산한다 → 기준 정보와 30일치 일정 포함
  const all = await checklist();
  const until = addDays(w.today, 30);
  const schedule = all
    .filter((t) => t.status === "todo" && t.date <= until && (t.due == null || t.due >= addDays(w.today, -30)))
    .slice(0, 40)
    .map((t) => ({ key: t.key, title: t.title, date: t.date, due: t.due, important: t.priority === 1 }));
  return {
    birth_date: d.birth_date, stage: d.stage, born: d.baby_age_days != null, schedule,
    generated_at: w.today, stage_label: STAGE[d.stage], headline, sub, mother_flags: flags, tasks: tasks.slice(0, 6), done: w.tasks.done, total: w.tasks.total,
    move_deadline: md ? { label: md.days_left < 0 ? "마감 지남" : `D-${md.days_left}`, date: md.date, policy: md.policy } : null,
    next_payment: pay.length ? { title: pay[0].title, date: pay[0].date, amount_text: `${Math.round(pay[0].amount / 10000).toLocaleString("ko-KR")}만원` } : null,
    benefit: w.benefit ? { npv_text: `${Math.round((w.benefit.npv || 0) / 10000).toLocaleString("ko-KR")}만원`, region: w.benefit.best_region, stale: w.benefit.stale } : null,
  };
}
async function syncWidget() {
  await pushWidget(await compact());
}

const MOTHER_FIELDS = ["pregnancy_stage", "planned_conception_date", "due_date", "actual_birth_date", "multiples", "high_risk_pregnancy", "mother_conditions", "mother_status_note", "birth_order"];

let lastConsume = 0;
async function consumeWidgetActions() {
  if (!isNative() || Date.now() - lastConsume < 1500) return;
  lastConsume = Date.now();
  try {
    const { keys } = await WidgetBridge.consumePending();
    if (!keys.length) return;
    const st = await getJSON<Record<string, any>>(K.tasks, {});
    for (const k of keys) st[k] = { status: "done", note: "위젯에서 완료" };
    await setJSON(K.tasks, st);
  } catch {
    /* 플러그인 없음 */
  }
}

export async function localApi(path: string, init?: RequestInit): Promise<any> {
  await consumeWidgetActions();
  const method = (init?.method || "GET").toUpperCase();
  const url = new URL(path, "http://local");
  const q = url.searchParams;
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  const route = url.pathname;

  if (route === "/health") return { ok: true };
  if (route === "/status") {
    const ds = await dataset();
    const counts: Record<string, number> = {};
    for (const k of Object.keys(DATA_STATUS_LABEL)) counts[k] = ds.policies.filter((p: any) => p.data_status === k).length;
    return { keys: { data_go_kr: false, law_go_kr: false, claude: false }, mode: "device", dataset: { version: ds.version, generated_at: ds.generated_at, release: ds.release, beta: !!ds.beta, coverage: ds.coverage },
      premium: await premium(), policy_counts: counts, status_labels: DATA_STATUS_LABEL, legal_documents: 0, regions: ds.regions.length, runs: [], scheduler: { enabled: false, hour: 0, timezone: "Asia/Seoul" } };
  }
  if (route === "/profile") {
    if (method === "PUT") {
      const { computed, ...rest } = body;
      await setJSON(K.profile, rest);
      await syncWidget();
    }
    const p = await profile();
    return { ...p, computed: { today: todayOf(p), birth_date: birthDate(p), annual_income: annualIncome(p), household_size_after_birth: householdSizeAfterBirth(p) } };
  }
  if (route === "/mother-status") {
    let changed: Record<string, [any, any]> = {};
    if (method === "POST") {
      const p: any = await profile();
      for (const k of MOTHER_FIELDS)
        if (k in body && JSON.stringify(p[k]) !== JSON.stringify(body[k])) {
          changed[k] = [p[k], body[k]];
          p[k] = body[k];
        }
      if (p.actual_birth_date && p.pregnancy_stage === "pregnant") {
        p.pregnancy_stage = "postpartum";
        changed.pregnancy_stage ??= ["pregnant", "postpartum"];
      }
      if (Object.keys(changed).length) {
        await setJSON(K.profile, p);
        const hist = await getJSON<any[]>(K.history, []);
        hist.unshift({ id: Date.now(), recorded_at: new Date().toISOString(), effective_date: body.effective_date || todayKST(), changes: changed, note: body.note || null });
        await setJSON(K.history, hist.slice(0, 100));
      }
    }
    const p = await profile();
    const birth = birthDate(p);
    const today = todayOf(p);
    const status = {
      pregnancy_stage: p.pregnancy_stage, planned_conception_date: p.planned_conception_date, due_date: p.due_date, actual_birth_date: p.actual_birth_date,
      multiples: p.multiples, high_risk_pregnancy: p.high_risk_pregnancy, mother_conditions: p.mother_conditions, mother_status_note: p.mother_status_note,
      gestational_weeks: p.pregnancy_stage === "pregnant" ? Math.floor(daysBetween(pregnancyStart(birth), today) / 7) : null,
      baby_age_days: p.actual_birth_date ? daysBetween(p.actual_birth_date, today) : null,
      history: await getJSON<any[]>(K.history, []),
    };
    if (method === "POST") {
      const re = ["due_date", "actual_birth_date", "multiples", "high_risk_pregnancy", "birth_order", "planned_conception_date", "pregnancy_stage"].some((k) => k in changed);
      await syncWidget();
      return { changed, requires_reoptimize: re, status };
    }
    return status;
  }
  if (route === "/regions") {
    const { regions } = await maps();
    let rs = regions;
    if (q.get("q")) rs = rs.filter((r) => r.full_name.includes(q.get("q")!));
    if (q.get("parent")) rs = rs.filter((r) => r.parent_code === q.get("parent"));
    if (q.get("level")) rs = rs.filter((r) => r.level === q.get("level"));
    return rs.slice(0, Number(q.get("limit") || 200));
  }
  if (route === "/policies") {
    let ps = await policies();
    if (q.get("status")) ps = ps.filter((p) => p.data_status === q.get("status"));
    if (q.get("q")) ps = ps.filter((p) => p.title.includes(q.get("q")!));
    return ps.map((p) => ({ ...p, data_status_label: DATA_STATUS_LABEL[p.data_status] || p.data_status }));
  }
  const pm = route.match(/^\/policies\/(\d+)$/);
  if (pm && method === "PATCH") {
    const ov = await getJSON<Record<string, any>>(K.overrides, {});
    ov[pm[1]] = { ...(ov[pm[1]] || {}), ...body };
    await setJSON(K.overrides, ov);
    return (await policies()).find((p) => String(p.id) === pm[1]);
  }
  if (route === "/optimize" && method === "POST") return optimize();
  if (route === "/optimize/latest") {
    const opt = await getJSON<any>(K.opt, null);
    if (!opt) return null;
    return { run_id: 0, stale: JSON.stringify(await getJSON(K.optProfile, null)) !== JSON.stringify(await profile()), ...opt };
  }
  if (route === "/checklist") return checklist();
  const cm = route.match(/^\/checklist\/(.+)$/);
  if (cm && method === "PUT") {
    const st = await getJSON<Record<string, any>>(K.tasks, {});
    const key = decodeURIComponent(cm[1]);
    st[key] = { status: body.status, note: body.note ?? null };
    await setJSON(K.tasks, st);
    await syncWidget();
    return { key, status: body.status };
  }
  if (route === "/widgets") return widgets();
  if (route === "/widgets/compact") return compact();
  if (route === "/dataset/refresh" && method === "POST") return refreshDataset();
  if (route === "/premium/purchase" && method === "POST") {
    if (!isNative()) throw new Error("구매는 iOS 앱에서만 가능합니다");
    const r = await Store.purchase({ id: PREMIUM_PRODUCT_ID });
    await premium();
    return r;
  }
  if (route === "/premium/restore" && method === "POST") {
    if (!isNative()) throw new Error("iOS 앱에서만 가능합니다");
    await Store.restore();
    return { premium: await premium() };
  }
  if (route === "/premium/products") {
    if (!isNative()) return { products: [] };
    return Store.products({ ids: [PREMIUM_PRODUCT_ID] });
  }
  if (route === "/data/delete" && method === "POST") {
    await clearAll();
    dsCache = null;
    await syncWidget();
    return { deleted: true };
  }
  if (route.startsWith("/collect") || route.startsWith("/legal")) throw new Error("기기 모드에서는 수집 기능을 사용할 수 없습니다(관리자 서버 전용).");
  throw new Error(`404 ${method} ${route}`);
}
