"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { App as CapApp } from "@capacitor/app";
import { isNative } from "@/lib/native";
import { withBase } from "@/lib/base";
import { Home, ListChecks, HeartPulse, TrendingUp, Settings, Briefcase } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEffect } from "react";

const items = [
  { href: "/", label: "홈", icon: Home },
  { href: "/checklist", label: "체크리스트", icon: ListChecks },
  { href: "/status", label: "산모 상태", icon: HeartPulse },
  { href: "/optimize", label: "혜택", icon: TrendingUp },
  { href: "/work", label: "직장 제도", icon: Briefcase },
  { href: "/settings", label: "설정", icon: Settings },
];

export function BottomNav() {
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    // 위젯 탭(fbo://checklist?view=today) → 해당 화면으로 이동
    if (!isNative()) return;
    const h = CapApp.addListener("appUrlOpen", ({ url }) => {
      const u = new URL(url);
      router.push(`/${u.host}/${u.search}`);
    });
    return () => {
      h.then((x) => x.remove());
    };
  }, [router]);
  useEffect(() => {
    if (!isNative() && "serviceWorker" in navigator) navigator.serviceWorker.register(withBase("/sw.js")).catch(() => {});
  }, []);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t bg-white/95 backdrop-blur" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="mx-auto grid max-w-2xl grid-cols-6">
        {items.map(({ href, label, icon: Icon }) => {
          const on = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link key={href} href={href} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px]", on ? "text-primary" : "text-muted-foreground")}>
              <Icon size={20} />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
