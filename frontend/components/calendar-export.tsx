"use client";
import { buildIcs, deadlineTasks, saveIcs, type IcsTask } from "@/lib/ics";
import { fmtDate } from "@/lib/utils";

export function CalendarExport({ tasks, today }: { tasks: IcsTask[]; today: string }) {
  const list = deadlineTasks(tasks, today);
  if (!list.length) return null;
  const next = list[0];
  const run = () => saveIcs(buildIcs(list, typeof location !== "undefined" ? location.origin + location.pathname.replace(/checklist\/?$/, "guides") : ""));
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm">
      <div className="font-semibold">🔔 마감 놓치면 못 받는 지원 {list.length}건</div>
      <div className="mt-1 text-xs text-slate-600">
        가장 가까운 마감: {fmtDate(next.due!)} · {next.title}
      </div>
      <button onClick={run} className="mt-2 w-full rounded-lg bg-amber-500 py-2 text-sm font-semibold text-white">
        아이폰 캘린더에 마감 알림 넣기 (7일 전·하루 전·당일)
      </button>
      <p className="mt-1 text-[11px] text-slate-500">파일을 열면 캘린더 추가 화면이 나와요. 일정이 바뀌면 다시 눌러 주세요(같은 일정은 덮어쓰기).</p>
    </div>
  );
}
