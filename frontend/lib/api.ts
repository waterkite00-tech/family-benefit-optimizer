// NEXT_PUBLIC_MODE=device(앱스토어용) 이면 폰 안에서 처리, 아니면 FastAPI 서버 호출(관리자·개발용).
import { localApi } from "./local-api";
export const DEVICE_MODE = process.env.NEXT_PUBLIC_MODE === "device";

export async function api<T = any>(path: string, init?: RequestInit): Promise<T> {
  if (DEVICE_MODE) {
    try {
      return await localApi(path, init);
    } catch (e: any) {
      throw new Error(e?.message || String(e));
    }
  }
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`${res.status} ${t.slice(0, 300)}`);
  }
  return res.json();
}
export const put = (p: string, body: unknown) => api(p, { method: "PUT", body: JSON.stringify(body) });
export const post = (p: string, body?: unknown) => api(p, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
export const patch = (p: string, body: unknown) => api(p, { method: "PATCH", body: JSON.stringify(body) });
