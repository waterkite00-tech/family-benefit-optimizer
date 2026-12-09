"use client";
import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api, post } from "@/lib/api";

export function PremiumCard({ onChange }: { onChange?: () => void }) {
  const [price, setPrice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    api("/premium/products").then((r) => setPrice(r.products?.[0]?.displayPrice ?? null)).catch(() => {});
  }, []);
  const act = async (path: string) => {
    setBusy(true);
    setMsg("");
    try {
      const r = await post(path);
      setMsg(r.status === "pending" ? "승인 대기 중입니다." : r.status === "cancelled" ? "구매가 취소되었습니다." : r.premium === false ? "복원할 구매 내역이 없습니다." : "프리미엄이 활성화되었습니다.");
      onChange?.();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="border-primary/30 bg-pink-50">
      <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Lock size={16} /> 프리미엄 기능
      </div>
      <ul className="mb-3 list-disc pl-5 text-xs text-muted-foreground">
        <li>후보 지역별 전입 시기·유지 기간 전수 탐색과 순혜택 비교</li>
        <li>지역별 전입 마감일·요건 충족 가능 여부</li>
        <li>육아휴직(6+6) 조합 대안 비교</li>
      </ul>
      <p className="mb-3 text-xs">무료 버전에서는 현 거주지 기준 혜택, 일자별 체크리스트, 산모 상태 관리, 홈 화면 위젯을 모두 사용할 수 있습니다.</p>
      <div className="flex gap-2">
        <Button className="flex-1" disabled={busy} onClick={() => act("/premium/purchase")}>
          {price ? `${price} 평생 이용` : "프리미엄 구매"}
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => act("/premium/restore")}>
          구매 복원
        </Button>
      </div>
      {msg && <p className="mt-2 text-xs">{msg}</p>}
    </Card>
  );
}
