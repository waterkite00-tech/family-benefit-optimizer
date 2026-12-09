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
