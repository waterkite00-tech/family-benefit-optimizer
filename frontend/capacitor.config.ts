import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.familybenefit.optimizer", // App Store Connect 번들 ID 와 같아야 함(출시 전 본인 도메인 기반으로 변경 권장)
  appName: "출산혜택",
  webDir: "out",
  ios: { contentInset: "always", scheme: "출산혜택" },
};
export default config;
