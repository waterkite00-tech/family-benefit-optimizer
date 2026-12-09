import type { D } from "./dates";
export interface Stay { region_code: string; start: D; end: D | null }
export type Parents = Record<string, string | null>;

export function isWithin(code: string, scope: string, parents: Parents): boolean {
  let cur: string | null | undefined = code;
  for (let i = 0; cur != null && i < 10; i++) {
    if (cur === scope) return true;
    cur = parents[cur];
  }
  return false;
}
export function continuousInScope(stays: Stay[], scope: string, d: D, parents: Parents): [D, D | null] | null {
  const o = [...stays].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const idx = o.findIndex((s) => s.start <= d && (s.end == null || d < s.end) && isWithin(s.region_code, scope, parents));
  if (idx < 0) return null;
  let start = o[idx].start;
  let i = idx;
  while (i > 0 && o[i - 1].end === o[i].start && isWithin(o[i - 1].region_code, scope, parents)) {
    i--;
    start = o[i].start;
  }
  let end = o[idx].end;
  let j = idx;
  while (end != null && j + 1 < o.length && o[j + 1].start === end && isWithin(o[j + 1].region_code, scope, parents)) {
    j++;
    end = o[j].end;
  }
  return [start, end];
}
