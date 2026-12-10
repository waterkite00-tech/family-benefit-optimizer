"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BadgeCheck, ExternalLink, FileText, MapPin, Phone, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { guideForTask, guidesFor, type Guide } from "@/lib/guides";
import { getJSON, setJSON } from "@/lib/storage";
import { cn, fmtDate } from "@/lib/utils";

/** 현재 거주지 기준으로 체크리스트 항목에 맞는 신청 안내를 찾는 훅 */
export function useGuideResolver() {
  const [ctx, setCtx] = useState<{ region: string; parents: Record<string, string | null> } | null>(null);
  useEffect(() => {
    Promise.all([api("/profile"), api("/regions?limit=1000")]).then(([p, rs]) =>
      setCtx({ region: p.current_region_code, parents: Object.fromEntries(rs.map((r: any) => [r.code, r.parent_code])) }),
    );
  }, []);
  return {
    forTask: (t: { key: string; title: string }) => (ctx ? guideForTask(t, ctx.region, ctx.parents) : null),
    all: () => (ctx ? guidesFor(ctx.region, ctx.parents) : []),
    ready: !!ctx,
  };
}

/** 서류 체크 상태(기기에 저장) */
function useDocChecks(id: string) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  useEffect(() => {
    getJSON<Record<string, Record<string, boolean>>>("fbo.docs", {}).then((all) => setChecked(all[id] || {}));
  }, [id]);
  const toggle = async (name: string) => {
    const all = await getJSON<Record<string, Record<string, boolean>>>("fbo.docs", {});
    const cur = { ...(all[id] || {}), [name]: !all[id]?.[name] };
    await setJSON("fbo.docs", { ...all, [id]: cur });
    setChecked(cur);
  };
  return { checked, toggle };
}

export function GuideView({ g }: { g: Guide }) {
  const { checked, toggle } = useDocChecks(g.id);
  const done = g.docs.filter((d) => checked[d.name]).length;
  return (
    <div className="space-y-4 text-sm">
      <div>
        <div className="flex flex-wrap gap-1">
          {g.level === "official" ? (
            <Badge tone="green">
              <BadgeCheck size={11} className="mr-0.5" /> 공식 원문 확인
            </Badge>
          ) : (
            <Badge tone="amber">안내 요약 · 기관 확인 권장</Badge>
          )}
          <Badge>확인일 {fmtDate(g.checked)}</Badge>
        </div>
        <p className="mt-2">{g.summary}</p>
        {g.id === "newborn_mortgage" && (
          <Link href="/loan" className="mt-2 block rounded-lg bg-emerald-600 py-2 text-center font-semibold text-white">
            갈아타면 얼마 이득인지 계산하기 →
          </Link>
        )}
      </div>
      <div className="rounded-xl bg-amber-50 p-3">
        <div className="text-xs font-semibold text-amber-800">기한</div>
        <div>{g.deadline}</div>
        {g.who && <div className="mt-1 text-xs text-muted-foreground">대상: {g.who}</div>}
      </div>

      {(g.online?.length || g.offline?.length) && (
        <section>
          <h4 className="mb-1 font-semibold">어디서 신청하나요?</h4>
          <div className="space-y-1.5">
            {g.online?.map((o) => (
              <a key={o.name} href={o.url} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-xl border bg-white p-2.5">
                <span>💻 {o.name}</span>
                <ExternalLink size={14} className="shrink-0 text-muted-foreground" />
              </a>
            ))}
            {g.offline?.map((o) => (
              <div key={o.place} className="rounded-xl border bg-white p-2.5">
                <div className="flex items-center gap-1">
                  <MapPin size={14} /> {o.place}
                </div>
                {o.address && <div className="text-xs text-muted-foreground">{o.address}</div>}
                {o.note && <div className="text-xs text-muted-foreground">{o.note}</div>}
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h4 className="mb-1 font-semibold">순서</h4>
        <ol className="space-y-1.5">
          {g.steps.map((s, i) => (
            <li key={i} className="flex gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] text-white">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h4 className="mb-1 flex items-center gap-1 font-semibold">
          <FileText size={14} /> 준비 서류 <span className="text-xs font-normal text-muted-foreground">({done}/{g.docs.length} 준비됨)</span>
        </h4>
        <div className="space-y-1.5">
          {g.docs.map((d) => (
            <label key={d.name} className={cn("flex cursor-pointer gap-2 rounded-xl border bg-white p-2.5", checked[d.name] && "bg-emerald-50")}>
              <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={!!checked[d.name]} onChange={() => toggle(d.name)} />
              <span>
                <span className={cn(checked[d.name] && "text-muted-foreground line-through")}>{d.name}</span>
                {d.when && <span className="ml-1 rounded bg-muted px-1 text-[11px]">{d.when}</span>}
                {d.note && <span className="block text-xs text-muted-foreground">{d.note}</span>}
              </span>
            </label>
          ))}
        </div>
      </section>

      {g.tips?.length ? (
        <section>
          <h4 className="mb-1 font-semibold">꼭 알아둘 점</h4>
          <ul className="list-disc space-y-1 pl-5">
            {g.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {g.phone?.length ? (
        <div className="flex flex-wrap gap-2">
          {g.phone.map((p) => (
            <a key={p.label + p.tel} href={`tel:${p.tel}`} className="flex items-center gap-1 rounded-full border bg-white px-3 py-1.5 text-xs">
              <Phone size={12} /> {p.label} {p.tel}
            </a>
          ))}
        </div>
      ) : null}
      <div className="text-[11px] text-muted-foreground">
        출처:{" "}
        {g.sources.map((s, i) => (
          <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="underline">
            {s.label}
            {i < g.sources.length - 1 ? ", " : ""}
          </a>
        ))}
      </div>
    </div>
  );
}

export function GuideSheet({ g, onClose }: { g: Guide | null; onClose: () => void }) {
  if (!g) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end bg-black/40" onClick={onClose}>
      <div className="mx-auto max-h-[88vh] w-full max-w-2xl overflow-auto rounded-t-2xl bg-background p-4 pb-10" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-2">
          <h3 className="text-base font-bold">{g.title}</h3>
          <button aria-label="닫기" onClick={onClose} className="rounded-full p-1 hover:bg-muted">
            <X size={18} />
          </button>
        </div>
        <GuideView g={g} />
      </div>
    </div>
  );
}
