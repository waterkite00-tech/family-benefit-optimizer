"use client";
import { useEffect, useState } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { api } from "@/lib/api";
import { STAGE_LABEL } from "@/lib/utils";

// 서버 없이 피드백 받기: 작성 내용을 카카오톡·문자 등으로 '공유'하거나 복사. 소득·주소·날짜 같은 개인정보는 넣지 않는다.
const Q = [
  ["useful", "필요한 정보를 얻는 데 도움이 됐나요?"],
  ["easy", "사용하기 쉬웠나요?"],
  ["trust", "금액·요건 설명을 믿을 수 있었나요?"],
] as const;
const FEATURES = ["체크리스트", "홈 위젯", "산모 상태", "혜택 계산", "직장 제도", "정책 목록"];

export default function Feedback() {
  const [st, setSt] = useState<any>(null);
  const [stage, setStage] = useState("");
  const [score, setScore] = useState<Record<string, number>>({});
  const [best, setBest] = useState<string[]>([]);
  const [wrong, setWrong] = useState("");
  const [want, setWant] = useState("");
  const [free, setFree] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    api("/status").then(setSt).catch(() => {});
    api("/mother-status").then((m) => setStage(m.pregnancy_stage)).catch(() => {});
  }, []);

  const text = () =>
    [
      "[출산혜택 베타 피드백]",
      `단계: ${STAGE_LABEL[stage] || "-"}`,
      ...Q.map(([k, q]) => `${q} ${score[k] ? "★".repeat(score[k]) + "☆".repeat(5 - score[k]) : "-"}`),
      `도움 된 기능: ${best.join(", ") || "-"}`,
      `틀리거나 이상한 정보: ${wrong || "-"}`,
      `있었으면 하는 기능: ${want || "-"}`,
      `자유 의견: ${free || "-"}`,
      `(데이터 ${st?.dataset?.version ?? "-"})`,
    ].join("\n");

  const send = async () => {
    const t = text();
    try {
      if (navigator.share) {
        await navigator.share({ title: "출산혜택 피드백", text: t });
        setMsg("공유 창에서 카카오톡 등으로 보내 주세요. 감사합니다!");
        return;
      }
    } catch {
      /* 공유 취소 → 복사로 */
    }
    try {
      await navigator.clipboard.writeText(t);
      setMsg("복사되었습니다. 카카오톡 대화창에 붙여넣어 보내 주세요.");
    } catch {
      setMsg("아래 내용을 길게 눌러 복사해 주세요.");
    }
  };

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">피드백 보내기</h1>
      <p className="text-xs text-muted-foreground">써 보신 느낌을 알려주세요. 입력하신 소득·주소·날짜 같은 개인정보는 피드백에 포함되지 않습니다.</p>
      <Card className="space-y-3">
        {Q.map(([k, q]) => (
          <div key={k}>
            <div className="mb-1 text-sm">{q}</div>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setScore((s) => ({ ...s, [k]: n }))} className={`h-9 flex-1 rounded-lg border text-sm ${score[k] >= n ? "border-primary bg-primary text-white" : "bg-white"}`}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div>
          <div className="mb-1 text-sm">가장 도움이 된 기능(복수 선택)</div>
          <div className="flex flex-wrap gap-1.5">
            {FEATURES.map((f) => (
              <button key={f} onClick={() => setBest((b) => (b.includes(f) ? b.filter((x) => x !== f) : [...b, f]))} className={`rounded-full border px-3 py-1 text-xs ${best.includes(f) ? "border-primary bg-primary text-white" : "bg-white"}`}>
                {f}
              </button>
            ))}
          </div>
        </div>
        <Field label="틀리거나 이상한 정보가 있었나요?">
          <Input value={wrong} onChange={(e) => setWrong(e.target.value)} placeholder="예: 세종 출생축하금 신청 방법이 달라요" />
        </Field>
        <Field label="있었으면 하는 기능">
          <Input value={want} onChange={(e) => setWant(e.target.value)} />
        </Field>
        <Field label="자유 의견">
          <textarea value={free} onChange={(e) => setFree(e.target.value)} className="h-24 w-full rounded-xl border bg-white p-3 text-sm" />
        </Field>
        <Button className="w-full" onClick={send}>
          카카오톡 등으로 보내기
        </Button>
        {msg && <p className="text-center text-xs text-emerald-700">{msg}</p>}
      </Card>
      <Card>
        <CardTitle>보내질 내용 미리보기</CardTitle>
        <pre className="whitespace-pre-wrap text-xs text-muted-foreground">{text()}</pre>
      </Card>
    </div>
  );
}
