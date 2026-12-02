import { readFileSync } from "node:fs";
import { join } from "node:path";

import { extractFromCalendar, extractFromEmail } from "./extract";
import { rankDecisions } from "./ranker";
import type {
  CalendarFixture,
  DecisionItem,
  InboxFixture,
  QueueResult,
} from "./types";

const FIXTURES_DIR = join(process.cwd(), "fixtures");

export const DEMO_AS_OF = "2026-05-12T14:00:00Z";

export function loadInboxFixture(dir = FIXTURES_DIR): InboxFixture {
  return JSON.parse(readFileSync(join(dir, "inbox.json"), "utf8")) as InboxFixture;
}

export function loadCalendarFixture(dir = FIXTURES_DIR): CalendarFixture {
  return JSON.parse(
    readFileSync(join(dir, "calendar.json"), "utf8"),
  ) as CalendarFixture;
}

export function buildQueue(options?: {
  asOf?: string;
  inbox?: InboxFixture;
  calendar?: CalendarFixture;
  mode?: "demo" | "live";
}): QueueResult {
  const asOfIso = options?.asOf ?? DEMO_AS_OF;
  const asOf = new Date(asOfIso);
  const inbox = options?.inbox ?? loadInboxFixture();
  const calendar = options?.calendar ?? loadCalendarFixture();

  const extracted: DecisionItem[] = [];
  let skippedNoise = 0;

  for (const message of inbox.messages) {
    const item = extractFromEmail(message, asOf);
    if (item) extracted.push(item);
    else skippedNoise += 1;
  }

  for (const event of calendar.events) {
    const item = extractFromCalendar(event, asOf);
    if (item) extracted.push(item);
    else skippedNoise += 1;
  }

  const decisions = rankDecisions(extracted, asOf);

  return {
    generated_at: new Date().toISOString(),
    mode: options?.mode ?? "demo",
    as_of: asOfIso,
    decisions,
    skipped_noise: skippedNoise,
  };
}
