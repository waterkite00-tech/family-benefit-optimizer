// Family Benefit Optimizer — iPhone 홈 화면 위젯 (Scriptable 앱용)
// 사용법: Scriptable 앱 → + → 이 코드 붙여넣기 → 홈 화면에 Scriptable 위젯 추가 → 위젯 편집에서 Script 선택.
// 위젯 편집의 Parameter 에 서버 주소를 넣으면 그 주소를 사용합니다(비우면 아래 기본값).
// 크기: 작게 / 중간 / 크게 / 잠금화면(직사각형·인라인) 지원. 연결이 안 되면 마지막으로 받은 데이터를 표시합니다.

const DEFAULT_SERVER = "__SERVER__";
const SERVER = ((args.widgetParameter || "").trim() || DEFAULT_SERVER).replace(/\/+$/, "");
const PINK = new Color("#d1386c");
const TEXT = Color.dynamic(new Color("#191919"), new Color("#efefef"));
const SUB = Color.dynamic(new Color("#666666"), new Color("#9c9c9c"));
const RED = Color.dynamic(new Color("#c62828"), new Color("#ff6b6b"));
const BG = Color.dynamic(new Color("#fffafc"), new Color("#1c1c1e"));

const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), "fbo-widget-cache.json");

async function load() {
  try {
    const req = new Request(`${SERVER}/api/widgets/compact`);
    req.timeoutInterval = 10;
    const data = await req.loadJSON();
    if (!data || !data.headline) throw new Error("bad response");
    fm.writeString(cachePath, JSON.stringify(data));
    return { data, stale: false };
  } catch (e) {
    if (fm.fileExists(cachePath)) return { data: JSON.parse(fm.readString(cachePath)), stale: true };
    return { data: null, stale: true, error: String(e) };
  }
}

function t(stack, s, size, color, bold) {
  const x = stack.addText(String(s));
  x.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  x.textColor = color || TEXT;
  x.lineLimit = 1;
  x.minimumScaleFactor = 0.7;
  return x;
}
const md = (s) => (!s ? "" : s.slice(0, 4) === String(new Date().getFullYear()) ? s.slice(5).replace("-", ".") : s.slice(2).replace(/-/g, "."));

function taskRow(w, task, size) {
  const row = w.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  t(row, task.overdue ? "!" : "○", size, task.overdue ? RED : PINK, true);
  row.addSpacer(5);
  t(row, task.title, size, task.overdue ? RED : TEXT, task.important);
  row.addSpacer();
  if (task.due) t(row, md(task.due), size - 2, task.overdue ? RED : SUB);
  row.url = `${SERVER}/checklist?view=today`;
}

async function build() {
  const fam = config.widgetFamily || "medium";
  const { data: d, stale, error } = await load();
  const w = new ListWidget();
  w.url = `${SERVER}/`;
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);

  if (fam === "accessoryInline") {
    w.addText(d ? `${d.headline} · ${d.tasks[0] ? d.tasks[0].title : "할 일 없음"}` : "출산혜택: 연결 필요");
    return w;
  }
  if (fam === "accessoryRectangular") {
    if (!d) { w.addText("출산혜택 연결 필요"); return w; }
    const h = w.addText(`${d.headline} ${d.stage_label}`); h.font = Font.boldSystemFont(14);
    const n = d.tasks[0];
    const l = w.addText(n ? `${n.overdue ? "!" : "·"} ${n.title}` : "오늘 할 일 없음"); l.font = Font.systemFont(12); l.lineLimit = 2;
    return w;
  }

  w.backgroundColor = BG;
  w.setPadding(14, 14, 12, 14);
  if (!d) {
    t(w, "출산혜택", 14, PINK, true);
    w.addSpacer(6);
    const e = w.addText(`서버에 연결할 수 없습니다.\n${SERVER}\n같은 Wi-Fi 인지, 위젯 Parameter 주소를 확인하세요.`);
    e.font = Font.systemFont(11); e.textColor = SUB;
    return w;
  }

  const head = w.addStack();
  head.layoutHorizontally();
  head.bottomAlignContent();
  t(head, d.headline, fam === "small" ? 26 : 28, PINK, true);
  head.addSpacer(6);
  if (fam !== "small") t(head, d.stage_label, 12, SUB);
  head.addSpacer();
  if (stale) t(head, "오프라인", 10, SUB);
  t(w, d.sub, 11, SUB);
  if (d.mother_flags.length) t(w, d.mother_flags.join(" · "), 11, RED, true);
  w.addSpacer(8);

  const nTasks = fam === "small" ? 2 : fam === "medium" ? 3 : 6;
  if (d.tasks.length === 0) t(w, "오늘 할 일이 없습니다", 12, SUB);
  d.tasks.slice(0, nTasks).forEach((task) => { taskRow(w, task, fam === "small" ? 11 : 12); w.addSpacer(3); });

  if (fam === "large") {
    w.addSpacer(8);
    if (d.move_deadline) {
      const r = w.addStack(); r.layoutHorizontally();
      t(r, "전입 마감", 12, SUB); r.addSpacer(6); t(r, `${d.move_deadline.label} (${md(d.move_deadline.date)})`, 12, TEXT, true);
    }
    if (d.next_payment) {
      const r = w.addStack(); r.layoutHorizontally();
      t(r, "다음 지급", 12, SUB); r.addSpacer(6); t(r, `${md(d.next_payment.date)} ${d.next_payment.title} ${d.next_payment.amount_text}`, 12);
    }
    if (d.benefit) {
      const r = w.addStack(); r.layoutHorizontally();
      t(r, "최적 시나리오", 12, SUB); r.addSpacer(6); t(r, `${d.benefit.region} ${d.benefit.npv_text}${d.benefit.stale ? " (재계산 필요)" : ""}`, 12);
    }
  }
  w.addSpacer();
  const foot = w.addStack(); foot.layoutHorizontally();
  t(foot, `완료 ${d.done}/${d.total}`, 10, SUB);
  foot.addSpacer();
  t(foot, `${d.generated_at.replace(/-/g, ".")} 기준`, 10, SUB);
  return w;
}

const widget = await build();
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentLarge();
}
Script.complete();
