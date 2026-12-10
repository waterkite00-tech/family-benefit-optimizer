// 기기 저장소: iOS 앱에서는 Capacitor Preferences(UserDefaults — OS가 임의로 지우지 않음), 웹에서는 localStorage.
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

const native = () => typeof window !== "undefined" && Capacitor.isNativePlatform();
export async function getJSON<T>(key: string, fallback: T): Promise<T> {
  const raw = native() ? (await Preferences.get({ key })).value : localStorage.getItem(key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
export async function setJSON(key: string, value: unknown): Promise<void> {
  const raw = JSON.stringify(value);
  if (native()) await Preferences.set({ key, value: raw });
  else localStorage.setItem(key, raw);
}
export async function clearAll(): Promise<void> {
  if (native()) await Preferences.clear();
  else Object.keys(localStorage).filter((k) => k.startsWith("fbo.")).forEach((k) => localStorage.removeItem(k));
}

// ── 백업/복원: 입력한 정보 전체를 파일 하나로 (서버 없이 기기에서만)
const SKIP = new Set(["fbo.dataset", "fbo.premium"]); // 정책 데이터는 다시 받으면 되고, 결제 상태는 스토어에서 복원
const isMine = (k: string) => k.startsWith("fbo.") && !SKIP.has(k);
export const BACKUP_KIND = "fbo-backup";
export interface Backup { kind: string; version: 1; created_at: string; data: Record<string, string> }

export async function exportAll(): Promise<Backup> {
  const data: Record<string, string> = {};
  for (const k of Object.keys(localStorage)) if (isMine(k)) data[k] = localStorage.getItem(k)!;
  if (native()) {
    const { keys } = await Preferences.keys();
    for (const k of keys) if (isMine(k)) { const v = (await Preferences.get({ key: k })).value; if (v != null) data[k] = v; }
  }
  return { kind: BACKUP_KIND, version: 1, created_at: new Date().toISOString(), data };
}

export function parseBackup(text: string): Backup {
  let b: any;
  try { b = JSON.parse(text); } catch { throw new Error("백업 파일이 아니에요(JSON 아님)"); }
  if (!b || b.kind !== BACKUP_KIND || typeof b.data !== "object") throw new Error("이 앱의 백업 파일이 아니에요");
  for (const [k, v] of Object.entries(b.data)) if (!isMine(k) || typeof v !== "string") throw new Error("백업 파일 형식이 올바르지 않아요");
  return b as Backup;
}

/** 현재 기기의 입력 정보를 백업 내용으로 교체 */
export async function importAll(b: Backup): Promise<number> {
  for (const k of Object.keys(localStorage)) if (isMine(k)) localStorage.removeItem(k);
  if (native()) { const { keys } = await Preferences.keys(); for (const k of keys) if (isMine(k)) await Preferences.remove({ key: k }); }
  for (const [k, v] of Object.entries(b.data)) {
    localStorage.setItem(k, v);
    if (native()) await Preferences.set({ key: k, value: v });
  }
  return Object.keys(b.data).length;
}
