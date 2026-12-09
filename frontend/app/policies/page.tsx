"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge, dataTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { api, patch } from "@/lib/api";
import { man } from "@/lib/utils";

function benefitText(b: any): string {
  if (b.kind === "calculator") return "별도 계산(휴직·대출)";
  if (b.kind === "info") return "금액 미정량";
  if (b.amount_by_order) return Object.entries(b.amount_by_order).map(([k, v]) => `${k === "3+" ? "셋째+" : k + "째"} ${man(v as number)}`).join(" / ");
  if (b.installments) return `분할 ${b.installments.length}회 총 ${man(b.installments.reduce((s: number, i: any) => s + i.amount, 0))}`;
  if (b.tiers) return b.tiers.map((t: any) => `${t.from_month}~${t.to_month}개월 월 ${man(t.amount)}`).join(", ");
  if (b.kind === "monthly") return `월 ${man(b.amount)} (${b.start_month}~${b.end_month}개월)`;
  return b.amount != null ? man(b.amount) : "금액 미확인";
}
function residencyText(r: any, local: boolean): string {
  if (!local) return "국가 정책(거주지 무관)";
  if (r.min_months_before_anchor == null) return "거주요건 미확인 → 판단불가";
  const a = { birth: "출생일", pregnancy: "임신확인일", application: "신청일" }[r.anchor as string] || "?";
  const who = { mother: "모", either: "부모 중 1인", both: "부모 모두" }[r.who as string] || "?";
  return `${a} 기준 ${r.min_months_before_anchor}개월 이상(${who})${r.post_fulfillment_allowed ? ` · 사후충족 ${r.post_fulfillment_deadline_months}개월` : ""}${r.stop_on_move ? " · 전출 시 중단" : ""}${r.clawback_if_moved_within_months ? ` · ${r.clawback_if_moved_within_months}개월 내 전출 환수` : ""}`;
}

export default function PoliciesPage() {
  const [list, setList] = useState<any[]>([]);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const load = () => api(`/policies?${status ? `status=${status}&` : ""}${q ? `q=${encodeURIComponent(q)}` : ""}`).then(setList);
  useEffect(() => {
    load();
  }, [status]);

  const toggleInclude = async (p: any) => {
    await patch(`/policies/${p.id}`, { include_in_optimization: !p.include_in_optimization });
    load();
  };
  const verify = async (p: any) => {
    await patch(`/policies/${p.id}`, { data_status: "VERIFIED" });
    load();
  };

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">정책 목록</h1>
      <div className="flex gap-2">
        <Input placeholder="정책명 검색" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()} />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
          <option value="">전체 상태</option>
          <option value="VERIFIED">검증됨</option>
          <option value="SAMPLE_UNVERIFIED">샘플</option>
          <option value="TEST_FICTIONAL">테스트 가상</option>
          <option value="COLLECTED_NEEDS_REVIEW">검토 필요</option>
        </Select>
      </div>
      {list.map((p) => (
        <Card key={p.id}>
          <div className="flex items-start justify-between gap-2">
            <div className="text-sm font-semibold">{p.title}</div>
            <Badge tone={dataTone(p.data_status)}>{p.data_status_label}</Badge>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {p.level} · {p.region_name} {p.provider && `· ${p.provider}`}
          </div>
          <div className="mt-2 text-sm">{benefitText(p.benefit)}</div>
          <div className="mt-1 text-xs">{residencyText(p.residency, !!p.region_code)}</div>
          {p.notes && <div className="mt-1 text-xs text-muted-foreground">{p.notes}</div>}
          {p.amount_candidates?.length > 0 && <div className="mt-1 text-xs text-amber-700">원문 금액 후보: {p.amount_candidates.map(man).join(", ")}</div>}
          {p.raw_extracted?.evidence && Object.keys(p.raw_extracted.evidence).length > 0 && (
            <details className="mt-1 text-xs">
              <summary className="cursor-pointer text-sky-700">원문 추출 근거</summary>
              {Object.entries(p.raw_extracted.evidence).map(([k, v]: any) => (
                <p key={k} className="mt-1">
                  <b>{k}</b>: {v}
                </p>
              ))}
            </details>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant={p.include_in_optimization ? "default" : "outline"} onClick={() => toggleInclude(p)}>
              {p.include_in_optimization ? "최적화 포함" : "최적화 제외"}
            </Button>
            {p.data_status !== "VERIFIED" && p.data_status !== "TEST_FICTIONAL" && (
              <Button size="sm" variant="outline" onClick={() => verify(p)}>
                원문 확인 완료
              </Button>
            )}
            {p.source_url && (
              <a href={p.source_url} target="_blank" rel="noreferrer" className="self-center text-xs text-sky-700 underline">
                출처
              </a>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
