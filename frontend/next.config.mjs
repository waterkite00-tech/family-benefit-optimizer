/**
 * 두 가지 빌드:
 *  - 서버 모드(기본): /api 를 FastAPI 로 프록시(관리자·개발용 PWA)
 *  - 기기 모드(NEXT_PUBLIC_MODE=device): 정적 export → Capacitor iOS 앱에 포함. 계산·저장 모두 폰 안에서.
 */
const DEVICE = process.env.NEXT_PUBLIC_MODE === "device";
const API_INTERNAL = process.env.API_INTERNAL || "http://localhost:8000";
const nextConfig = DEVICE
  ? { output: "export", trailingSlash: true, images: { unoptimized: true }, basePath: process.env.NEXT_PUBLIC_BASE_PATH || "" }
  : {
      output: "standalone",
      async rewrites() {
        return [{ source: "/api/:path*", destination: `${API_INTERNAL}/api/:path*` }];
      },
    };
export default nextConfig;
