// iOS 네이티브 기능(Swift 플러그인) 연결. 웹에서는 안전하게 아무 것도 하지 않는다.
import { Capacitor, registerPlugin } from "@capacitor/core";

interface WidgetBridgePlugin {
  setData(o: { json: string }): Promise<void>;
  consumePending(): Promise<{ keys: string[] }>;
}
interface StorePlugin {
  products(o: { ids: string[] }): Promise<{ products: { id: string; displayName: string; displayPrice: string; description: string }[] }>;
  purchase(o: { id: string }): Promise<{ status: "purchased" | "pending" | "cancelled" }>;
  entitlements(): Promise<{ ids: string[] }>;
  restore(): Promise<{ ids: string[] }>;
}
export const WidgetBridge = registerPlugin<WidgetBridgePlugin>("WidgetBridge");
export const Store = registerPlugin<StorePlugin>("Store");
export const isNative = () => typeof window !== "undefined" && Capacitor.isNativePlatform();
export const PREMIUM_PRODUCT_ID = "com.familybenefit.optimizer.premium"; // App Store Connect 에 같은 ID 로 비소모성 상품 등록

export async function pushWidget(data: unknown) {
  if (!isNative()) return;
  try {
    await WidgetBridge.setData({ json: JSON.stringify(data) });
  } catch {
    /* 위젯 미설치 등 — 무시 */
  }
}
