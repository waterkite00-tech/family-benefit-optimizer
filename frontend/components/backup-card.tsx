"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { exportAll, getJSON, importAll, parseBackup, setJSON } from "@/lib/storage";
import { saveFile } from "@/lib/ics";
import { fmtDate } from "@/lib/utils";

const LAST = "fbo.lastBackup";

export function BackupCard() {
  const [last, setLast] = useState<string | null>(null);
  const [msg, setMsg] = useState<string>("");
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    getJSON<string | null>(LAST, null).then(setLast);
  }, []);

  const backup = async () => {
    const now = new Date().toISOString();
    await setJSON(LAST, now);
    const b = await exportAll();
    const name = `출산육아지원금-백업-${now.slice(0, 10)}.json`;
    await saveFile(new File([JSON.stringify(b)], name, { type: "application/json" }), "출산·육아 지원금 백업", true);
    setLast(now);
    setMsg(`백업 파일을 만들었어요(${Object.keys(b.data).length}개 항목). '파일'에 저장하거나 나에게 카톡으로 보내 두세요.`);
  };

  const restore = async (f: File) => {
    try {
      const b = parseBackup(await f.text());
      if (!confirm(`${fmtDate(b.created_at.slice(0, 10))} 백업으로 되돌릴까요?\n지금 이 기기에 입력된 정보는 백업 내용으로 바뀝니다.`)) return;
      const n = await importAll(b);
      setMsg(`복원 완료(${n}개 항목). 화면을 새로 고칩니다…`);
      setTimeout(() => location.reload(), 800);
    } catch (e: any) {
      setMsg(`복원하지 못했어요: ${e?.message || e}`);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const days = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86_400_000) : null;
  return (
    <Card>
      <CardTitle>백업·복원</CardTitle>
      <p className="text-xs text-muted-foreground">
        입력한 정보는 이 폰에만 있어서, 사파리 기록을 지우거나 폰을 바꾸면 사라져요. 백업 파일은 서버에 올라가지 않고 내가 고른 곳(파일 앱, 나에게 보내기 등)에만 저장됩니다.
      </p>
      <p className="mt-2 text-sm">
        마지막 백업: {last ? `${fmtDate(last.slice(0, 10))}${days != null && days > 0 ? ` (${days}일 전)` : " (오늘)"}` : <b className="text-amber-700">아직 없음</b>}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button size="sm" onClick={backup}>
          백업 파일 만들기
        </Button>
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
          백업에서 복원
        </Button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        data-testid="restore-input"
        onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])}
      />
      {msg && <p className="mt-2 text-xs text-slate-600">{msg}</p>}
      <p className="mt-2 text-[11px] text-muted-foreground">백업 파일에는 소득·건강 정보가 들어 있으니 다른 사람에게 보내지 마세요.</p>
    </Card>
  );
}

/** 홈 화면: 입력한 정보가 있는데 2주 넘게 백업이 없으면 알려주기 */
export function BackupNudge() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    (async () => {
      const prof = await getJSON<Record<string, unknown> | null>("fbo.profile", null);
      if (!prof || Object.keys(prof).length === 0) return;
      const last = await getJSON<string | null>(LAST, null);
      setShow(!last || Date.now() - new Date(last).getTime() > 14 * 86_400_000);
    })();
  }, []);
  if (!show) return null;
  return (
    <Link href="/settings" className="block rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
      💾 입력한 정보는 이 폰에만 있어요. <b>설정 → 백업 파일 만들기</b>로 2주에 한 번 백업해 두세요 →
    </Link>
  );
}
