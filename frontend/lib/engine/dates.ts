// 날짜는 'YYYY-MM-DD' 문자열로 다룬다(시간대 오류 방지, 사전순 비교 = 날짜순 비교). Python 엔진과 동일한 의미.
export type D = string;
const pad = (n: number, l = 2) => String(n).padStart(l, "0");
export const ymd = (s: D): [number, number, number] => [+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10)];
export const mk = (y: number, m: number, d: number): D => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
const dim = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function addMonths(s: D, n: number): D {
  const [y, m, d] = ymd(s);
  const t = m - 1 + n;
  const yy = y + Math.floor(t / 12);
  const mm = (((t % 12) + 12) % 12) + 1;
  return mk(yy, mm, Math.min(d, dim(yy, mm)));
}
export function monthsBetween(a: D, b: D): number {
  if (b < a) return -monthsBetween(b, a);
  const [ay, am, ad] = ymd(a);
  const [by, bm, bd] = ymd(b);
  let m = (by - ay) * 12 + (bm - am);
  if (bd < ad) m -= 1;
  return m;
}
export function addDays(s: D, n: number): D {
  const [y, m, d] = ymd(s);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return mk(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
export function daysBetween(a: D, b: D): number {
  const [ay, am, ad] = ymd(a);
  const [by, bm, bd] = ymd(b);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}
export const firstOfMonth = (s: D): D => s.slice(0, 8) + "01";
export const pregnancyStart = (due: D) => addDays(due, -280);
export const pregnancyConfirm = (due: D) => addDays(pregnancyStart(due), 42);
export const maxD = (...xs: D[]) => xs.reduce((a, b) => (a > b ? a : b));
export const minD = (...xs: D[]) => xs.reduce((a, b) => (a < b ? a : b));
export function todayKST(): D {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
/** Python round()(은행가 반올림)과 같은 결과 */
export function pyRound(x: number): number {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}
export const comma = (n: number) => Math.trunc(n).toLocaleString("en-US");
