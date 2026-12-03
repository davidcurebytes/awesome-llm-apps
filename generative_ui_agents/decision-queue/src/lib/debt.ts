import type { DebtSummary, DecisionItem } from "./types";

export function summarizeDebt(
  decisions: DecisionItem[],
  asOf: Date,
  statuses?: Record<string, DecisionItem["status"]>,
): DebtSummary {
  const active = decisions.filter((d) => {
    const status = statuses?.[d.id] ?? d.status;
    return status === "open" || status === "drafted";
  });

  let overdue = 0;
  let due_within_24h = 0;
  let dollars_at_risk = 0;

  for (const d of active) {
    if (d.deadline_at) {
      const hours =
        (new Date(d.deadline_at).getTime() - asOf.getTime()) / (1000 * 60 * 60);
      if (hours < 0) overdue += 1;
      else if (hours <= 24) due_within_24h += 1;
    }
    if (typeof d.dollars_at_risk === "number") {
      dollars_at_risk += d.dollars_at_risk;
    }
  }

  const top = active[0];
  return {
    open: active.length,
    overdue,
    due_within_24h,
    dollars_at_risk,
    top_blocker: top ? `${top.title} — ${top.cost_of_delay}` : null,
  };
}
