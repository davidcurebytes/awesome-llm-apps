import type { DecisionItem, ScoreBreakdown } from "./types";

const STAKEHOLDER_WEIGHTS: Array<{ re: RegExp; points: number }> = [
  { re: /@horizon\.vc|partners@|board|investor|vc\.com/i, points: 35 },
  { re: /counsel\.law|legal@|msa|indemnity|@.*law/i, points: 30 },
  { re: /people@|offer|staff eng|recruiting/i, points: 28 },
  { re: /finance@|renewals@|billing|databridge|procurement/i, points: 24 },
  { re: /eng-leads@|mia@|sales@|customer|acme|cs@/i, points: 22 },
  { re: /ceo@|founder|exec/i, points: 26 },
  { re: /jordan@|github|notifications@/i, points: 10 },
];

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n));
}

function hoursUntil(deadline: string | null, asOf: Date): number | null {
  if (!deadline) return null;
  return (new Date(deadline).getTime() - asOf.getTime()) / (1000 * 60 * 60);
}

export function scoreDeadline(deadlineAt: string | null, asOf: Date): number {
  const hours = hoursUntil(deadlineAt, asOf);
  if (hours === null) return 10;
  if (hours < -48) return 40; // badly overdue
  if (hours < 0) return 38;
  if (hours <= 12) return 40;
  if (hours <= 24) return 36;
  if (hours <= 48) return 30;
  if (hours <= 72) return 24;
  if (hours <= 120) return 18;
  if (hours <= 168) return 12;
  return 8;
}

export function scoreConsequence(text: string, dollarsAtRisk?: number | null): number {
  let score = 6;
  if (typeof dollarsAtRisk === "number" && dollarsAtRisk > 0) {
    if (dollarsAtRisk >= 100_000) score += 28;
    else if (dollarsAtRisk >= 40_000) score += 22;
    else if (dollarsAtRisk >= 10_000) score += 16;
    else score += 10;
  }
  if (/series a|board|fundraising|\$220k|220k arr/i.test(text)) score += 24;
  if (/lose|slip|churn|auto-renew|auto-charges|\$48/i.test(text)) score += 16;
  if (/hire|offer|rewrite|launch|p0|competing offer/i.test(text)) score += 14;
  if (/legal|indemnity|msa|contract|pricing exception/i.test(text)) score += 12;
  if (/rsvp|attendance/i.test(text)) score += 6;
  return clamp(score, 0, 40);
}

export function scoreStakeholder(stakeholders: string[], blob: string): number {
  const hay = `${stakeholders.join(" ")} ${blob}`;
  let best = 8;
  for (const rule of STAKEHOLDER_WEIGHTS) {
    if (rule.re.test(hay)) best = Math.max(best, rule.points);
  }
  return clamp(best, 0, 35);
}

/** Aging: unanswered decision debt sitting in the queue without movement. */
export function scoreAging(receivedAt: string | null | undefined, asOf: Date): number {
  if (!receivedAt) return 0;
  const hours =
    (asOf.getTime() - new Date(receivedAt).getTime()) / (1000 * 60 * 60);
  if (hours < 24) return 0;
  if (hours < 48) return 4;
  if (hours < 96) return 8;
  if (hours < 168) return 12;
  return 15;
}

export function scoreDecision(item: DecisionItem, asOf: Date): ScoreBreakdown {
  const blob = `${item.title}\n${item.summary}\n${item.ask}\n${item.consequence}\n${item.cost_of_delay}`;
  const deadline = scoreDeadline(item.deadline_at, asOf);
  const consequence = scoreConsequence(blob, item.dollars_at_risk);
  const stakeholder = scoreStakeholder(item.stakeholders, blob);
  const aging = scoreAging(item.received_at, asOf);
  // Soft cap: aging can push total but keep within 100.
  const total = clamp(deadline + consequence + stakeholder + aging);
  return { deadline, consequence, stakeholder, aging, total };
}

export function buildWhyNow(item: DecisionItem, asOf: Date): string {
  const hours = hoursUntil(item.deadline_at, asOf);
  const parts: string[] = [];

  if (hours !== null) {
    if (hours < 0) {
      parts.push(`Overdue by ${Math.ceil(Math.abs(hours))}h`);
    } else if (hours <= 24) {
      parts.push(`Hard deadline within ${Math.ceil(hours)}h`);
    } else {
      parts.push(`Deadline in ~${Math.ceil(hours / 24)}d`);
    }
  }

  if (item.dollars_at_risk && item.dollars_at_risk > 0) {
    parts.push(`$${item.dollars_at_risk.toLocaleString("en-US")} at risk`);
  }

  if (item.received_at) {
    const ageH =
      (asOf.getTime() - new Date(item.received_at).getTime()) / (1000 * 60 * 60);
    if (ageH >= 48) {
      parts.push(`sitting unanswered ${Math.floor(ageH / 24)}d`);
    }
  }

  if (parts.length === 0) {
    return item.cost_of_delay || item.consequence;
  }
  return parts.join(" · ");
}

export function rankDecisions(
  items: DecisionItem[],
  asOf: Date,
): DecisionItem[] {
  return items
    .map((item) => {
      const score = scoreDecision(item, asOf);
      return {
        ...item,
        score,
        why_now: item.why_now || buildWhyNow(item, asOf),
      };
    })
    .sort((a, b) => {
      if (b.score.total !== a.score.total) return b.score.total - a.score.total;
      const aDead = a.deadline_at ? new Date(a.deadline_at).getTime() : Infinity;
      const bDead = b.deadline_at ? new Date(b.deadline_at).getTime() : Infinity;
      if (aDead !== bDead) return aDead - bDead;
      const a$ = a.dollars_at_risk ?? 0;
      const b$ = b.dollars_at_risk ?? 0;
      return b$ - a$;
    });
}
