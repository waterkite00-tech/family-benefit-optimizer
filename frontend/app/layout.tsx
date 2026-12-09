import type { Metadata, Viewport } from "next";
import "./globals.css";
import { withBase } from "@/lib/base";
import { BottomNav } from "@/components/nav";
import { Onboarding } from "@/components/onboarding";

export const metadata: Metadata = {
  title: "Family Benefit Optimizer",
  description: "임신·출산·육아 정부지원금 최적화",
  manifest: withBase("/manifest.webmanifest"),
  appleWebApp: { capable: true, title: "출산혜택", statusBarStyle: "default" },
  icons: { icon: withBase("/icon.svg"), apple: withBase("/icon.svg") },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#d1386c", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <main className="safe-bottom mx-auto min-h-screen max-w-2xl px-4 pt-4">{children}</main>
        <BottomNav />
        <Onboarding />
      </body>
    </html>
  );
}
