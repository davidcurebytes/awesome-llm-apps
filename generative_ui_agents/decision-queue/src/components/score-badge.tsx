import { scoreTone } from "@/lib/utils";

const STYLES = {
  critical: "bg-rose-100 text-rose-900 ring-rose-200",
  high: "bg-amber-100 text-amber-950 ring-amber-200",
  medium: "bg-sky-100 text-sky-950 ring-sky-200",
  low: "bg-stone-100 text-stone-700 ring-stone-200",
} as const;

export function ScoreBadge({
  total,
  label = "debt",
}: {
  total: number;
  label?: string;
}) {
  const tone = scoreTone(total);
  return (
    <span
      className={`inline-flex items-baseline gap-1 rounded-md px-2.5 py-1 text-sm font-semibold ring-1 ring-inset ${STYLES[tone]}`}
      title="Composite of deadline + consequence + stakeholder + aging"
    >
      <span className="text-[10px] font-medium uppercase tracking-wide opacity-70">
        {label}
      </span>
      {total}
    </span>
  );
}
