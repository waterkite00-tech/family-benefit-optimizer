"use client";
import { useEffect, useState } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Toggle } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api, post } from "@/lib/api";
import { STAGE_LABEL, fmtDate } from "@/lib/utils";

const COMMON_CONDITIONS = ["임신성 당뇨", "임신중독증(전자간증)", "조산 위험", "전치태반", "입원 치료", "절대 안정", "산후 우울"];
const FIELD_LABEL: Record<string, string> = {
  pregnancy_stage: "단계",
  planned_conception_date: "예상 임신 시점",
  due_date: "출산 예정일",
  actual_birth_date: "실제 출생일",
  multiples: "태아 수",
  high_risk_pregnancy: "고위험",
  mother_conditions: "상태",
  mother_status_note: "메모",
  birth_order: "출산 순위",
};

export default function StatusPage() {
  const [s, setS] = useState<any>(null);
  const [form, setForm] = useState<any>(null);
  const [custom, setCustom] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const r = await api("/mother-status");
    setS(r);
    setForm({
      pregnancy_stage: r.pregnancy_stage,
      planned_conception_date: r.planned_conception_date,
      due_date: r.due_date,
      actual_birth_date: r.actual_birth_date,
      multiples: r.multiples,
      high_risk_pregnancy: r.high_risk_pregnancy,
      mother_conditions: r.mother_conditions,
      mother_status_note: r.mother_status_note,
    });
  };
  useEffect(() => {
    load();
  }, []);
  if (!form) return <div className="mt-10 text-center text-sm text-muted-foreground">불러오는 중…</div>;

  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));
  const toggleCond = (c: string) =>
    set("mother_conditions", form.mother_conditions.includes(c) ? form.mother_conditions.filter((x: string) => x !== c) : [...form.mother_conditions, c]);

  const save = async () => {
    const body = { ...form, note: note || undefined };
    for (const k of ["planned_conception_date", "actual_birth_date"]) if (!body[k]) body[k] = null;
    const r = await post("/mother-status", body);
    const n = Object.keys(r.changed).length;
    if (n && r.requires_reoptimize) await post("/optimize");
    setMsg(n ? `${n}개 항목 변경됨${r.requires_reoptimize ? " · 혜택·체크리스트 재계산 완료" : ""}` : "변경 사항 없음");
    setNote("");
    load();
  };

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">산모 상태</h1>
      <Card>
        <div className="mb-3 flex flex-wrap gap-1">
          <Badge tone="blue">{STAGE_LABEL[s.pregnancy_stage]}</Badge>
          {s.gestational_weeks != null && <Badge>임신 {s.gestational_weeks}주</Badge>}
          {s.baby_age_days != null && <Badge>생후 {s.baby_age_days}일</Badge>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="현재 단계">
            <Select value={form.pregnancy_stage} onChange={(e) => set("pregnancy_stage", e.target.value)}>
              {Object.entries(STAGE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="태아 수">
            <Select value={form.multiples} onChange={(e) => set("multiples", Number(e.target.value))}>
              <option value={1}>단태아</option>
              <option value={2}>쌍태아</option>
              <option value={3}>삼태아 이상</option>
            </Select>
          </Field>
          {form.pregnancy_stage === "planning" && (
            <Field label="예상 임신 시점">
              <Input type="date" value={form.planned_conception_date || ""} onChange={(e) => set("planned_conception_date", e.target.value)} />
            </Field>
          )}
          <Field label="출산 예정일" hint="진료 시 변경되면 바로 수정">
            <Input type="date" value={form.due_date || ""} onChange={(e) => set("due_date", e.target.value)} />
          </Field>
          <Field label="실제 출생일" hint="입력 시 '출산 후'로 전환">
            <Input type="date" value={form.actual_birth_date || ""} onChange={(e) => set("actual_birth_date", e.target.value)} />
          </Field>
        </div>
        <div className="mt-3">
          <Toggle label="고위험 임신" checked={form.high_risk_pregnancy} onChange={(v) => set("high_risk_pregnancy", v)} />
        </div>
        <div className="mt-3">
          <div className="mb-1 text-xs font-medium text-muted-foreground">현재 상태(복수 선택)</div>
          <div className="flex flex-wrap gap-1.5">
            {[...new Set([...COMMON_CONDITIONS, ...form.mother_conditions])].map((c) => (
              <button
                key={c}
                onClick={() => toggleCond(c)}
                className={`rounded-full border px-3 py-1 text-xs ${form.mother_conditions.includes(c) ? "border-primary bg-primary text-white" : "bg-white"}`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <Input placeholder="직접 입력" value={custom} onChange={(e) => setCustom(e.target.value)} />
            <Button
              variant="outline"
              className="shrink-0 whitespace-nowrap"
              onClick={() => {
                if (custom.trim()) toggleCond(custom.trim());
                setCustom("");
              }}
            >
              추가
            </Button>
          </div>
        </div>
        <div className="mt-3 grid gap-3">
          <Field label="상태 메모">
            <Input value={form.mother_status_note || ""} onChange={(e) => set("mother_status_note", e.target.value)} />
          </Field>
          <Field label="변경 사유(이력에 기록)">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="예: 24주 검진 결과" />
          </Field>
        </div>
        <Button className="mt-4 w-full" onClick={save}>
          상태 저장 및 재계산
        </Button>
        {msg && <p className="mt-2 text-center text-xs text-emerald-700">{msg}</p>}
      </Card>

      <Card>
        <CardTitle>변경 이력</CardTitle>
        {s.history.length === 0 && <p className="text-sm text-muted-foreground">기록 없음</p>}
        <ul className="space-y-2">
          {s.history.map((h: any) => (
            <li key={h.id} className="rounded-xl bg-muted p-2 text-xs">
              <div className="font-medium">
                {fmtDate(h.effective_date)} {h.note && `· ${h.note}`}
              </div>
              {Object.entries(h.changes).map(([k, [a, b]]: any) => (
                <div key={k} className="text-muted-foreground">
                  {FIELD_LABEL[k] || k}: {JSON.stringify(a)} → {JSON.stringify(b)}
                </div>
              ))}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
