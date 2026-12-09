import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
export const won = (n: number | null | undefined) =>
  n == null ? "—" : `${Math.round(n).toLocaleString("ko-KR")}원`;
export const man = (n: number | null | undefined) =>
  n == null ? "—" : `${(n / 10000).toLocaleString("ko-KR", { maximumFractionDigits: 0 })}만원`;
export const fmtDate = (s?: string | null) => (s ? s.replaceAll("-", ".") : "—");
export const STATUS_LABEL: Record<string, string> = {
  eligible: "충족",
  ineligible: "불충족",
  unknown: "판단불가",
  exclusive_lost: "중복불가",
  separate: "별도계산",
  feasible: "충족 가능",
  partial: "일부 수령",
  infeasible: "충족 불가",
};
export const STAGE_LABEL: Record<string, string> = {
  planning: "임신 준비",
  pregnant: "임신 중",
  postpartum: "출산 후",
  ended: "임신 종료",
};
export const MODE_LABEL: Record<string, string> = {
  baseline: "현 거주 유지",
  household: "가구 전체 전입",
  mother_child: "모·자녀만 전입",
};
