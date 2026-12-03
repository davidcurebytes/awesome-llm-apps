export type DecisionSourceKind = "email" | "calendar";

export type DecisionStatus = "open" | "drafted" | "done" | "snoozed";

export type DraftTone = "decisive" | "clarify" | "defer";

export interface Person {
  name: string;
  email: string;
}

export interface InboxMessage {
  id: string;
  thread_id: string;
  from: Person;
  to: string[];
  cc: string[];
  subject: string;
  received_at: string;
  labels: string[];
  body: string;
}

export interface InboxFixture {
  generated_at: string;
  owner: Person;
  messages: InboxMessage[];
}

export interface CalendarEvent {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  organizer: string;
  attendees: string[];
  response_status: "needsAction" | "accepted" | "declined" | "tentative";
  description: string;
}

export interface CalendarFixture {
  generated_at: string;
  timezone: string;
  events: CalendarEvent[];
}

export interface ScoreBreakdown {
  deadline: number;
  consequence: number;
  stakeholder: number;
  aging: number;
  total: number;
}

export interface NextAction {
  id: string;
  label: string;
  kind: "draft" | "done" | "snooze";
  /** Draft tone when kind === "draft" */
  tone?: DraftTone;
  /** What the draft should commit to */
  intent?: string;
  primary?: boolean;
}

export interface DecisionItem {
  id: string;
  title: string;
  summary: string;
  ask: string;
  source_kind: DecisionSourceKind;
  source_id: string;
  source_label: string;
  stakeholders: string[];
  deadline_at: string | null;
  /** Human-readable consequence if left open */
  consequence: string;
  /** Shorter cost-of-delay line for the queue surface */
  cost_of_delay: string;
  /** Why this ranks here right now */
  why_now: string;
  score: ScoreBreakdown;
  status: DecisionStatus;
  /** Structured next actions (wired in the UI) */
  next_actions: NextAction[];
  /** Legacy/simple labels derived from next_actions */
  suggested_actions: string[];
  draft_subject?: string;
  draft_to?: string[];
  received_at?: string | null;
  related_event_id?: string | null;
  dollars_at_risk?: number | null;
}

export interface DraftReply {
  decision_id: string;
  to: string[];
  subject: string;
  body: string;
  mode: "template" | "llm";
  tone: DraftTone;
  intent?: string;
}

export interface QueueResult {
  generated_at: string;
  mode: "demo" | "live";
  as_of: string;
  workspace_label: string;
  decisions: DecisionItem[];
  skipped_noise: number;
  debt: DebtSummary;
}

export interface DebtSummary {
  open: number;
  overdue: number;
  due_within_24h: number;
  dollars_at_risk: number;
  top_blocker: string | null;
}
