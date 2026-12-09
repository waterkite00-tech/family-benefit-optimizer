"use client";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { carryKit, type Perk, type PerkStatus } from "@/lib/perks";

/** "이것만 챙기세요" — 혜택 카드 준비물에서 신분증·산모수첩이 필요한 혜택을 모아 보여준다 */
export function CarryKit({ items, compact }: { items: { k: Perk; s: { status: PerkStatus } }[]; compact?: boolean }) {
  const kit = carryKit(items);
  const total = new Set(kit.flatMap((x) => x.perks.map((p) => p.id))).size;
  if (!total) return null;
  return (
    <Card className="border-emerald-300 bg-emerald-50">
      <div className="mb-1 flex items-center gap-2 text-sm font-bold text-emerald-900">
        <Wallet size={16} /> 외출할 때 꼭 챙기세요
      </div>
      <p className="text-sm">
        <b>신분증 + 산모수첩(또는 임신확인서)</b>만 있으면 받을 수 있는 혜택이 <b>{total}개</b> 있어요.
      </p>
      {kit.map((x) => (
        <div key={x.id} className="mt-2 rounded-xl bg-white/80 p-2.5">
          <div className="text-sm font-semibold">✅ {x.name}</div>
          <div className="text-xs text-muted-foreground">{x.how}</div>
          {!compact && (
            <div className="mt-1 flex flex-wrap gap-1">
              {x.perks.map((p) => (
                <span key={p.id} className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-900">
                  {p.title}
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
      {compact && (
        <Link href="/perks" className="mt-2 block text-xs text-emerald-900 underline">
          어떤 혜택인지 보기 →
        </Link>
      )}
    </Card>
  );
}
