"use client";
import { useState } from "react";
import { BadgeCheck, MapPin, Phone } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { GuideSheet } from "@/components/guide-sheet";
import { guideById, type Guide } from "@/lib/guides";
import { PERK_STATUS_LABEL, perkStatus, type Perk, type PerkStatus } from "@/lib/perks";
import { TONE, usePerks } from "@/components/use-perks";
import { CarryKit } from "@/components/carry-kit";
import { cn, fmtDate } from "@/lib/utils";

export default function PerksPage() {
  const list = usePerks();
  const [filter, setFilter] = useState<string>("all");
  const [guide, setGuide] = useState<Guide | null>(null);
  if (!list) return <div className="mt-10 text-center text-sm text-muted-foreground">불러오는 중…</div>;
  const cats = ["all", ...new Set(list.map((x) => x.k.cat))];
  const shown = list.filter((x) => filter === "all" || x.k.cat === filter);
  const nowCount = list.filter((x) => x.s.status === "now" || x.s.status === "always").length;
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">무료·생활 혜택</h1>
      <p className="text-xs text-muted-foreground">
        보건소 물품, 무료 검사, 교통·주차 할인처럼 직접 받으러 가야 하는 혜택입니다. 지금 받을 수 있는 혜택 <b>{nowCount}개</b>. 임신 주수에 맞춰 상태가 바뀝니다.
      </p>
      <CarryKit items={list} />
      <div className="flex gap-1 overflow-x-auto pb-1">
        {cats.map((c) => (
          <button key={c} onClick={() => setFilter(c)} className={cn("whitespace-nowrap rounded-full px-3 py-1 text-xs", filter === c ? "bg-foreground text-white" : "bg-muted")}>
            {c === "all" ? "전체" : c}
          </button>
        ))}
      </div>
      {shown.map(({ k, s }) => (
        <PerkCard key={k.id} k={k} s={s} onGuide={k.guide_id ? () => setGuide(guideById(k.guide_id!)) : undefined} />
      ))}
      <GuideSheet g={guide} onClose={() => setGuide(null)} />
      <p className="px-1 text-[11px] text-muted-foreground">‘공식 확인’이 없는 항목은 언론·안내 요약입니다. 매장·교통 혜택은 업체 사정으로 바뀔 수 있으니 이용 전에 확인하세요.</p>
    </div>
  );
}

function PerkCard({ k, s, onGuide }: { k: Perk; s: ReturnType<typeof perkStatus>; onGuide?: () => void }) {
  return (
    <Card className={cn(s.status === "passed" && "opacity-60")}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] text-muted-foreground">{k.cat}</div>
          <div className="text-sm font-semibold">{k.title}</div>
        </div>
        <Badge tone={TONE[s.status]}>{PERK_STATUS_LABEL[s.status]}</Badge>
      </div>
      <p className="mt-1 text-sm">🎁 {k.value}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        ⏰ {k.window.note}
        {s.from && s.status !== "now" && ` · ${fmtDate(s.from)}부터`}
        {s.to && s.status === "now" && ` · ${fmtDate(s.to)}까지`}
      </p>
      {k.condition && <p className="mt-1 text-xs text-amber-800">조건: {k.condition}</p>}
      <p className="mt-1 text-xs">📍 {k.how}</p>
      {k.where && (
        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
          <MapPin size={11} /> {k.where}
        </p>
      )}
      {k.docs?.length ? <p className="mt-1 text-xs">📄 준비: {k.docs.join(", ")}</p> : null}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {k.level === "official" ? (
          <Badge tone="green">
            <BadgeCheck size={11} className="mr-0.5" /> 공식 확인 {fmtDate(k.checked)}
          </Badge>
        ) : (
          <Badge tone="amber">언론·안내 기준 · 이용 전 확인</Badge>
        )}
        {k.phone && (
          <a href={`tel:${k.phone.tel}`} className="inline-flex items-center gap-1 rounded-full border bg-white px-2 py-0.5 text-[11px]">
            <Phone size={10} /> {k.phone.tel}
          </a>
        )}
        {onGuide && (
          <button onClick={onGuide} className="rounded-full bg-primary px-2 py-0.5 text-[11px] text-white">
            신청 방법·서류
          </button>
        )}
        <a href={k.source.url} target="_blank" rel="noreferrer" className="text-[11px] text-sky-700 underline">
          출처
        </a>
      </div>
    </Card>
  );
}
