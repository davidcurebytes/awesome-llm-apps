export type DecisionSourceKind = "email" | "calendar";

export type DecisionStatus = "open" | "drafted" | "done" | "snoozed";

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
  total: number;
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
  consequence: string;
  score: ScoreBreakdown;
  status: DecisionStatus;
  suggested_actions: string[];
  draft_subject?: string;
  draft_to?: string[];
}

export interface DraftReply {
  decision_id: string;
  to: string[];
  subject: string;
  body: string;
  mode: "template" | "llm";
  tone: "decisive" | "clarify" | "defer";
}

export interface QueueResult {
  generated_at: string;
  mode: "demo" | "live";
  as_of: string;
  decisions: DecisionItem[];
  skipped_noise: number;
}
