import type {
  CalendarEvent,
  DecisionItem,
  InboxMessage,
  NextAction,
  ScoreBreakdown,
} from "./types";

const NOISE_LABELS = new Set(["NEWSLETTER", "PROMOTIONS", "SOCIAL", "CATEGORY_PROMOTIONS", "CATEGORY_SOCIAL", "CATEGORY_UPDATES"]);

const DECISION_PATTERNS: RegExp[] = [
  /\b(confirm|approve|approval|decide|decision|yes\/no|pick one|choose|rsvp|reply with)\b/i,
  /\b(need your|needs your|awaiting your|waiting on your|your call|your sign-off)\b/i,
  /\b(offer|renewal|downgrade|cancel|carve-out|prioritization|freeze|exception|sign[- ]off)\b/i,
];

const DEADLINE_PATTERNS: Array<{ re: RegExp; daysFromAsOf?: number; weekday?: number }> = [
  { re: /\btoday\b/i, daysFromAsOf: 0 },
  { re: /\bby\s+eod\b/i, daysFromAsOf: 0 },
  { re: /\btomorrow\b/i, daysFromAsOf: 1 },
  { re: /\bthursday\b/i, weekday: 4 },
  { re: /\bwed(?:nesday)?\b/i, weekday: 3 },
  { re: /\bfriday\b/i, weekday: 5 },
  { re: /\bin\s+(\d+)\s+days?\b/i },
  { re: /\bexpires?\s+(?:on\s+)?(\w+)/i },
];

function emptyScore(): ScoreBreakdown {
  return { deadline: 0, consequence: 0, stakeholder: 0, aging: 0, total: 0 };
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

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

export function inferDeadline(text: string, asOf: Date): string | null {
  const monthDay = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})\b/i,
  );
  if (monthDay) {
    const month = MONTHS[monthDay[1]!.toLowerCase()];
    const day = Number(monthDay[2]);
    if (month !== undefined && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(asOf.getUTCFullYear(), month, day, 17, 0, 0));
      // If the date already passed this year relative to asOf by >30d, assume next year.
      if (d.getTime() < asOf.getTime() - 30 * 24 * 3600 * 1000) {
        d.setUTCFullYear(d.getUTCFullYear() + 1);
      }
      return d.toISOString();
    }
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

function dollarsAtRisk(text: string): number | null {
  const money = text.match(/\$([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)\s*(k|m)?/i);
  if (!money) {
    const bare = text.match(/\b([0-9]{2,3})k\s+arr\b/i);
    if (bare) return Number(bare[1]) * 1000;
    return null;
  }
  let n = Number(money[1]!.replace(/,/g, ""));
  const suffix = (money[2] || "").toLowerCase();
  if (suffix === "k") n *= 1000;
  if (suffix === "m") n *= 1_000_000;
  return n;
}

function consequenceFrom(text: string): { consequence: string; cost_of_delay: string } {
  if (/series a|board|arr slide|fundraising/i.test(text)) {
    return {
      consequence: "Slips the board / Series A timeline if the deck isn't locked.",
      cost_of_delay: "Board slip → fundraising timeline risk",
    };
  }
  if (/offer|competing offer|ingestion rewrite/i.test(text)) {
    return {
      consequence: "Lose a key hire and slip the ingestion rewrite ~6 weeks.",
      cost_of_delay: "Lose hire + ~6 weeks rewrite slip",
    };
  }
  if (/renewal|auto-charges|\$48,000|databridge/i.test(text)) {
    return {
      consequence: "Auto-renews a $48k discretionary contract you may not want.",
      cost_of_delay: "$48k auto-charge if ignored",
    };
  }
  if (/\$220k|indemnity|msa/i.test(text)) {
    return {
      consequence: "Blocks the $220k ARR close or adds 2–3 weeks of legal lag.",
      cost_of_delay: "$220k ARR blocked / +2–3w legal",
    };
  }
  if (/sso|offline|p0|priorit/i.test(text)) {
    return {
      consequence: "Wrong P0 risks Acme launch and pilot churn.",
      cost_of_delay: "Launch / churn if mis-prioritized",
    };
  }
  if (/pricing exception|discount|enterprise quote/i.test(text)) {
    return {
      consequence: "Deal stalls while the prospect waits on pricing sign-off.",
      cost_of_delay: "Deal stall while prospect waits",
    };
  }
  if (/rsvp|attendance|needsaction/i.test(text)) {
    return {
      consequence: "Unclear attendance blocks prep for others on the invite.",
      cost_of_delay: "Blocks meeting prep for others",
    };
  }
  return {
    consequence: "Open ask that blocks someone else's next step.",
    cost_of_delay: "Blocks someone else's next step",
  };
}

/** PRD flow 5.2: every card exposes decisive + clarify/defer + snooze paths. */
function withUniversalActions(actions: NextAction[]): NextAction[] {
  const next = [...actions];
  const hasClarify = next.some((a) => a.kind === "draft" && a.tone === "clarify");
  const hasDefer = next.some((a) => a.kind === "draft" && a.tone === "defer");
  const hasSnooze = next.some((a) => a.kind === "snooze");

  if (!hasClarify) {
    next.push({
      id: "clarify",
      label: "Clarify first",
      kind: "draft",
      tone: "clarify",
      intent: "generic_clarify",
    });
  }
  if (!hasDefer) {
    next.push({
      id: "defer",
      label: "Defer with note",
      kind: "draft",
      tone: "defer",
      intent: "generic_defer",
    });
  }
  if (!hasSnooze) {
    next.push({ id: "snooze", label: "Snooze", kind: "snooze" });
  }
  return next;
}

function buildNextActions(text: string): NextAction[] {
  if (/board deck|freeze|arr slide/i.test(text)) {
    return withUniversalActions([
      { id: "freeze", label: "Freeze deck & reply", kind: "draft", tone: "decisive", intent: "freeze_deck", primary: true },
      { id: "clarify", label: "Ask what still changes", kind: "draft", tone: "clarify", intent: "clarify_blockers" },
      { id: "snooze", label: "Snooze until tonight", kind: "snooze" },
    ]);
  }
  if (/staff eng|offer|sam|approve \/ pass|approve\/pass/i.test(text)) {
    return withUniversalActions([
      { id: "approve_offer", label: "Approve offer", kind: "draft", tone: "decisive", intent: "approve_offer", primary: true },
      { id: "pass", label: "Pass with note", kind: "draft", tone: "decisive", intent: "pass_offer" },
      { id: "clarify", label: "Ask one clarifying Q", kind: "draft", tone: "clarify", intent: "clarify_offer" },
    ]);
  }
  if (/renewal|downgrade|cancel|databridge|auto-charges/i.test(text)) {
    return withUniversalActions([
      { id: "downgrade", label: "Downgrade to Starter", kind: "draft", tone: "decisive", intent: "downgrade", primary: true },
      { id: "confirm", label: "Confirm Pro renewal", kind: "draft", tone: "decisive", intent: "confirm_renewal" },
      { id: "cancel", label: "Cancel", kind: "draft", tone: "decisive", intent: "cancel_renewal" },
    ]);
  }
  if (/pick one|p0|priorit|sso|offline/i.test(text)) {
    return withUniversalActions([
      { id: "sso", label: "SSO = P0", kind: "draft", tone: "decisive", intent: "sso_p0", primary: true },
      { id: "offline", label: "Offline = P0", kind: "draft", tone: "decisive", intent: "offline_p0" },
      { id: "defer", label: "Defer with note", kind: "draft", tone: "defer", intent: "defer_priority" },
    ]);
  }
  if (/indemnity|msa|carve-out/i.test(text)) {
    return withUniversalActions([
      { id: "approve_carveout", label: "Approve carve-out", kind: "draft", tone: "decisive", intent: "approve_carveout", primary: true },
      { id: "reject", label: "Reject / hold line", kind: "draft", tone: "decisive", intent: "reject_carveout" },
      { id: "clarify", label: "Ask legal for options", kind: "draft", tone: "clarify", intent: "clarify_legal" },
    ]);
  }
  if (/pricing exception|discount/i.test(text)) {
    return withUniversalActions([
      { id: "approve_exception", label: "Approve exception", kind: "draft", tone: "decisive", intent: "approve_exception", primary: true },
      { id: "counter", label: "Counter-offer terms", kind: "draft", tone: "decisive", intent: "counter_exception" },
      { id: "done", label: "Mark decided elsewhere", kind: "done" },
    ]);
  }
  if (/rsvp|needsaction|attendance/i.test(text)) {
    return withUniversalActions([
      { id: "accept", label: "Accept & reply", kind: "draft", tone: "decisive", intent: "rsvp_accept", primary: true },
      { id: "decline", label: "Decline", kind: "draft", tone: "decisive", intent: "rsvp_decline" },
      { id: "tentative", label: "Tentative", kind: "draft", tone: "defer", intent: "rsvp_tentative" },
    ]);
  }
  return withUniversalActions([
    { id: "decide", label: "Draft decisive reply", kind: "draft", tone: "decisive", intent: "generic_decide", primary: true },
    { id: "clarify", label: "Draft clarifying ask", kind: "draft", tone: "clarify", intent: "generic_clarify" },
    { id: "snooze", label: "Snooze", kind: "snooze" },
  ]);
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

  const { consequence, cost_of_delay } = consequenceFrom(blob);
  const next_actions = buildNextActions(blob);
  const dollars = dollarsAtRisk(blob);

  return {
    id: `dec_email_${message.id}`,
    title: message.subject.replace(/^re:\s*/i, "").trim(),
    summary: message.body.slice(0, 280).trim(),
    ask: firstAsk(message.body),
    source_kind: "email",
    source_id: message.id,
    source_label: `Email · ${message.from.name}`,
    stakeholders,
    deadline_at: inferDeadline(blob, asOf),
    consequence,
    cost_of_delay,
    why_now: "",
    score: emptyScore(),
    status: "open",
    next_actions,
    suggested_actions: next_actions.map((a) => a.label),
    draft_subject: `Re: ${message.subject}`,
    draft_to: [message.from.email],
    received_at: message.received_at,
    dollars_at_risk: dollars,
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
  if (/personal|yoga|focus time|block/i.test(event.title) && !needsRsvp) {
    return null;
  }

  const ask = needsRsvp
    ? `RSVP to "${event.title}" and bring any prep decisions noted on the invite.`
    : firstAsk(event.description || event.title);

  const actionBlob = needsRsvp ? "rsvp needsAction attendance" : blob;
  const { consequence, cost_of_delay } = consequenceFrom(blob);
  const next_actions = buildNextActions(actionBlob);

  return {
    id: `dec_cal_${event.id}`,
    title: needsRsvp ? `RSVP: ${event.title}` : event.title,
    summary: event.description || "Calendar event requiring a decision.",
    ask,
    source_kind: "calendar",
    source_id: event.id,
    source_label: `Calendar · ${new Date(event.starts_at).toUTCString().replace(" GMT", " UTC")}`,
    stakeholders: event.attendees,
    deadline_at: event.starts_at,
    consequence,
    cost_of_delay,
    why_now: "",
    score: emptyScore(),
    status: "open",
    next_actions,
    suggested_actions: next_actions.map((a) => a.label),
    draft_subject: `Re: ${event.title}`,
    draft_to: [event.organizer],
    received_at: null,
    related_event_id: event.id,
    dollars_at_risk: dollarsAtRisk(blob),
  };
}
