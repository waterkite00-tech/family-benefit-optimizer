"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Baby, Briefcase, CalendarClock, HeartPulse, MapPin, RefreshCw, Wallet, ListChecks, AlertTriangle } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TaskItem, type Task } from "@/components/task-item";
import { GuideSheet, useGuideResolver } from "@/components/guide-sheet";
import type { Guide } from "@/lib/guides";
import { usePerks } from "@/components/use-perks";
import { CarryKit } from "@/components/carry-kit";
import { BackupNudge } from "@/components/backup-card";
import { Gift } from "lucide-react";
import { DEVICE_MODE, api, post, put } from "@/lib/api";
import { workplacePrograms } from "@/lib/engine/workplace";
import { defaultProfile } from "@/lib/engine/profile";
import { STAGE_LABEL, fmtDate, man } from "@/lib/utils";

type W = any;

export default function Home() {
  const [w, setW] = useState<W | null>(null);
  const [st, setSt] = useState<any>(null);
  const [wp, setWp] = useState<any>(null);
  const [missing, setMissing] = useState<{ label: string; href: string }[]>([]);
  const guides = useGuideResolver();
  const perks = usePerks();
  const [open, setOpen] = useState<Guide | null>(null);
  const gOf = (t: Task) => {
    const g = guides.forTask(t);
    return g ? () => setOpen(g) : undefined;
  };
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, b, prof, opt] = await Promise.all([api("/widgets"), api("/status"), api("/profile"), api("/optimize/latest")]);
      setW(a);
      setSt(b);
      const base = defaultProfile();
      const { computed, ...pp } = prof;
      setWp(workplacePrograms({ ...base, ...pp, work: { ...base.work, ...(pp.work || {}) } }, opt).summary);
      const ms = await api("/mother-status");
      const m: { label: string; href: string }[] = [];
      if (!ms.history?.length) m.push({ label: "출산 예정일·임신 단계 확인", href: "/status" });
      if (!pp.current_residence_since) m.push({ label: "현 거주지 전입일(거주요건 판정)", href: "/settings" });
      if (pp.employment !== "none" && (pp.mother_monthly_wage == null || (pp.employment === "dual" && pp.father_monthly_wage == null)))
        m.push({ label: "월 급여(소득기준·휴직급여 계산)", href: "/settings" });
      if (pp.employment !== "none" && !pp.work?.mother_employment_start) m.push({ label: "입사일(직장 제도 자격 판정)", href: "/settings" });
      setMissing(m);
      setErr(null);
    } catch (e: any) {
      setErr(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (t: Task) => {
    await put(`/checklist/${encodeURIComponent(t.key)}`, { status: t.status === "done" ? "todo" : "done" });
    load();
  };
  const reopt = async () => {
    setBusy(true);
    try {
      await post("/optimize");
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (err) return <Card className="mt-6 text-sm text-red-600">서버 연결 실패: {err}</Card>;
  if (!w) return <div className="mt-10 text-center text-sm text-muted-foreground">불러오는 중…</div>;
  const d = w.dday;
  const b = w.benefit;

  return (
    <div className="space-y-3">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold">Family Benefit Optimizer</h1>
          <p className="text-xs text-muted-foreground">기준일 {fmtDate(w.today)}</p>
        </div>
        {st?.dataset?.beta ? <Badge tone="blue">베타 · {st.dataset.coverage}</Badge> : (st?.mode === "test_data_only" || (st?.mode === "device" && !st?.dataset?.release)) && <Badge tone="violet">테스트 데이터 모드</Badge>}
      </header>

      {missing.length > 0 && (
        <Card className="border-amber-300 bg-amber-50">
          <CardTitle>시작 설정 — {missing.length}개 남음</CardTitle>
          <p className="mb-2 text-xs text-muted-foreground">아래 정보가 없으면 해당 혜택은 추정하지 않고 ‘판단불가’로 표시됩니다.</p>
          <ul className="space-y-1 text-sm">
            {missing.map((x) => (
              <li key={x.label}>
                <Link href={x.href} className="text-primary">
                  · {x.label} 입력 →
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {perks && ["pregnant", "planning"].includes(w.dday.stage) && <CarryKit items={perks} compact />}
      {DEVICE_MODE && <BackupNudge />}

      {/* 위젯 1·2: D-day / 산모 상태 */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="bg-gradient-to-br from-pink-50 to-white">
          <CardTitle>
            <Baby size={16} /> {STAGE_LABEL[d.stage]}
          </CardTitle>
          {d.baby_age_days != null ? (
            <div className="text-2xl font-bold">생후 {d.baby_age_days}일</div>
          ) : (
            <>
              <div className="text-2xl font-bold">D-{Math.max(d.days_to_birth, 0)}</div>
              {d.gestational_weeks != null && <div className="text-xs text-muted-foreground">임신 {d.gestational_weeks}주 (예정일 기준)</div>}
            </>
          )}
          <div className="mt-1 text-xs text-muted-foreground">출산 {fmtDate(d.birth_date)}</div>
        </Card>
        <Link href="/status">
          <Card className="h-full">
            <CardTitle>
              <HeartPulse size={16} /> 산모 상태
            </CardTitle>
            <div className="flex flex-wrap gap-1">
              {w.mother.high_risk && <Badge tone="red">고위험</Badge>}
              {w.mother.multiples > 1 && <Badge tone="amber">다태아 {w.mother.multiples}</Badge>}
              {w.mother.conditions.map((c: string) => (
                <Badge key={c} tone="amber">
                  {c}
                </Badge>
              ))}
              {!w.mother.high_risk && w.mother.multiples === 1 && w.mother.conditions.length === 0 && <Badge tone="green">특이사항 없음</Badge>}
            </div>
            <div className="mt-2 text-xs text-primary">상태 변경 →</div>
          </Card>
        </Link>
      </div>

      {/* 위젯 3: 오늘 할 일 */}
      <Card>
        <CardTitle>
          <ListChecks size={16} /> 오늘 할 일
          <span className="ml-auto text-xs font-normal">
            완료 {w.tasks.done}/{w.tasks.total}
          </span>
        </CardTitle>
        {w.tasks.overdue.length > 0 && (
          <div className="mb-2 space-y-2">
            <div className="flex items-center gap-1 text-xs font-semibold text-red-600">
              <AlertTriangle size={12} /> 기한 지남
            </div>
            {w.tasks.overdue.map((t: Task) => (
              <TaskItem key={t.key} t={t} onToggle={toggle} today={w.today} onGuide={gOf(t)} />
            ))}
          </div>
        )}
        <div className="space-y-2">
          {w.tasks.today.length === 0 && <p className="text-sm text-muted-foreground">오늘 할 일이 없습니다.</p>}
          {w.tasks.today.map((t: Task) => (
            <TaskItem key={t.key} t={t} onToggle={toggle} today={w.today} onGuide={gOf(t)} />
          ))}
        </div>
        {w.tasks.this_week.length > 0 && (
          <>
            <div className="mb-2 mt-3 text-xs font-semibold text-muted-foreground">이번 주 예정</div>
            <ul className="space-y-1 text-sm">
              {w.tasks.this_week.map((t: Task) => (
                <li key={t.key} className="flex justify-between gap-2">
                  <span className="truncate">{t.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(t.date).slice(5)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <Link href="/checklist" className="mt-3 block text-xs text-primary">
          전체 일정 보기 →
        </Link>
      </Card>

      {/* 위젯 4·5: 예상 혜택 / 전입 마감 */}
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardTitle>
            <Wallet size={16} /> 최적 시나리오
          </CardTitle>
          {b ? (
            <>
              <div className="text-xl font-bold">{man(b.npv)}</div>
              <div className="text-xs text-muted-foreground">{b.best_region}</div>
              <div className="text-xs text-emerald-700">현 거주 대비 +{man(b.delta_vs_baseline)}</div>
              {b.stale && <Badge tone="amber" className="mt-1">정보 변경됨 · 재계산 필요</Badge>}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">아직 계산 전</p>
          )}
          <Button size="sm" variant="outline" className="mt-2 w-full" onClick={reopt} disabled={busy}>
            <RefreshCw size={14} className={busy ? "animate-spin" : ""} /> {busy ? "계산 중" : "다시 계산"}
          </Button>
        </Card>
        <Card>
          <CardTitle>
            <MapPin size={16} /> 전입 마감
          </CardTitle>
          {w.move_deadline ? (
            <>
              <div className={`text-xl font-bold ${w.move_deadline.days_left < 0 ? "text-red-600" : ""}`}>
                {w.move_deadline.days_left < 0 ? "마감 지남" : `D-${w.move_deadline.days_left}`}
              </div>
              <div className="text-xs">{fmtDate(w.move_deadline.date)}</div>
              <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{w.move_deadline.policy}</div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">해당 없음(현 거주 유지 또는 계산 전)</p>
          )}
        </Card>
      </div>

      {/* 위젯: 무료 혜택 */}
      {perks && (
        <Link href="/perks">
          <Card>
            <CardTitle>
              <Gift size={16} /> 무료·생활 혜택
              <span className="ml-auto text-xs font-normal">지금 {perks.filter((x) => x.s.status === "now" || x.s.status === "always").length}개</span>
            </CardTitle>
            <ul className="space-y-0.5 text-sm">
              {perks
                .filter((x) => x.s.status === "now")
                .slice(0, 3)
                .map((x) => (
                  <li key={x.k.id} className="truncate">
                    🎁 {x.k.title} <span className="text-xs text-muted-foreground">— {x.k.value}</span>
                  </li>
                ))}
            </ul>
            <div className="mt-1 text-xs text-primary">전체 보기 →</div>
          </Card>
        </Link>
      )}

      {/* 위젯: 직장 제도 */}
      {wp && (
        <Link href="/work">
          <Card>
            <CardTitle>
              <Briefcase size={16} /> 직장 제도
              <span className="ml-auto text-xs font-normal">추천 {wp.recommended} · 확인 필요 {wp.unknown}</span>
            </CardTitle>
            {wp.next_action ? (
              <div className="text-sm">
                <b>{wp.next_action.title}</b>
                <div className="text-xs text-muted-foreground">신청 기한 {fmtDate(wp.next_action.apply_by)}</div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">임금 유지되는 제도로 약 {Math.round(wp.time_hours).toLocaleString()}시간 확보 가능</p>
            )}
          </Card>
        </Link>
      )}

      {/* 위젯 6: 다음 지급 예정 */}
      <Card>
        <CardTitle>
          <CalendarClock size={16} /> 다음 지급 예정
        </CardTitle>
        {b?.next_payments?.length ? (
          <ul className="space-y-1 text-sm">
            {b.next_payments.map((e: any, i: number) => (
              <li key={i} className="flex justify-between gap-2">
                <span className="truncate">{e.title}</span>
                <span className="shrink-0 text-xs">
                  {fmtDate(e.date)} · {man(e.amount)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">혜택 최적화를 실행하면 표시됩니다.</p>
        )}
      </Card>

      <GuideSheet g={open} onClose={() => setOpen(null)} />
      <Link href="/guides" className="block">
        <Card className="text-center text-sm text-primary">📋 신청 방법·준비 서류 한눈에 보기</Card>
      </Link>
      <Link href="/feedback" className="block">
        <Card className="border-dashed text-center text-sm text-primary">써 보신 의견을 보내주세요 → 피드백 보내기</Card>
      </Link>
      <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
        표시 금액은 등록된 정책 규칙에 따른 추정치입니다. ‘테스트’·‘샘플’ 정책은 실제 금액이 아니며 공식 원문 확인이 필요합니다. 전입은 실제 거주를 전제로 합니다.
      </p>
    </div>
  );
}
