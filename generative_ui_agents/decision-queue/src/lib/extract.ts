import type {
  CalendarEvent,
  DecisionItem,
  InboxMessage,
  ScoreBreakdown,
} from "./types";

const NOISE_LABELS = new Set(["NEWSLETTER", "PROMOTIONS", "SOCIAL"]);

const DECISION_PATTERNS: RegExp[] = [
  /\b(confirm|approve|approval|decide|decision|yes\/no|pick one|choose|rsvp|reply with)\b/i,
  /\b(need your|needs your|awaiting your|waiting on your)\b/i,
  /\b(offer|renewal|downgrade|cancel|carve-out|prioritization|freeze)\b/i,
];

const DEADLINE_PATTERNS: Array<{ re: RegExp; daysFromAsOf?: number; weekday?: number }> = [
  { re: /\btoday\b/i, daysFromAsOf: 0 },
  { re: /\bby\s+eod\b/i, daysFromAsOf: 0 },
  { re: /\btomorrow\b/i, daysFromAsOf: 1 },
  { re: /\bthursday\b/i, weekday: 4 },
  { re: /\bwed(?:nesday)?\b/i, weekday: 3 },
  { re: /\bin\s+(\d+)\s+days?\b/i },
  { re: /\bexpires?\s+(?:on\s+)?(\w+)/i },
];

function emptyScore(): ScoreBreakdown {
  return { deadline: 0, consequence: 0, stakeholder: 0, total: 0 };
}

function looksLikeDecision(text: string): boolean {
  return DECISION_PATTERNS.some((re) => re.test(text));
}

function nextWeekday(asOf: Date, weekday: number): Date {
  const d = new Date(asOf);
  const delta = (weekday - d.getUTCDay() + 7) % 7;
  d.setUTCDate(d.getUTCDate() + (delta === 0 ? 0 : delta));
  d.setUTCHours(17, 0, 0, 0);
  return d;
}

export function inferDeadline(text: string, asOf: Date): string | null {
  const lower = text.toLowerCase();

  if (/\bmay\s+17\b/i.test(text)) {
    const d = new Date(Date.UTC(asOf.getUTCFullYear(), 4, 17, 17, 0, 0));
    return d.toISOString();
  }

  for (const pattern of DEADLINE_PATTERNS) {
    const match = text.match(pattern.re);
    if (!match) continue;
    if (typeof pattern.daysFromAsOf === "number") {
      const d = new Date(asOf);
      d.setUTCDate(d.getUTCDate() + pattern.daysFromAsOf);
      d.setUTCHours(17, 0, 0, 0);
      return d.toISOString();
    }
    if (typeof pattern.weekday === "number") {
      return nextWeekday(asOf, pattern.weekday).toISOString();
    }
    if (match[1] && /^\d+$/.test(match[1])) {
      const d = new Date(asOf);
      d.setUTCDate(d.getUTCDate() + Number(match[1]));
      d.setUTCHours(17, 0, 0, 0);
      return d.toISOString();
    }
  }

  if (/\bthursday\b/.test(lower)) {
    return nextWeekday(asOf, 4).toISOString();
  }
  return null;
}

function firstAsk(body: string): string {
  const sentences = body
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const hit = sentences.find((s) => looksLikeDecision(s) || s.includes("?"));
  return hit ?? sentences[sentences.length - 1] ?? body.slice(0, 160);
}

function consequenceFrom(text: string): string {
  if (/series a|board|arr slide/i.test(text)) {
    return "Slips board / fundraising timeline if unanswered.";
  }
  if (/offer|competing offer|slip the ingestion/i.test(text)) {
    return "Lose a key hire and delay a critical rewrite.";
  }
  if (/renewal|auto-charges|\$48,000/i.test(text)) {
    return "Auto-renews a large discretionary contract.";
  }
  if (/\$220k|indemnity|msa/i.test(text)) {
    return "Blocks $220k ARR close or extends legal negotiation.";
  }
  if (/sso|offline|p0|priorit/i.test(text)) {
    return "Mis-prioritization risks launch and churn.";
  }
  if (/rsvp|attendance|needsaction/i.test(text)) {
    return "Unclear attendance blocks prep for others.";
  }
  return "Open ask that blocks someone else's next step.";
}

function suggestedActions(text: string): string[] {
  if (/confirm|freeze|yes\/no/i.test(text)) {
    return ["Approve & reply", "Request changes", "Snooze"];
  }
  if (/approve|offer|pass|carve-out/i.test(text)) {
    return ["Approve", "Reject / pass", "Ask a clarifying question"];
  }
  if (/downgrade|cancel|renewal|confirm/i.test(text)) {
    return ["Confirm renewal", "Downgrade", "Cancel"];
  }
  if (/pick one|p0|priorit/i.test(text)) {
    return ["Choose option A", "Choose option B", "Defer with note"];
  }
  if (/rsvp|needsaction|attendance/i.test(text)) {
    return ["Accept", "Decline", "Tentative"];
  }
  return ["Draft reply", "Mark done", "Snooze"];
}

export function extractFromEmail(
  message: InboxMessage,
  asOf: Date,
): DecisionItem | null {
  if (message.labels.some((l) => NOISE_LABELS.has(l))) {
    return null;
  }

  const blob = `${message.subject}\n${message.body}`;
  if (!looksLikeDecision(blob)) {
    return null;
  }

  const stakeholders = [
    message.from.name || message.from.email,
    ...message.cc.map((e) => e.split("@")[0] ?? e),
  ];

  return {
    id: `dec_email_${message.id}`,
    title: message.subject.replace(/^re:\s*/i, "").trim(),
    summary: message.body.slice(0, 220).trim(),
    ask: firstAsk(message.body),
    source_kind: "email",
    source_id: message.id,
    source_label: `Email · ${message.from.name}`,
    stakeholders,
    deadline_at: inferDeadline(blob, asOf),
    consequence: consequenceFrom(blob),
    score: emptyScore(),
    status: "open",
    suggested_actions: suggestedActions(blob),
    draft_subject: `Re: ${message.subject}`,
    draft_to: [message.from.email],
  };
}

export function extractFromCalendar(
  event: CalendarEvent,
  asOf: Date,
): DecisionItem | null {
  const blob = `${event.title}\n${event.description}\n${event.response_status}`;
  const needsRsvp = event.response_status === "needsAction";
  const hasDecisionLanguage = looksLikeDecision(blob);

  if (!needsRsvp && !hasDecisionLanguage) {
    return null;
  }
  if (/personal|yoga|focus time/i.test(event.title) && !needsRsvp) {
    return null;
  }

  const ask = needsRsvp
    ? `RSVP to "${event.title}" and bring any prep decisions noted on the invite.`
    : firstAsk(event.description || event.title);

  return {
    id: `dec_cal_${event.id}`,
    title: needsRsvp ? `RSVP: ${event.title}` : event.title,
    summary: event.description || "Calendar event requiring a decision.",
    ask,
    source_kind: "calendar",
    source_id: event.id,
    source_label: `Calendar · ${new Date(event.starts_at).toUTCString()}`,
    stakeholders: event.attendees,
    deadline_at: event.starts_at,
    consequence: consequenceFrom(blob),
    score: emptyScore(),
    status: "open",
    suggested_actions: suggestedActions(needsRsvp ? "rsvp needsAction" : blob),
    draft_subject: `Re: ${event.title}`,
    draft_to: [event.organizer],
  };
}
