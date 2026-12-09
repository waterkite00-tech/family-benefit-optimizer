"use client";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { GuideView, useGuideResolver } from "@/components/guide-sheet";
import { cn } from "@/lib/utils";

const GROUPS: [string, string[]][] = [
  ["임신 준비·임신 중", ["sejong_preconception", "pregnancy_voucher", "sejong_pregnancy_register", "pregnancy_register", "sejong_postpartum_care", "postpartum_care", "sejong_home_visit", "sejong_high_risk"]],
  ["출산 직후", ["birth_onestop", "sejong_birth_grant", "sejong_breast_pump"]],
  ["직장(휴가·휴직·단축)", ["preg_short_hours", "maternity_leave", "spouse_leave", "parental_leave", "childcare_short_hours"]],
  ["돈·세금", ["newborn_mortgage", "year_end_tax"]],
];

export default function GuidesPage() {
  const r = useGuideResolver();
  const [open, setOpen] = useState<string | null>(null);
  if (!r.ready) return <div className="mt-10 text-center text-sm text-muted-foreground">불러오는 중…</div>;
  const avail = new Map(r.all().map((g) => [g.id, g]));
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">신청 방법·준비 서류</h1>
      <Link href="/perks" className="block rounded-xl border border-primary/30 bg-pink-50 p-3 text-sm text-primary">🎁 보건소 물품·무료 검사·교통 할인 등 무료 혜택 보기 →</Link>
      <p className="text-xs text-muted-foreground">현재 거주지 기준 안내입니다. 항목을 누르면 신청 경로, 순서, 서류 체크리스트가 열립니다. ‘공식 원문 확인’ 표시가 없는 항목은 기관에 한 번 더 확인하세요.</p>
      {GROUPS.map(([name, ids]) => {
        const gs = ids.map((id) => avail.get(id)).filter(Boolean) as NonNullable<ReturnType<typeof avail.get>>[];
        if (!gs.length) return null;
        return (
          <section key={name} className="space-y-2">
            <h2 className="px-1 text-sm font-semibold text-muted-foreground">{name}</h2>
            {gs.map((g) => (
              <Card key={g.id} className="p-0">
                <button className="flex w-full items-center justify-between gap-2 p-4 text-left" onClick={() => setOpen(open === g.id ? null : g.id)}>
                  <div>
                    <div className="text-sm font-semibold">{g.title}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {g.level === "official" ? <Badge tone="green">공식 확인</Badge> : <Badge tone="amber">확인 권장</Badge>}
                      <Badge>서류 {g.docs.length}종</Badge>
                    </div>
                  </div>
                  <ChevronDown size={18} className={cn("shrink-0 transition", open === g.id && "rotate-180")} />
                </button>
                {open === g.id && (
                  <div className="border-t p-4">
                    <GuideView g={g} />
                  </div>
                )}
              </Card>
            ))}
          </section>
        );
      })}
    </div>
  );
}
