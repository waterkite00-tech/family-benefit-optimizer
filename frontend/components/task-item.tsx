"use client";
import { Check, AlertTriangle, FileText } from "lucide-react";
import { cn, fmtDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

export type Task = {
  key: string;
  date: string;
  due: string | null;
  title: string;
  detail: string;
  phase: string;
  category: string;
  priority: number;
  verify: boolean;
  source: string;
  status: "todo" | "done" | "skipped";
  links: string[];
};

export function TaskItem({ t, onToggle, today, onGuide }: { t: Task; onToggle: (t: Task) => void; today: string; onGuide?: () => void }) {
  const done = t.status === "done";
  const overdue = !done && t.due && t.due < today;
  return (
    <div className={cn("flex gap-3 rounded-xl border bg-white p-3", overdue && "border-red-300 bg-red-50")}>
      <button
        aria-label="완료 표시"
        onClick={() => onToggle(t)}
        className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2", done ? "border-primary bg-primary text-white" : "border-gray-300")}
      >
        {done && <Check size={14} />}
      </button>
      <div className="min-w-0 flex-1">
        <div className={cn("text-sm font-medium", done && "text-muted-foreground line-through")}>{t.title}</div>
        {t.detail && <div className="mt-0.5 text-xs text-muted-foreground">{t.detail}</div>}
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {t.due && (
            <Badge tone={overdue ? "red" : "default"}>
              {overdue && <AlertTriangle size={10} className="mr-0.5" />}마감 {fmtDate(t.due)}
            </Badge>
          )}
          {t.priority === 1 && <Badge tone="amber">중요</Badge>}
          {t.source === "optimization" && <Badge tone="blue">최적화 연동</Badge>}
          {t.verify && <Badge tone="violet">공식 기준 확인</Badge>}
          {onGuide && (
            <button onClick={onGuide} className="inline-flex items-center gap-0.5 rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-white">
              <FileText size={11} /> 신청 방법·서류
            </button>
          )}
          {!onGuide && t.links?.map((l) => (
            <a key={l} href={l} target="_blank" rel="noreferrer" className="text-[11px] text-sky-700 underline">
              바로가기
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
