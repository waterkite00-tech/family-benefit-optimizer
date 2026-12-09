"use client";
import { useEffect, useRef, useState } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DEVICE_MODE } from "@/lib/api";
import { withBase } from "@/lib/base";

export default function WidgetSetup() {
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    fetch(withBase("/fbo-widget.js"))
      .then((r) => r.text())
      .then((s) => setCode(s.replace("__SERVER__", window.location.origin)));
  }, []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // http(비보안) 환경의 iOS Safari 는 clipboard API 가 없어 선택 후 복사로 대체
      ref.current?.select();
      ref.current?.setSelectionRange(0, code.length);
      document.execCommand("copy");
    }
    setCopied(true);
  };
  if (DEVICE_MODE)
    return (
      <div className="space-y-3">
        <h1 className="text-lg font-bold">홈 화면 위젯</h1>
        <Card>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>홈 화면 빈 곳을 길게 누르기 → 왼쪽 위 <b>편집 → 위젯 추가</b></li>
            <li><b>출산혜택</b> 검색 → 작게·중간·크게 중 선택 → 위젯 추가</li>
            <li>잠금화면: 잠금화면 길게 누르기 → 사용자화 → 위젯 추가에서 선택</li>
          </ol>
          <p className="mt-2 text-xs text-muted-foreground">위젯의 ○ 버튼을 누르면 앱을 열지 않고 할 일을 완료할 수 있습니다. 앱에서 정보를 바꾸면 위젯도 바로 갱신됩니다.</p>
        </Card>
      </div>
    );
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">아이폰 홈 화면 위젯</h1>
      <Card>
        <CardTitle>설치 순서 (Mac 불필요)</CardTitle>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>App Store 에서 무료 앱 <b>Scriptable</b> 설치</li>
          <li>아래 <b>코드 복사</b> → Scriptable 에서 <b>+</b> → 붙여넣기 → 이름을 ‘출산혜택’으로 저장</li>
          <li>홈 화면 길게 누르기 → 왼쪽 위 <b>편집 → 위젯 추가</b> → Scriptable → 크기 선택</li>
          <li>추가된 위젯을 길게 눌러 <b>위젯 편집</b> → Script: ‘출산혜택’, When Interacting: Run Script</li>
          <li>잠금화면 위젯도 같은 방식으로 추가 가능</li>
        </ol>
        <p className="mt-2 text-xs text-muted-foreground">
          위젯은 약 30분마다 갱신됩니다(iOS가 시점 조절). 이 PC 서버와 같은 Wi-Fi 에 있을 때 새 데이터를 받고, 밖에서는 마지막 데이터를 보여줍니다. 서버 주소가 바뀌면 위젯 편집의 Parameter 에 새 주소를 입력하세요.
        </p>
      </Card>
      <Button className="w-full" onClick={copy} disabled={!code}>
        {copied ? "복사됨 — Scriptable 에 붙여넣으세요" : "코드 복사"}
      </Button>
      <textarea ref={ref} readOnly value={code} className="h-64 w-full rounded-xl border bg-white p-2 font-mono text-[10px]" />
    </div>
  );
}
