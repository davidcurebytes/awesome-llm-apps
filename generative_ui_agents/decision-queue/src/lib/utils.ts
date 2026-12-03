export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function formatDeadline(iso: string | null, asOf: string): string {
  if (!iso) return "No hard deadline";
  const ms = new Date(iso).getTime() - new Date(asOf).getTime();
  const hours = ms / (1000 * 60 * 60);
  if (hours < -48) return `Overdue ${Math.ceil(Math.abs(hours) / 24)}d`;
  if (hours < 0) return `Overdue ${Math.ceil(Math.abs(hours))}h`;
  if (hours <= 12) return `Due in ${Math.ceil(hours)}h`;
  if (hours <= 24) return "Due within 24h";
  if (hours <= 48) return "Due within 2 days";
  if (hours <= 72) return "Due within 3 days";
  const days = Math.ceil(hours / 24);
  return `Due in ~${days} days`;
}

export function formatDollars(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `$${Math.round(n / 1000)}k`;
  return `$${n}`;
}

export function scoreTone(total: number): "critical" | "high" | "medium" | "low" {
  if (total >= 85) return "critical";
  if (total >= 70) return "high";
  if (total >= 50) return "medium";
  return "low";
}

export function snoozeUntilIso(hoursFromNow: number, asOf = new Date()): string {
  return new Date(asOf.getTime() + hoursFromNow * 3600 * 1000).toISOString();
}
