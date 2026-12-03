import type { DecisionItem, ScoreBreakdown } from "./types";

const STAKEHOLDER_WEIGHTS: Array<{ re: RegExp; points: number }> = [
  { re: /@horizon\.vc|partners@|board|investor/i, points: 35 },
  { re: /counsel\.law|legal@|msa|indemnity/i, points: 30 },
  { re: /people@|offer|staff eng/i, points: 28 },
  { re: /finance@|renewals@|billing|databridge/i, points: 24 },
  { re: /eng-leads@|mia@|sales@|customer|acme/i, points: 22 },
  { re: /jordan@|github/i, points: 10 },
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
  if (hours === null) return 12;
  if (hours < 0) return 40;
  if (hours <= 24) return 40;
  if (hours <= 48) return 34;
  if (hours <= 72) return 28;
  if (hours <= 120) return 22;
  if (hours <= 168) return 16;
  return 10;
}

export function scoreConsequence(text: string): number {
  let score = 8;
  if (/series a|board|fundraising|\$220k|220k arr/i.test(text)) score += 28;
  if (/lose|slip|churn|auto-renew|auto-charges|\$48/i.test(text)) score += 18;
  if (/hire|offer|rewrite|launch|p0/i.test(text)) score += 14;
  if (/legal|indemnity|msa|contract/i.test(text)) score += 12;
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

export function scoreDecision(item: DecisionItem, asOf: Date): ScoreBreakdown {
  const blob = `${item.title}\n${item.summary}\n${item.ask}\n${item.consequence}`;
  const deadline = scoreDeadline(item.deadline_at, asOf);
  const consequence = scoreConsequence(blob);
  const stakeholder = scoreStakeholder(item.stakeholders, blob);
  const total = clamp(deadline + consequence + stakeholder);
  return { deadline, consequence, stakeholder, total };
}

export function rankDecisions(
  items: DecisionItem[],
  asOf: Date,
): DecisionItem[] {
  return items
    .map((item) => ({ ...item, score: scoreDecision(item, asOf) }))
    .sort((a, b) => {
      if (b.score.total !== a.score.total) return b.score.total - a.score.total;
      const aDead = a.deadline_at ? new Date(a.deadline_at).getTime() : Infinity;
      const bDead = b.deadline_at ? new Date(b.deadline_at).getTime() : Infinity;
      return aDead - bDead;
    });
}
