"use client";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { perkStatus, perksFor, type PerkStatus } from "@/lib/perks";

const ORDER: PerkStatus[] = ["now", "always", "soon", "after_birth", "conditional", "passed"];
export const TONE: Record<PerkStatus, string> = { now: "green", always: "green", soon: "blue", after_birth: "violet", conditional: "amber", passed: "default" };

export function usePerks() {
  const [ctx, setCtx] = useState<any>(null);
  useEffect(() => {
    Promise.all([api("/profile"), api("/regions?limit=1000")]).then(([p, rs]) =>
      setCtx({ region: p.current_region_code, parents: Object.fromEntries(rs.map((r: any) => [r.code, r.parent_code])), stage: p.pregnancy_stage, birth: p.computed.birth_date, today: p.computed.today }),
    );
  }, []);
  return useMemo(() => {
    if (!ctx) return null;
    return perksFor(ctx.region, ctx.parents)
      .map((k) => ({ k, s: perkStatus(k, ctx) }))
      .sort((a, b) => ORDER.indexOf(a.s.status) - ORDER.indexOf(b.s.status));
  }, [ctx]);
}

