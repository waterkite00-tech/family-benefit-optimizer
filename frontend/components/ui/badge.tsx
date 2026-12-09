import { cn } from "@/lib/utils";
const tones: Record<string, string> = {
  default: "bg-muted text-foreground",
  green: "bg-emerald-100 text-emerald-800",
  red: "bg-red-100 text-red-700",
  amber: "bg-amber-100 text-amber-800",
  blue: "bg-sky-100 text-sky-800",
  violet: "bg-violet-100 text-violet-800",
};
export function Badge({ tone = "default", className, children }: { tone?: string; className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium", tones[tone], className)}>{children}</span>;
}
export const statusTone = (s: string) =>
  ({ eligible: "green", feasible: "green", ineligible: "red", infeasible: "red", unknown: "amber", partial: "amber", exclusive_lost: "violet" })[s] ?? "default";
export const dataTone = (s: string) =>
  ({ VERIFIED: "green", SAMPLE_UNVERIFIED: "blue", TEST_FICTIONAL: "violet", COLLECTED_NEEDS_REVIEW: "amber" })[s] ?? "default";
