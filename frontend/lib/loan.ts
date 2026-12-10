// 신생아 특례 대환 손익 계산 (원리금균등 상환 가정). 금리는 사용자가 기금e든든에서 확인한 값을 넣는다 — 임의 가정 없음.
export const NEWBORN_LOAN = {
  maxLoan: 400_000_000, // 대환 한도: 4억과 기존 대출 잔액 중 작은 금액
  maxHomePrice: 900_000_000,
  maxIncome: 130_000_000, // 대환 세부기준(공식). 맞벌이 2억 적용 여부는 은행 확인
  maxIncomeDual: 200_000_000,
  maxNetAssets: 511_000_000, // 2026년 기준
  rateMin: 1.8,
  rateMax: 4.5,
  specialYears: 5,
  checked: "2026-12-09",
};

export interface LoanInput {
  balance: number;
  currentRate: number; // %
  remainingYears: number;
  specialRate: number; // %
  specialYears: number;
  feePct: number; // 기존 대출 중도상환수수료 %
  postRate: number | null; // 특례 종료 후 금리 %
}

const pmt = (P: number, rPct: number, n: number) => {
  const r = rPct / 100 / 12;
  return r === 0 ? P / n : (P * r) / (1 - Math.pow(1 + r, -n));
};

/** 상환 일정에서 [이자합계, 남은 잔액] (months 개월 동안, 금리 구간 변경 지원) */
function simulate(P: number, n: number, phases: { months: number; rate: number }[]) {
  let bal = P, interest = 0, left = n, firstPay = 0;
  for (const ph of phases) {
    if (left <= 0 || bal <= 0) break;
    const pay = pmt(bal, ph.rate, left);
    if (!firstPay) firstPay = pay;
    const m = Math.min(ph.months, left);
    for (let i = 0; i < m; i++) {
      const it = (bal * ph.rate) / 100 / 12;
      interest += it;
      bal -= pay - it;
    }
    left -= m;
  }
  return { interest, balance: Math.max(bal, 0), firstPay };
}

export function refinance(x: LoanInput) {
  const n = Math.round(x.remainingYears * 12);
  const H = Math.min(n, Math.round(x.specialYears * 12));
  const part = Math.min(x.balance, NEWBORN_LOAN.maxLoan); // 갈아타는 금액
  const fee = Math.round((part * x.feePct) / 100);
  const cur = simulate(part, n, [{ months: H, rate: x.currentRate }]);
  const neu = simulate(part, n, [{ months: H, rate: x.specialRate }]);
  const monthlySave = Math.round(cur.firstPay - neu.firstPay);
  const specialSave = Math.round(cur.interest - neu.interest) - fee;
  let lifetimeSave: number | null = null;
  if (x.postRate != null) {
    const curAll = simulate(part, n, [{ months: n, rate: x.currentRate }]);
    const neuAll = simulate(part, n, [{ months: H, rate: x.specialRate }, { months: n - H, rate: x.postRate }]);
    lifetimeSave = Math.round(curAll.interest - neuAll.interest) - fee;
  }
  const breakEvenMonths = monthlySave > 0 ? Math.ceil(fee / monthlySave) : null;
  return { part, notRefinanced: x.balance - part, fee, monthlySave, specialSave, lifetimeSave, breakEvenMonths, months: H };
}

export type Check = { label: string; status: "ok" | "fail" | "unknown"; note: string };
export function loanChecks(p: {
  owns_home: boolean; has_mortgage: boolean; home_price: number | null; assets: number | null; employment: string;
  annual_income: number | null; birth_date: string; today: string;
}): Check[] {
  const L = NEWBORN_LOAN;
  const won = (v: number) => `${Math.round(v / 10_000).toLocaleString()}만원`;
  const c: Check[] = [];
  c.push({ label: "1주택 세대주 + 기존 주택담보대출", status: p.owns_home && p.has_mortgage ? "ok" : "fail", note: "1주택자는 대환만 가능" });
  c.push(p.home_price == null
    ? { label: "주택 평가액 9억 이하", status: "unknown", note: "설정에서 주택 가격 입력" }
    : { label: "주택 평가액 9억 이하", status: p.home_price <= L.maxHomePrice ? "ok" : "fail", note: won(p.home_price) });
  if (p.annual_income == null) c.push({ label: "부부합산 소득", status: "unknown", note: "설정에서 소득 입력" });
  else if (p.annual_income <= L.maxIncome) c.push({ label: "부부합산 소득 1.3억 이하", status: "ok", note: won(p.annual_income) });
  else if (p.employment === "dual" && p.annual_income <= L.maxIncomeDual)
    c.push({ label: "부부합산 소득 1.3억 초과~2억 (맞벌이)", status: "unknown", note: "대환에 맞벌이 2억 기준 적용 여부가 공식 안내마다 달라 은행 확인 필요" });
  else c.push({ label: "부부합산 소득 기준", status: "fail", note: `${won(p.annual_income)} — 기준 초과` });
  c.push(p.assets == null
    ? { label: "부부 순자산 5.11억 이하", status: "unknown", note: "집값 − 대출 + 예금 등. 설정에서 자산 입력" }
    : { label: "부부 순자산 5.11억 이하", status: p.assets <= L.maxNetAssets ? "ok" : "fail", note: won(p.assets) });
  c.push({ label: "전용면적 85㎡ 이하", status: "unknown", note: "등기부·건축물대장으로 확인(읍·면 비수도권 100㎡)" });
  const born = p.birth_date <= p.today;
  c.push({ label: "출생 후 2년 이내 신청", status: born ? "ok" : "unknown", note: born ? "" : `출생(예정 ${p.birth_date}) 후 신청 가능 — 태아는 해당 없음` });
  return c;
}
