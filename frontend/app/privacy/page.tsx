import { Card } from "@/components/ui/card";

// App Store Connect 의 '개인정보 처리방침 URL' 로도 사용(정적 페이지). [ ] 부분은 출시 전에 채울 것.
export const metadata = { title: "개인정보 처리방침 — Family Benefit Optimizer" };

const H = ({ children }: { children: React.ReactNode }) => <h2 className="mb-1 mt-4 text-sm font-bold">{children}</h2>;

export default function Privacy() {
  return (
    <div className="space-y-3 pb-6">
      <h1 className="text-lg font-bold">개인정보 처리방침</h1>
      <Card className="text-sm leading-relaxed">
        <p>
          [개발자/사업자명](이하 “개발자”)은 「Family Benefit Optimizer」(이하 “앱”)를 제공하면서 이용자의 개인정보를 다음과 같이 처리합니다. 시행일: [YYYY-MM-DD]
        </p>
        <H>1. 수집하지 않는 원칙</H>
        <p>
          앱에 입력하는 임신·출산 상태, 건강 상태, 출산 예정일, 소득·자산, 주택·대출, 거주지 등 모든 정보는 이용자의 기기에만 저장되며 개발자의 서버나 제3자에게 전송되지 않습니다. 개발자는 이 정보를 수집·열람·보관하지 않습니다. 회원가입이 없습니다.
        </p>
        <H>2. 기기 밖으로 나가는 통신</H>
        <ul className="list-disc pl-5">
          <li>정책 데이터 업데이트: 공개된 정책 데이터 파일을 내려받는 요청(GET)만 보내며, 개인정보를 포함하지 않습니다.</li>
          <li>인앱 구매: 결제는 Apple이 처리하며 개발자는 결제 정보를 받지 않습니다(Apple 개인정보 처리방침 적용).</li>
          <li>홈 화면 위젯: 위젯 표시용 요약 정보는 같은 기기의 앱 그룹 저장소에만 저장됩니다.</li>
        </ul>
        <H>3. 분석·광고</H>
        <p>앱은 광고 SDK, 행동 분석·추적 도구를 사용하지 않으며 다른 회사의 앱·웹사이트에 걸친 추적을 하지 않습니다.</p>
        <H>4. 보관 및 삭제</H>
        <p>정보는 이용자가 삭제하기 전까지 기기에 보관됩니다. 설정 → ‘모든 데이터 삭제’ 또는 앱 삭제 시 모두 지워집니다.</p>
        <H>5. 민감정보</H>
        <p>임신·건강 관련 정보는 「개인정보 보호법」상 민감정보에 해당할 수 있으나, 개발자는 이를 수집하지 않으며 이용자 기기 안에서만 계산에 사용됩니다.</p>
        <H>6. 아동</H>
        <p>앱은 성인 보호자를 대상으로 하며 아동으로부터 직접 정보를 받지 않습니다.</p>
        <H>7. 문의</H>
        <p>개인정보 보호책임자: [이름] · 연락처: [이메일]</p>
        <H>8. 변경</H>
        <p>이 방침이 바뀌면 앱과 이 페이지에 시행일과 함께 공지합니다.</p>
      </Card>
    </div>
  );
}
