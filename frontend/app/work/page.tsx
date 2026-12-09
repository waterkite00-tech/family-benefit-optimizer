"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Briefcase, Clock } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { workplacePrograms, type Program, type WorkplaceResult } from "@/lib/engine/workplace";
import { defaultProfile } from "@/lib/engine/profile";
import { cn, fmtDate, man, won } from "@/lib/utils";

const ST: Record<Program["status"], [string, string]> = {
  recommended: ["추천", "green"],
  eligible: ["사용 가능", "blue"],
  unknown: ["판단불가", "amber"],
  info: ["참고", "default"],
  ineligible: ["해당 없음", "red"],
};

export default function WorkPage() {
  const [r, setR] = useState<WorkplaceResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      try {
        const [prof, opt] = await Promise.all([api("/profile"), api("/optimize/latest")]);
        const base = defaultProfile();
        const { computed, ...p } = prof;
        setR(workplacePrograms({ ...base, ...p, work: { ...base.work, ...(p.work || {}) } }, opt));
      } catch (e: any) {
        setErr(e.message);
      }
    })();
  }, []);
  if (err) return <Card className="mt-6 text-sm text-red-600">{err}</Card>;
  if (!r) return <div className="mt-10 text-center text-sm text-muted-foreground">불러오는 중…</div>;
  const s = r.summary;
  const sh = r.short_hours;
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">직장 제도 추천</h1>
      <p className="text-xs text-muted-foreground">회사를 다니면서 쓸 수 있는 모성보호·육아 제도를 현재 상태와 일정에 맞춰 점검했습니다. 입사일·임금 등 정보가 없으면 ‘판단불가’로 표시됩니다.</p>

      <div className="grid grid-cols-3 gap-2">
        <Card className="p-3">
          <div className="text-[11px] text-muted-foreground">추천 제도</div>
          <div className="text-xl font-bold">{s.recommended}개</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-muted-foreground">확보 가능 시간</div>
          <div className="text-xl font-bold">{Math.round(s.time_hours).toLocaleString()}h</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-muted-foreground">확인 필요</div>
          <div className="text-xl font-bold">{s.unknown}개</div>
        </Card>
      </div>
      {s.next_action && (
        <Card className="border-primary/30 bg-pink-50">
          <CardTitle>
            <Clock size={16} /> 다음 신청
          </CardTitle>
          <div className="text-sm font-semibold">{s.next_action.title}</div>
          <div className="text-xs">신청 기한 {fmtDate(s.next_action.apply_by)} · {s.next_action.how}</div>
        </Card>
      )}

      {sh.best && (
        <Card>
          <CardTitle>
            <Briefcase size={16} /> 복직 후 단축근무 최적 배분
          </CardTitle>
          <div className="space-y-1 text-sm">
            {sh.best.phases.map((ph, i) => (
              <div key={i} className="flex justify-between rounded-lg bg-muted px-2 py-1">
                <span>
                  {i + 1}단계 · {ph.months}개월
                </span>
                <span>
                  모 주 {ph.mother_hours}h · 부 주 {ph.father_hours}h
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2 text-xs text-muted-foreground">
            단축급여 {won(sh.best.gov_benefit)} · 임금 감소 {won(sh.best.wage_loss)} · 가구 순효과 {won(sh.best.net)}
          </div>
          <div className="mt-3 text-xs font-semibold text-muted-foreground">다른 배분과 비교</div>
          <table className="mt-1 w-full text-xs">
            <tbody>
              {sh.alternatives.map((a, i) => (
                <tr key={i} className={cn("border-t", i === 0 && "font-semibold")}>
                  <td className="py-1">{a.phases.map((ph) => `모${ph.mother_hours}·부${ph.father_hours}h×${ph.months}`).join(" → ")}</td>
                  <td className="text-right">{man(a.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-muted-foreground">주당 최초 10시간 단축분은 통상임금 100%(상한), 나머지는 80%(상한)가 지급되므로 두 사람이 나눠 쓰면 손실이 줄어듭니다. 상한액·기간은 개정 기준 확인 필요.</p>
        </Card>
      )}

      {r.programs.map((x) => (
        <Card key={x.key}>
          <div className="flex items-start justify-between gap-2">
            <div className="text-sm font-semibold">{x.title}</div>
            <Badge tone={ST[x.status][1]}>{ST[x.status][0]}</Badge>
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            <Badge>{x.who}</Badge>
            {x.period && (
              <Badge>
                {fmtDate(x.period.from)} ~ {fmtDate(x.period.to)}
              </Badge>
            )}
            {x.time_hours ? <Badge tone="blue">시간 {Math.round(x.time_hours).toLocaleString()}h 확보</Badge> : null}
            {x.wage_effect === 0 && <Badge tone="green">임금 유지</Badge>}
            {x.gov_benefit ? <Badge tone="green">급여 {man(x.gov_benefit)}</Badge> : null}
            {x.wage_effect != null && x.wage_effect < 0 && <Badge tone="red">임금 {man(x.wage_effect)}</Badge>}
            {x.wage_effect != null && x.wage_effect > 0 && <Badge tone="green">{man(x.wage_effect)}</Badge>}
            {x.apply_by && <Badge tone="amber">신청 {fmtDate(x.apply_by)}까지</Badge>}
            {x.verify && <Badge tone="violet">공식 기준 확인</Badge>}
          </div>
          {x.reasons.map((t, i) => (
            <p key={i} className="mt-1 text-xs text-muted-foreground">
              · {t}
            </p>
          ))}
          {x.how && <p className="mt-1 text-xs">{x.how}</p>}
          {x.basis && <p className="mt-0.5 text-[11px] text-muted-foreground">근거: {x.basis}</p>}
        </Card>
      ))}
      <Link href="/settings" className="block text-center text-xs text-primary">
        입사일·근무시간·회사 제도 입력/수정 →
      </Link>
      <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
        법정 기준은 개정될 수 있으며, 실제 사용 가능 여부는 회사 규정·근로계약과 고용24 안내로 확인하세요. 회사가 법정 제도 사용을 거부하거나 불이익을 주면 고용노동부(국번 없이 1350)에 상담할 수 있습니다.
      </p>
    </div>
  );
}
