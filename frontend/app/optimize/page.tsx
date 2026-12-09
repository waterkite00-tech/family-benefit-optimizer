"use client";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, dataTone, statusTone } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";
import { api, post } from "@/lib/api";
import { PremiumCard } from "@/components/premium";
import { MODE_LABEL, STATUS_LABEL, cn, fmtDate, man, won } from "@/lib/utils";

// 참조 팔레트(검증된 범주 순서) — 순서 고정, 순환 금지. 6개 초과 범주는 '기타'로 합친다.
const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"];
const CAT_LABEL: Record<string, string> = {
  parent_allowance: "부모급여·양육수당",
  child_allowance: "아동수당",
  birth_grant: "출산지원금",
  pregnancy_medical: "임신·출산 진료비",
  postpartum_care: "산후조리",
  housing: "주거·대출",
  tax: "세액공제",
  비용: "비용(이사·주거)",
  환수: "환수",
};
const axisTick = { fontSize: 11, fill: "#666666" };
const manTick = (v: number) => `${Math.round(v / 10000).toLocaleString("ko-KR")}만`;

function YearlyChart({ rows }: { rows: any[] }) {
  // 양수 범주를 합계 순으로 정렬해 상위 5개 + 기타. 음수(비용·환수)는 별도 표시하지 않고 표에서 확인.
  const totals: Record<string, number> = {};
  rows.forEach((r) => Object.entries(r).forEach(([k, v]) => k !== "year" && (v as number) > 0 && (totals[k] = (totals[k] || 0) + (v as number))));
  const order = Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const keep = order.slice(0, 5);
  const keys = order.length > 5 ? [...keep, "기타"] : keep;
  const data = rows.map((r) => {
    const o: any = { year: String(r.year) };
    for (const k of keep) o[k] = Math.max(r[k] || 0, 0);
    if (order.length > 5) o["기타"] = order.slice(5).reduce((s, k) => s + Math.max(r[k] || 0, 0), 0);
    return o;
  });
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#eeeeee" />
        <XAxis dataKey="year" tick={axisTick} tickLine={false} axisLine={{ stroke: "#dddddd" }} />
        <YAxis tick={axisTick} tickFormatter={manTick} width={48} tickLine={false} axisLine={false} />
        <Tooltip formatter={(v: number, n: string) => [won(v), CAT_LABEL[n] || n]} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
        <Legend formatter={(v) => <span style={{ color: "#191919", fontSize: 11 }}>{CAT_LABEL[v] || v}</span>} iconSize={8} />
        {keys.map((k, i) => (
          <Bar key={k} isAnimationActive={false} dataKey={k} stackId="a" fill={k === "기타" ? "#9c9c9c" : SERIES[i]} stroke="#ffffff" strokeWidth={2} radius={i === keys.length - 1 ? [4, 4, 0, 0] : 0} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

function StayCurve({ curve }: { curve: any }) {
  const data = curve.points.map((p: any) => ({ label: p.stay_months == null ? "영구" : `${p.stay_months}`, npv: p.npv, move: p.move_date }));
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#eeeeee" />
        <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: "#dddddd" }} />
        <YAxis tick={axisTick} tickFormatter={manTick} width={48} tickLine={false} axisLine={false} />
        <Tooltip formatter={(v: number) => [won(v), "순혜택(현재가치)"]} labelFormatter={(l) => (l === "영구" ? "영구 이주" : `출생 후 ${l}개월에 복귀`)} />
        <ReferenceLine y={curve.baseline_npv} stroke="#9c9c9c" strokeDasharray="4 4" label={{ value: "현 거주 유지", fontSize: 10, fill: "#666666", position: "insideTopLeft" }} />
        <Line isAnimationActive={false} type="monotone" dataKey="npv" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4, fill: SERIES[0], stroke: "#ffffff", strokeWidth: 2 }} activeDot={{ r: 6 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export default function OptimizePage() {
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(0);
  const [curveRegion, setCurveRegion] = useState<string>("");
  const [showTable, setShowTable] = useState(false);

  useEffect(() => {
    api("/optimize/latest").then((r) => r && setRes(r));
  }, []);
  const run = async () => {
    setBusy(true);
    try {
      setRes(await post("/optimize"));
      setSel(0);
    } finally {
      setBusy(false);
    }
  };
  const detailed = useMemo(() => (res ? [...res.top.filter((s: any) => s.policies), res.baseline] : []), [res]);
  const s = detailed[sel];
  const curve = res?.stay_curves?.find((c: any) => c.region_code === (curveRegion || res.top[0]?.region_code)) || res?.stay_curves?.[0];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">혜택 최적화</h1>
        <Button onClick={run} disabled={busy}>
          {busy ? "계산 중…" : "최적화 실행"}
        </Button>
      </div>
      {!res && <Card className="text-sm text-muted-foreground">설정에서 가구 정보·후보 지역을 입력한 뒤 최적화를 실행하세요.</Card>}
      {res && (
        <>
          {res.stale && <Badge tone="amber">프로필이 변경되었습니다 — 다시 실행하세요</Badge>}
          {res.locked && <PremiumCard onChange={run} />}
          {res.scenario_count === 1 && !res.locked && (
            <Card className="text-xs text-muted-foreground">
              현재 거주지 기준으로 계산했습니다. 이사를 고려 중이라면 설정 → 후보 지역에 실제로 살 수 있는 지역을 추가하세요. 베타에서는 국가 정책과 세종시 정책만 검증되어 있어 다른 지역 지원금은 아직 계산에 포함되지 않습니다.
            </Card>
          )}
          <Card className="bg-gradient-to-br from-emerald-50 to-white">
            <CardTitle>추천 조합(거주 + 육아휴직)</CardTitle>
            <div className="text-2xl font-bold">{man(res.combined.total_net)}</div>
            <div className="text-xs text-muted-foreground">
              거주 시나리오 순혜택 {man(res.combined.residence_npv)} + 휴직 순효과 {man(res.combined.leave_net)} · 정부지원 총액 {man(res.combined.total_gov_benefit)}
            </div>
            <div className="mt-1 text-[11px] text-muted-foreground">
              출산 기준일 {fmtDate(res.birth_date)}({res.birth_date_basis}) · 분석 종료 {fmtDate(res.horizon_end)} · 시나리오 {res.scenario_count.toLocaleString()}개 전수 탐색
            </div>
          </Card>

          <Card>
            <CardTitle>상위 시나리오</CardTitle>
            <div className="space-y-2">
              {detailed.map((x: any, i: number) => (
                <button key={x.key} onClick={() => setSel(i)} className={cn("w-full rounded-xl border p-3 text-left", sel === i ? "border-primary bg-pink-50" : "bg-white")}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {x.mode === "baseline" ? "현 거주 유지(기준)" : x.region_name}
                    </span>
                    <span className="text-sm font-bold">{man(x.npv)}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {MODE_LABEL[x.mode]}
                    {x.move_date && ` · 전입 ${fmtDate(x.move_date)}`}
                    {x.mode !== "baseline" && (x.return_date ? ` · 복귀 ${fmtDate(x.return_date)}` : " · 영구 이주")}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {x.mode !== "baseline" && <Badge tone={x.delta_vs_baseline > 0 ? "green" : "red"}>기준 대비 {x.delta_vs_baseline > 0 ? "+" : ""}{man(x.delta_vs_baseline)}</Badge>}
                    {x.cost_total > 0 && <Badge>비용 {man(x.cost_total)}</Badge>}
                    {x.unknown_count > 0 && <Badge tone="amber">판단불가 {x.unknown_count}</Badge>}
                    {x.risks.length > 0 && <Badge tone="red">위험 {x.risks.length}</Badge>}
                  </div>
                </button>
              ))}
            </div>
          </Card>

          {s && (
            <>
              <Card>
                <CardTitle>연도별 수령액 — {s.mode === "baseline" ? "현 거주 유지" : s.region_name}</CardTitle>
                <YearlyChart rows={s.yearly} />
                <button className="mt-1 text-xs text-sky-700 underline" onClick={() => setShowTable((v) => !v)}>
                  {showTable ? "표 닫기" : "표로 보기"}
                </button>
                {showTable && (
                  <div className="mt-2 max-h-72 overflow-auto text-xs">
                    <table className="w-full">
                      <thead className="sticky top-0 bg-white text-left text-muted-foreground">
                        <tr>
                          <th className="py-1">일자</th>
                          <th>항목</th>
                          <th className="text-right">금액</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.events.map((e: any, i: number) => (
                          <tr key={i} className="border-t">
                            <td className="py-1 pr-2">{fmtDate(e.date)}</td>
                            <td className="pr-2">
                              {e.title} {e.note && <span className="text-muted-foreground">({e.note})</span>}
                            </td>
                            <td className={cn("text-right", e.amount < 0 && "text-red-600")}>{won(e.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {s.risks.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-red-700">
                    {s.risks.map((r: string) => (
                      <li key={r}>⚠ {r}</li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card>
                <CardTitle>정책별 판정 근거</CardTitle>
                <div className="space-y-2">
                  {s.policies
                    .filter((p: any) => p.status !== "separate")
                    .sort((a: any, b: any) => b.total_value - a.total_value)
                    .map((p: any) => (
                      <div key={p.policy_id} className="rounded-xl border bg-white p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-sm font-medium">{p.title}</div>
                          <div className="shrink-0 text-sm font-semibold">{p.status === "eligible" ? man(p.total_value) : ""}</div>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Badge tone={statusTone(p.status)}>{STATUS_LABEL[p.status] || p.status}</Badge>
                          <Badge>{p.level} · {p.region_name}</Badge>
                          <Badge tone={dataTone(p.data_status)}>{p.data_status === "TEST_FICTIONAL" ? "테스트 가상" : p.data_status === "SAMPLE_UNVERIFIED" ? "샘플·확인필요" : p.data_status === "VERIFIED" ? "검증됨" : "검토필요"}</Badge>
                        </div>
                        {[...p.reasons, ...p.notes].map((t: string, i: number) => (
                          <p key={i} className="mt-1 text-xs text-muted-foreground">
                            · {t}
                          </p>
                        ))}
                        {p.lost_amount > 0 && <p className="mt-1 text-xs text-red-600">전출로 미수령 {won(p.lost_amount)}</p>}
                      </div>
                    ))}
                </div>
              </Card>
            </>
          )}

          {curve && (
            <Card>
              <CardTitle>유지 기간별 순혜택(전입 후 언제까지 살 수 있는지에 따라)</CardTitle>
              <Select value={curve.region_code} onChange={(e) => setCurveRegion(e.target.value)} className="mb-2">
                {res.stay_curves.map((c: any) => (
                  <option key={c.region_code} value={c.region_code}>
                    {c.region_name}
                    {c.max_stay_months != null ? ` (최대 ${c.max_stay_months}개월)` : ""}
                  </option>
                ))}
              </Select>
              <StayCurve curve={curve} />
              <p className="text-center text-[11px] text-muted-foreground">가로축: 출생 후 유지 개월(복귀 시점) · 점선: 현 거주 유지</p>
              <p className="text-[11px] text-muted-foreground">각 점은 해당 유지 기간에서 가장 유리한 전입일 기준입니다. 분할금·월 지급은 전출 시 중단되고, 환수 기간 내 전출은 기지급액이 차감됩니다.</p>
            </Card>
          )}

          <Card>
            <CardTitle>지역별 요건 충족 가능 여부(전입 마감일)</CardTitle>
            <div className="space-y-2">
              {res.feasibility.map((f: any, i: number) => (
                <div key={i} className="rounded-xl border bg-white p-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium">
                      <span className="text-muted-foreground">{f.candidate_region_name} 전입 시 · </span>
                      {f.title}
                    </span>
                    <Badge tone={statusTone(f.status)}>{STATUS_LABEL[f.status]}</Badge>
                  </div>
                  {f.latest_move_in && (
                    <p className="mt-1">
                      전입 마감 <b>{fmtDate(f.latest_move_in)}</b> · {f.basis} · 대상 {f.who}
                    </p>
                  )}
                  {f.hold_until && <p className="text-muted-foreground">전액 수령 위해 {fmtDate(f.hold_until)}까지 유지 필요</p>}
                  {f.reason && <p className="text-red-600">{f.reason}</p>}
                </div>
              ))}
            </div>
          </Card>

          {res.leave?.best ? (
            <Card>
              <CardTitle>육아휴직 계획</CardTitle>
              <div className="text-sm">
                모 {res.leave.best.mother_months}개월 · 부 {res.leave.best.father_months}개월
                {res.leave.best.father_months > 0 && ` (생후 ${res.leave.best.father_start_month}개월 시작)`}
                {res.leave.best.six_plus_six && <Badge tone="green" className="ml-1">6+6 적용</Badge>}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                고용보험 급여 {won(res.leave.best.gov_benefit)} · 임금 미수령 {won(res.leave.best.wage_foregone)} · 순효과 {won(res.leave.best.net)}
              </div>
              <div className="mt-2 text-xs font-semibold text-muted-foreground">대안</div>
              <ul className="text-xs">
                {res.leave.alternatives.slice(1, 6).map((a: any, i: number) => (
                  <li key={i} className="flex justify-between border-t py-1">
                    <span>
                      모 {a.mother_months} · 부 {a.father_months}
                      {a.six_plus_six ? " · 6+6" : ""}
                    </span>
                    <span>{won(a.net)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <Card className="text-sm text-amber-700">육아휴직: {res.leave?.status_note}</Card>
          )}

          {res.duplicates_removed.length > 0 && (
            <Card className="text-xs">
              <CardTitle>중복 제거</CardTitle>
              {res.duplicates_removed.map((d: any, i: number) => (
                <p key={i}>
                  ‘{d.dropped}’ → ‘{d.kept}’와 동일 정책으로 판단(키 {d.dedupe_key})
                </p>
              ))}
            </Card>
          )}
          <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">{res.disclaimer}</p>
        </>
      )}
    </div>
  );
}
