"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DEVICE_MODE } from "@/lib/api";
import { getJSON, setJSON } from "@/lib/storage";

// 첫 실행 안내: 추정치 성격·개인정보 기기 보관·실거주 원칙에 동의해야 사용(앱 심사 및 이용자 보호)
export function Onboarding() {
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  useEffect(() => {
    if (DEVICE_MODE) getJSON("fbo.onboarded", false).then((v) => setShow(!v));
  }, []);
  if (!show) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-end bg-black/40 p-3 sm:items-center sm:justify-center">
      <div className="max-h-[90vh] w-full max-w-md overflow-auto rounded-2xl bg-white p-5">
        <h2 className="mb-2 text-lg font-bold">시작하기 전에</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm">
          <li>이 앱은 정부·지자체의 공식 앱이 아니며, 공개된 정책 정보를 바탕으로 <b>예상 금액</b>을 계산합니다. 실제 지급 여부와 금액은 각 기관의 심사로 결정됩니다.</li>
          <li>입력하신 임신·건강·소득·주거 정보는 <b>이 기기 안에만 저장</b>되며 개발자 서버로 전송되지 않습니다. 설정에서 언제든 전부 삭제할 수 있습니다.</li>
          <li>전입은 <b>실제 거주</b>를 전제로 합니다. 거주하지 않는 주소로의 전입(위장전입)은 법 위반이며 지원금 환수 대상입니다.</li>
          <li>의료적 판단은 반드시 담당 의료진과 상의하세요.</li>
          <li>지금은 <b>베타 버전</b>입니다. 국가 정책과 세종시 정책만 검증되어 있으며, 써 보시고 홈 화면 아래 ‘피드백 보내기’로 의견을 주시면 반영합니다.</li>
        </ul>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="h-5 w-5" />
          위 내용을 확인했습니다
        </label>
        <Button
          className="mt-4 w-full"
          disabled={!agree}
          onClick={async () => {
            await setJSON("fbo.onboarded", true);
            setShow(false);
          }}
        >
          시작하기
        </Button>
      </div>
    </div>
  );
}
