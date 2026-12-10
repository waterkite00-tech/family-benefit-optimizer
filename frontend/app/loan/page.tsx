"use client";
import { useEffect, useState } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { NEWBORN_LOAN as L, loanChecks, refinance } from "@/lib/loan";
import { cn } from "@/lib/utils";

const won = (v: number) => `${v < 0 ? "-" : ""}${Math.abs(Math.round(v)).toLocaleString()}원`;
const ICON = { ok: "✅", fail: "❌", unknown: "❔" } as const;

function Num({ label, value, set, step, hint }: { label: string; value: number | null; set: (v: number | null) => void; step?: string; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <Input type="number" inputMode="decimal" step={step} value={value ?? ""} onChange={(e) => set(e.target.value === "" ? null : Number(e.target.value))} />
    </Field>
  );
}

export default function LoanPage() {
  const [p, setP] = useState<any>(null);
  const [bal, setBal] = useState<number | null>(null);
  const [cur, setCur] = useState<number | null>(null);
  const [years, setYears] = useState<number | null>(25);
  const [special, setSpecial] = useState<number | null>(null);
  const [sYears, setSYears] = useState<number | null>(L.specialYears);
  const [fee, setFee] = useState<number | null>(0);
  const [post, setPost] = useState<number | null>(null);
  useEffect(() => {
    api("/profile").then((x: any) => {
      setP(x);
      setBal(x.mortgage_balance);
      setCur(x.mortgage_rate_pct);
    });
  }, []);
  if (!p) return <div className="mt-10 text-center text-sm text-muted-foreground">불러오는 중…</div>;
  const checks = loanChecks({ ...p, annual_income: p.computed.annual_income, birth_date: p.computed.birth_date, today: p.computed.today });
  const ready = !!(bal && cur && years && special != null && sYears);
  const r = ready ? refinance({ balance: bal!, currentRate: cur!, remainingYears: years!, specialRate: special!, specialYears: sYears!, feePct: fee ?? 0, postRate: post }) : null;
  const worth = !!r && r.specialSave > 0;
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">주담대 금리 낮추기 계산기</h1>
      <p className="text-xs text-muted-foreground">
        신생아 특례 대환은 <b>원금이 아니라 이자</b>를 줄여줍니다. 특례금리는 연 {L.rateMin}~{L.rateMax}%(소득·만기별)라서, 기금e든든에서 확인한 내 금리를 넣어야 정확합니다. (주택도시기금 공식 안내, {L.checked} 확인)
      </p>

      <Card>
        <CardTitle>1. 자격 확인</CardTitle>
        <ul className="space-y-1.5 text-sm">
          {checks.map((c) => (
            <li key={c.label} className="flex gap-2">
              <span>{ICON[c.status]}</span>
              <span>
                {c.label}
                {c.note && <span className="block text-xs text-muted-foreground">{c.note}</span>}
              </span>
            </li>
          ))}
        </ul>
        {checks.some((c) => c.status === "fail") && <p className="mt-2 text-xs font-semibold text-red-600">❌ 항목이 있으면 대환이 어렵습니다. 아래 계산은 참고용입니다.</p>}
      </Card>

      <Card>
        <CardTitle>2. 내 대출 정보</CardTitle>
        <div className="grid grid-cols-2 gap-3">
          <Num label="대출 잔액(원)" value={bal} set={setBal} />
          <Num label="지금 금리(%)" value={cur} set={setCur} step="0.01" />
          <Num label="남은 기간(년)" value={years} set={setYears} />
          <Num label="중도상환수수료(%)" value={fee} set={setFee} step="0.1" hint="기존 은행에 확인. 보통 3년 지나면 0" />
        </div>
      </Card>

      <Card>
        <CardTitle>3. 특례금리 (기금e든든에서 확인한 값)</CardTitle>
        <div className="grid grid-cols-2 gap-3">
          <Num label="특례금리(%)" value={special} set={setSpecial} step="0.01" hint={`${L.rateMin}~${L.rateMax}% 범위`} />
          <Num label="특례 적용(년)" value={sYears} set={setSYears} hint="기본 5년, 추가 출산 1명당 +5년" />
          <Num label="특례 끝난 뒤 금리(%)" value={post} set={setPost} step="0.01" hint="모르면 비워 두세요" />
        </div>
        <a href="https://enhuf.molit.go.kr/" target="_blank" rel="noreferrer" className="mt-2 block text-xs text-primary underline">
          기금e든든에서 자격 자가진단·예상 금리 확인 →
        </a>
      </Card>

      {!ready && <p className="text-center text-sm text-muted-foreground">잔액·지금 금리·남은 기간·특례금리를 넣으면 이득을 계산합니다.</p>}
      {r && (
        <Card className={cn(worth ? "border-emerald-300 bg-emerald-50" : "border-red-200 bg-red-50")}>
          <CardTitle>{worth ? "✅ 갈아타면 이득" : "❌ 갈아탈 이득이 없음"}</CardTitle>
          <dl className="grid grid-cols-2 gap-y-1 text-sm">
            <dt>월 상환액 감소</dt>
            <dd className="text-right font-semibold">{won(r.monthlySave)}</dd>
            <dt>특례 {Math.round(r.months / 12)}년간 이자 절감(수수료 차감)</dt>
            <dd className="text-right font-semibold">{won(r.specialSave)}</dd>
            {r.fee > 0 && (
              <>
                <dt>중도상환수수료</dt>
                <dd className="text-right">
                  {won(r.fee)}
                  {r.breakEvenMonths != null && ` (${r.breakEvenMonths}개월이면 회수)`}
                </dd>
              </>
            )}
            {r.lifetimeSave != null && (
              <>
                <dt>남은 기간 전체 이자 차이</dt>
                <dd className="text-right">{won(r.lifetimeSave)}</dd>
              </>
            )}
          </dl>
          {r.notRefinanced > 0 && <p className="mt-2 text-xs">한도 4억을 넘는 {won(r.notRefinanced)}은 기존 대출로 남습니다.</p>}
          <p className="mt-2 text-xs text-muted-foreground">
            {r.lifetimeSave == null ? "특례가 끝나면 금리가 오릅니다. 끝난 뒤 금리를 넣으면 전체 기간 손익도 계산해요. " : ""}
            특례가 끝날 무렵 다른 대출로 다시 갈아타는 선택지도 있어요. 최종 금리·한도는 수탁은행 심사로 정해집니다.
          </p>
        </Card>
      )}

      <Card>
        <CardTitle>이득을 키우는 방법</CardTitle>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>우대금리(합산 최대 0.5%p): 청약저축 5년 이상 0.3~0.5%p, 추가 출산 1명당 0.2%p, 미성년 자녀 1명당 0.1%p 등</li>
          <li>만기가 짧을수록 금리가 낮아요. 월 상환 여력이 있으면 짧은 만기와 비교해 보세요.</li>
          <li>출생 후 2년 안에만 신청할 수 있어요. 출생신고 직후 자가진단부터 하세요.</li>
          <li>육아휴직으로 소득이 줄면 소득 구간이 낮아질 수 있어요. 어느 해 소득을 보는지 은행에 확인하세요.</li>
        </ul>
        <p className="mt-2 text-[11px] text-muted-foreground">주택도시보증공사 1566-9009</p>
      </Card>
    </div>
  );
}
