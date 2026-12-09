// GitHub Pages 처럼 하위 경로(/family-benefit-optimizer)에 배포될 때 정적 파일 경로 보정
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
export const withBase = (p: string) => `${BASE}${p}`;
