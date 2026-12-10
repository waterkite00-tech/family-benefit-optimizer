"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Toggle } from "@/components/ui/input";
import { DEVICE_MODE, api, post, put } from "@/lib/api";
import { PremiumCard } from "@/components/premium";
import { BackupCard } from "@/components/backup-card";
import { fmtDate } from "@/lib/utils";
import { withBase } from "@/lib/base";

const num = (v: string) => (v === "" ? null : Number(v));

function NumField({ label, value, onChange, hint, step }: { label: string; value: number | null; onChange: (v: number | null) => void; hint?: string; step?: string }) {
  return (
    <Field label={label} hint={hint}>
      <Input type="number" inputMode="numeric" step={step} value={value ?? ""} onChange={(e) => onChange(num(e.target.value))} />
    </Field>
  );
}

export default function SettingsPage() {
  const [p, setP] = useState<any>(null);
  const [regions, setRegions] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [found, setFound] = useState<any[]>([]);
  const [st, setSt] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [url, setUrl] = useState("");

  const load = async () => {
    const [prof, regs, status] = await Promise.all([api("/profile"), api("/regions?limit=500"), api("/status")]);
    setP(prof);
    setRegions(Object.fromEntries(regs.map((r: any) => [r.code, r.full_name])));
    setSt(status);
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (!q) return setFound([]);
    const t = setTimeout(() => api(`/regions?q=${encodeURIComponent(q)}&limit=20`).then(setFound), 250);
    return () => clearTimeout(t);
  }, [q]);
  if (!p) return <div className="mt-10 text-center text-sm text-muted-foreground">불러오는 중…</div>;

  const set = (k: string, v: any) => setP((x: any) => ({ ...x, [k]: v }));
  const setWork = (k: string, v: any) => setP((x: any) => ({ ...x, work: { ...(x.work || {}), [k]: v } }));
  const setLeave = (k: string, v: any) => setP((x: any) => ({ ...x, leave: { ...x.leave, [k]: v } }));
  const setCand = (i: number, k: string, v: any) =>
    setP((x: any) => ({ ...x, candidate_regions: x.candidate_regions.map((c: any, j: number) => (j === i ? { ...c, [k]: v } : c)) }));

  const save = async () => {
    const { computed, ...body } = p;
    await put("/profile", body);
    setMsg("저장됨");
    setTimeout(() => setMsg(""), 2000);
    load();
  };
  const collect = async (src: string) => {
    await post(`/collect/${src}${src === "web" ? `?url=${encodeURIComponent(url)}` : ""}`);
    setTimeout(load, 1500);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">설정</h1>
        <div className="flex items-center gap-2">
          {msg && <span className="text-xs text-emerald-700">{msg}</span>}
          <Button onClick={save}>저장</Button>
        </div>
      </div>

      <Card>
        <CardTitle>가구 기본 정보</CardTitle>
        <div className="grid grid-cols-2 gap-3">
          <Field label="현재 거주지">
            <Select value={p.current_region_code} onChange={(e) => set("current_region_code", e.target.value)}>
              {Object.entries(regions).map(([c, n]) => (
                <option key={c} value={c}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="현 거주지 전입일" hint="미입력 시 거주기간 요건은 판단불가">
            <Input type="date" value={p.current_residence_since || ""} onChange={(e) => set("current_residence_since", e.target.value || null)} />
          </Field>
          <Field label="혼인 여부">
            <Select value={p.married ? "1" : "0"} onChange={(e) => set("married", e.target.value === "1")}>
              <option value="1">기혼</option>
              <option value="0">미혼·한부모</option>
            </Select>
          </Field>
          <Field label="근로 형태">
            <Select value={p.employment} onChange={(e) => set("employment", e.target.value)}>
              <option value="dual">맞벌이</option>
              <option value="single">외벌이</option>
              <option value="none">무직</option>
            </Select>
          </Field>
          <NumField label="출산 순위" value={p.birth_order} onChange={(v) => set("birth_order", v ?? 1)} />
          <Field label="분석 기준일" hint="비우면 오늘(Asia/Seoul)">
            <Input type="date" value={p.analysis_date || ""} onChange={(e) => set("analysis_date", e.target.value || null)} />
          </Field>
          <NumField label="분석기간(자녀 만 나이)" value={p.horizon_child_age_years} onChange={(v) => set("horizon_child_age_years", Math.min(Math.max(v ?? 18, 1), 18))} />
          <NumField label="할인율(연 %)" value={p.discount_rate_pct} step="0.1" onChange={(v) => set("discount_rate_pct", v ?? 0)} hint="미래 수령액 현재가치 환산" />
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">출산 예정일·태아 수·고위험 여부는 ‘산모 상태’ 탭에서 변경합니다(이력 기록).</p>
      </Card>

      <Card>
        <CardTitle>소득·근로 (직접 입력)</CardTitle>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="모 월 통상임금" value={p.mother_monthly_wage} onChange={(v) => set("mother_monthly_wage", v)} />
          <NumField label="부 월 통상임금" value={p.father_monthly_wage} onChange={(v) => set("father_monthly_wage", v)} />
          <Field label="모 회사 규모">
            <Select value={p.mother_employer_size} onChange={(e) => set("mother_employer_size", e.target.value)}>
              <option value="large">대규모기업</option>
              <option value="priority">우선지원대상기업</option>
            </Select>
          </Field>
          <Field label="부 회사 규모">
            <Select value={p.father_employer_size} onChange={(e) => set("father_employer_size", e.target.value)}>
              <option value="large">대규모기업</option>
              <option value="priority">우선지원대상기업</option>
            </Select>
          </Field>
          <NumField label="부부합산 연소득(선택)" value={p.household_annual_income} onChange={(v) => set("household_annual_income", v)} hint="비우면 월급여×12" />
          <NumField label="자산(선택)" value={p.assets} onChange={(v) => set("assets", v)} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Toggle label="모 고용보험" checked={p.mother_insured} onChange={(v) => set("mother_insured", v)} />
          <Toggle label="부 고용보험" checked={p.father_insured} onChange={(v) => set("father_insured", v)} />
        </div>
      </Card>

      <Card>
        <CardTitle>직장·근무 정보 (직장 제도 추천용)</CardTitle>
        <div className="grid grid-cols-2 gap-3">
          <Field label="모 입사일" hint="근속 6개월·피보험기간 판정">
            <Input type="date" value={p.work?.mother_employment_start || ""} onChange={(e) => setWork("mother_employment_start", e.target.value || null)} />
          </Field>
          <Field label="부 입사일">
            <Input type="date" value={p.work?.father_employment_start || ""} onChange={(e) => setWork("father_employment_start", e.target.value || null)} />
          </Field>
          <NumField label="모 주 소정근로시간" value={p.work?.mother_weekly_hours ?? 40} onChange={(v) => setWork("mother_weekly_hours", v ?? 40)} />
          <NumField label="부 주 소정근로시간" value={p.work?.father_weekly_hours ?? 40} onChange={(v) => setWork("father_weekly_hours", v ?? 40)} />
          <Field label="모 계약 만료일(기간제)" hint="정규직이면 비움">
            <Input type="date" value={p.work?.mother_contract_end || ""} onChange={(e) => setWork("mother_contract_end", e.target.value || null)} />
          </Field>
          <NumField label="복직 후 줄이고 싶은 주당 시간(부부 합계)" value={p.work?.care_need_hours_per_week ?? 0} onChange={(v) => setWork("care_need_hours_per_week", v ?? 0)} hint="예: 20 → 하루 4시간분" />
          <NumField label="그 필요가 자녀 몇 개월까지" value={p.work?.care_need_until_months ?? 36} onChange={(v) => setWork("care_need_until_months", v ?? 36)} />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2">
          <Toggle label="모 야간·교대·장시간 근무" checked={!!p.work?.mother_night_or_shift} onChange={(v) => setWork("mother_night_or_shift", v)} />
          <Toggle label="모 직무상 단축근무 가능" checked={p.work?.mother_can_reduce ?? true} onChange={(v) => setWork("mother_can_reduce", v)} />
          <Toggle label="부 직무상 단축근무 가능" checked={p.work?.father_can_reduce ?? true} onChange={(v) => setWork("father_can_reduce", v)} />
        </div>
        <div className="mt-3">
          <div className="mb-1 text-xs font-medium text-muted-foreground">회사 자체 제도(출산축하금·재택·사내 어린이집 등)</div>
          {(p.work?.company_programs || []).map((c: any, i: number) => (
            <div key={i} className="mb-2 grid grid-cols-[1fr_7rem_auto] gap-2">
              <Input value={c.name} placeholder="제도명" onChange={(e) => setWork("company_programs", p.work.company_programs.map((x: any, j: number) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <Input type="number" value={c.amount ?? ""} placeholder="금액(선택)" onChange={(e) => setWork("company_programs", p.work.company_programs.map((x: any, j: number) => (j === i ? { ...x, amount: num(e.target.value) } : x)))} />
              <button className="text-xs text-red-600" onClick={() => setWork("company_programs", p.work.company_programs.filter((_: any, j: number) => j !== i))}>
                삭제
              </button>
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={() => setWork("company_programs", [...(p.work?.company_programs || []), { name: "", amount: null, note: "" }])}>
            회사 제도 추가
          </Button>
        </div>
        <Link href="/work" className="mt-3 block text-sm text-primary">
          직장 제도 추천 보기 →
        </Link>
      </Card>

      <Card>
        <CardTitle>주택·대출</CardTitle>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Toggle label="주택 보유" checked={p.owns_home} onChange={(v) => set("owns_home", v)} />
          <Toggle label="주택담보대출" checked={p.has_mortgage} onChange={(v) => set("has_mortgage", v)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="주택 가격" value={p.home_price} onChange={(v) => set("home_price", v)} />
          <NumField label="대출 잔액" value={p.mortgage_balance} onChange={(v) => set("mortgage_balance", v)} />
          <NumField label="대출 금리(%)" step="0.01" value={p.mortgage_rate_pct} onChange={(v) => set("mortgage_rate_pct", v)} />
          <NumField label="전출 시 보유주택 임대수입(월)" value={p.own_home_rental_income_monthly} onChange={(v) => set("own_home_rental_income_monthly", v ?? 0)} />
        </div>
      </Card>

      <Card>
        <CardTitle>육아휴직 희망 범위</CardTitle>
        <p className="mb-3 text-xs text-slate-500">
          법정 한도는 엄마·아빠 똑같아요: 각 1년, 부모가 모두 3개월 이상 쓰면 각 1년 6개월(합산 최대 3년). 여기 값은 법정 한도가 아니라 계산할 때 살펴볼 희망 범위예요.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="모 최소(개월)" value={p.leave.mother_min_months} onChange={(v) => setLeave("mother_min_months", v ?? 0)} />
          <NumField label="모 최대(개월)" value={p.leave.mother_max_months} onChange={(v) => setLeave("mother_max_months", v ?? 0)} />
          <NumField label="부 최소(개월)" value={p.leave.father_min_months} onChange={(v) => setLeave("father_min_months", v ?? 0)} />
          <NumField label="부 최대(개월)" value={p.leave.father_max_months} onChange={(v) => setLeave("father_max_months", v ?? 0)} />
          <Field label="목표">
            <Select value={p.leave.objective} onChange={(e) => setLeave("objective", e.target.value)}>
              <option value="net_cash">가구 현금흐름 최대(임금 감소 반영)</option>
              <option value="gov_benefit">정부 급여 최대</option>
            </Select>
          </Field>
        </div>
      </Card>

      <Card>
        <CardTitle>후보 지역 (실제 전입·거주 가능 지역)</CardTitle>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Toggle label="출생 후 중간 전입도 탐색" checked={p.search_post_birth_moves} onChange={(v) => set("search_post_birth_moves", v)} />
          <NumField label="출생 후 탐색 범위(개월)" value={p.max_post_birth_move_months} onChange={(v) => set("max_post_birth_move_months", v ?? 0)} />
        </div>
        <div className="space-y-3">
          {p.candidate_regions.map((c: any, i: number) => (
            <div key={c.region_code} className="rounded-xl border bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold">{regions[c.region_code] || c.region_code}</span>
                <button className="text-xs text-red-600" onClick={() => set("candidate_regions", p.candidate_regions.filter((_: any, j: number) => j !== i))}>
                  삭제
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Toggle label="실거주 가능" checked={c.can_reside} onChange={(v) => setCand(i, "can_reside", v)} />
                <Toggle label="친족 주택 무상거주" checked={c.relatives_free_housing} onChange={(v) => setCand(i, "relatives_free_housing", v)} />
                <Toggle label="모·자녀만 전입 허용" checked={c.allow_mother_only} onChange={(v) => setCand(i, "allow_mother_only", v)} />
                <NumField label="최대 유지 가능(개월)" value={c.max_stay_months} onChange={(v) => setCand(i, "max_stay_months", v)} hint="비우면 제한 없음" />
                <NumField label="이사비(편도)" value={c.moving_cost} onChange={(v) => setCand(i, "moving_cost", v ?? 0)} />
                {!c.relatives_free_housing && <NumField label="월 주거비" value={c.monthly_rent} onChange={(v) => setCand(i, "monthly_rent", v ?? 0)} />}
                <NumField label="월 기타비용(통근 등)" value={c.monthly_other_cost} onChange={(v) => setCand(i, "monthly_other_cost", v ?? 0)} />
                <Field label="전입 가능 시작일">
                  <Input type="date" value={c.earliest_move_date || ""} onChange={(e) => setCand(i, "earliest_move_date", e.target.value || null)} />
                </Field>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3">
          <Input placeholder="지역 검색 후 추가 (예: 괴산, 유성구)" value={q} onChange={(e) => setQ(e.target.value)} />
          {found.map((r) => (
            <button
              key={r.code}
              className="block w-full border-b py-2 text-left text-sm"
              onClick={() => {
                if (!p.candidate_regions.some((c: any) => c.region_code === r.code))
                  set("candidate_regions", [...p.candidate_regions, { region_code: r.code, can_reside: true, relatives_free_housing: false, moving_cost: 0, monthly_rent: 0, monthly_other_cost: 0, allow_mother_only: false, earliest_move_date: null, max_stay_months: null }]);
                setQ("");
              }}
            >
              {r.full_name} {!r.code_verified && <Badge tone="amber">코드 미검증</Badge>}
            </button>
          ))}
          <p className="mt-1 text-[11px] text-muted-foreground">{DEVICE_MODE ? "후보 지역 탐색은 프리미엄 기능입니다. 검색 대상 지역은 정책 데이터 업데이트로 늘어납니다." : "전국 지역은 ‘법정동코드 동기화’ 후 검색됩니다."}</p>
        </div>
      </Card>

      {DEVICE_MODE ? (
        <>
          {st && !st.premium && <PremiumCard onChange={load} />}
          <Card>
            <CardTitle>정책 데이터</CardTitle>
            <p className="text-xs">
              버전 {st?.dataset?.version} · {st?.dataset?.generated_at?.slice(0, 10)} 갱신 {st?.dataset && !st.dataset.release && <Badge tone="violet">테스트 데이터</Badge>}
            </p>
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={async () => {
                const r = await post("/dataset/refresh");
                setMsg(r.updated ? `정책 데이터 업데이트됨(${r.version})` : "최신 데이터입니다");
                load();
              }}
            >
              정책 데이터 업데이트 확인
            </Button>
            <Link href="/policies" className="mt-3 block text-sm text-primary">
              정책 목록 →
            </Link>
          </Card>
          <BackupCard />
          <Card>
            <CardTitle>개인정보</CardTitle>
            <p className="text-xs text-muted-foreground">입력한 모든 정보는 이 기기에만 저장되며 외부로 전송되지 않습니다.</p>
            <Link href="/feedback" className="mt-2 block text-sm text-primary">
              피드백 보내기 →
            </Link>
            <Link href="/privacy" className="mt-2 block text-sm text-primary">
              개인정보 처리방침 →
            </Link>
            <Button
              size="sm"
              variant="danger"
              className="mt-3"
              onClick={async () => {
                if (!confirm("입력한 모든 정보·체크리스트·상태 이력을 삭제할까요? 되돌릴 수 없습니다.")) return;
                await post("/data/delete");
                location.href = withBase("/");
              }}
            >
              모든 데이터 삭제
            </Button>
          </Card>
        </>
      ) : (
      <Card>
        <CardTitle>
          데이터 소스 <Badge tone={st?.mode === "live" ? "green" : "violet"}>{st?.mode === "live" ? "실데이터 수집 가능" : "테스트 데이터 모드"}</Badge>
        </CardTitle>
        <div className="mb-2 flex flex-wrap gap-1 text-xs">
          <Badge tone={st?.keys.data_go_kr ? "green" : "default"}>data.go.kr {st?.keys.data_go_kr ? "설정됨" : "미설정"}</Badge>
          <Badge tone={st?.keys.law_go_kr ? "green" : "default"}>법제처 OC {st?.keys.law_go_kr ? "설정됨" : "미설정"}</Badge>
          <Badge tone={st?.keys.claude ? "green" : "default"}>Claude {st?.keys.claude ? "설정됨" : "미설정(선택)"}</Badge>
        </div>
        <p className="mb-2 text-[11px] text-muted-foreground">API 키는 서버의 .env 파일에 입력합니다. 매일 {st?.scheduler.hour}시(Asia/Seoul) 자동 수집.</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            ["gov24", "공공서비스(행안부)"],
            ["ssis_national", "중앙부처 복지"],
            ["ssis_local", "지자체 복지"],
            ["lawgo", "조례(법제처)"],
            ["region_codes", "법정동코드 동기화"],
            ["all", "전체 수집"],
          ].map(([k, v]) => (
            <Button key={k} variant="outline" size="sm" onClick={() => collect(k)}>
              {v}
            </Button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <Input placeholder="공식 페이지/PDF URL 수집(robots.txt 준수)" value={url} onChange={(e) => setUrl(e.target.value)} />
          <Button variant="outline" disabled={!url} onClick={() => collect("web")}>
            수집
          </Button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-1 text-xs">
          {st &&
            Object.entries(st.policy_counts).map(([k, v]: any) => (
              <div key={k} className="flex justify-between rounded-lg bg-muted px-2 py-1">
                <span>{st.status_labels[k]}</span>
                <b>{v}</b>
              </div>
            ))}
        </div>
        <ul className="mt-3 space-y-1 text-[11px]">
          {st?.runs.slice(0, 8).map((r: any) => (
            <li key={r.id} className="flex justify-between gap-2">
              <span>
                {r.source} · {r.status}
              </span>
              <span className="truncate text-muted-foreground">{r.message || `${r.upserted}건`}</span>
            </li>
          ))}
        </ul>
        <Link href="/widget" className="mt-3 block text-sm text-primary">
          아이폰 홈 화면 위젯 설치 →
        </Link>
        <Link href="/feedback" className="mt-3 block text-sm text-primary">
          피드백 보내기 →
        </Link>
        <Link href="/policies" className="mt-3 block text-sm text-primary">
          정책 목록·검토 →
        </Link>
      </Card>
      )}
      <p className="text-center text-[11px] text-muted-foreground">마지막 계산 기준일 {fmtDate(p.computed.today)}</p>
    </div>
  );
}
