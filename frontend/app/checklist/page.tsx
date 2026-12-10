"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { TaskItem, type Task } from "@/components/task-item";
import { GuideSheet, useGuideResolver } from "@/components/guide-sheet";
import { CalendarExport } from "@/components/calendar-export";
import type { Guide } from "@/lib/guides";
import Link from "next/link";
import { api, put } from "@/lib/api";
import { cn, fmtDate } from "@/lib/utils";

const PHASES: Record<string, string> = {
  all: "전체",
  preconception: "임신 준비",
  pregnancy: "임신",
  birth: "출산",
  postpartum: "산후",
  infant: "영유아",
  finance: "재정",
};
const VIEWS: Record<string, string> = { upcoming: "예정", today: "오늘", all: "전체", done: "완료" };
const WD = ["일", "월", "화", "수", "목", "금", "토"];

function Checklist() {
  const sp = useSearchParams();
  const [items, setItems] = useState<Task[]>([]);
  const [view, setView] = useState(sp.get("view") || "upcoming");
  const [phase, setPhase] = useState("all");
  const [today, setToday] = useState("");
  const guides = useGuideResolver();
  const [open, setOpen] = useState<Guide | null>(null);

  const load = useCallback(async () => {
    const [list, prof] = await Promise.all([api<Task[]>("/checklist"), api("/profile")]);
    setItems(list);
    setToday(prof.computed.today);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (t: Task) => {
    const next = t.status === "done" ? "todo" : "done";
    setItems((xs) => xs.map((x) => (x.key === t.key ? { ...x, status: next } : x)));
    await put(`/checklist/${encodeURIComponent(t.key)}`, { status: next });
  };

  const filtered = useMemo(
    () =>
      items.filter((t) => {
        if (phase !== "all" && t.phase !== phase) return false;
        if (view === "done") return t.status === "done";
        if (view === "today") return t.status !== "done" && t.date <= today && (t.due ?? "9999") >= today;
        if (view === "upcoming") return t.status !== "done" && (t.due ?? t.date) >= today;
        return true;
      }),
    [items, view, phase, today],
  );
  const groups = useMemo(() => {
    const m = new Map<string, Task[]>();
    for (const t of filtered) {
      const k = view === "upcoming" && t.date < today ? today : t.date;
      m.set(k, [...(m.get(k) || []), t]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered, view, today]);

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">일자별 체크리스트</h1>
      <p className="text-xs text-muted-foreground">산모 상태·출산 예정일·최적화 결과가 바뀌면 일정이 자동으로 다시 계산됩니다. 완료 표시는 유지됩니다.</p>
      {today && <CalendarExport tasks={items} today={today} />}
      <Link href="/guides" className="block rounded-xl border border-primary/30 bg-pink-50 p-3 text-sm text-primary">📋 신청 방법·준비 서류 전체 보기 →</Link>
      <div className="flex gap-1 overflow-x-auto">
        {Object.entries(VIEWS).map(([k, v]) => (
          <button key={k} onClick={() => setView(k)} className={cn("rounded-full border px-3 py-1 text-xs", view === k ? "border-primary bg-primary text-white" : "bg-white")}>
            {v}
          </button>
        ))}
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {Object.entries(PHASES).map(([k, v]) => (
          <button key={k} onClick={() => setPhase(k)} className={cn("whitespace-nowrap rounded-full px-3 py-1 text-xs", phase === k ? "bg-foreground text-white" : "bg-muted")}>
            {v}
          </button>
        ))}
      </div>
      <GuideSheet g={open} onClose={() => setOpen(null)} />
      {groups.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">항목이 없습니다.</p>}
      {groups.map(([d, ts]) => {
        const dt = new Date(d + "T00:00:00");
        return (
          <section key={d}>
            <div className={cn("sticky top-0 z-10 -mx-4 bg-background/95 px-4 py-1.5 text-xs font-semibold", d === today && "text-primary")}>
              {fmtDate(d)} ({WD[dt.getDay()]}){d === today && " · 오늘"}
            </div>
            <div className="space-y-2">
              {ts.map((t) => (
                <TaskItem key={t.key} t={t} onToggle={toggle} today={today} onGuide={guides.forTask(t) ? () => setOpen(guides.forTask(t)) : undefined} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Checklist />
    </Suspense>
  );
}
