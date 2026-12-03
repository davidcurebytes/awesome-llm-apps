import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fetchGoogleCalendar } from "./connectors/calendar";
import { fetchGmailInbox } from "./connectors/gmail";
import { summarizeDebt } from "./debt";
import { extractFromCalendar, extractFromEmail } from "./extract";
import { googleEnvStatus, isGoogleLiveConfigured } from "./google-auth";
import { rankDecisions } from "./ranker";
import type {
  CalendarFixture,
  DecisionItem,
  InboxFixture,
  QueueResult,
} from "./types";

const FIXTURES_DIR = join(process.cwd(), "fixtures");

/** Frozen "now" for deterministic demo fixtures. */
export const DEMO_AS_OF = "2026-05-12T14:00:00Z";

export function loadInboxFixture(dir = FIXTURES_DIR): InboxFixture {
  return JSON.parse(readFileSync(join(dir, "inbox.json"), "utf8")) as InboxFixture;
}

export function loadCalendarFixture(dir = FIXTURES_DIR): CalendarFixture {
  return JSON.parse(
    readFileSync(join(dir, "calendar.json"), "utf8"),
  ) as CalendarFixture;
}

export type QueueModeRequest = "demo" | "live" | "auto";

export interface BuildQueueOptions {
  asOf?: string;
  inbox?: InboxFixture;
  calendar?: CalendarFixture;
  mode?: QueueModeRequest;
}

export interface ConnectorStatus {
  google_configured: boolean;
  missing_env: string[];
  live_available: boolean;
  gmail: "ready" | "missing_auth";
  calendar: "ready" | "missing_auth";
}

export function getConnectorStatus(): ConnectorStatus {
  const { configured, missing } = googleEnvStatus();
  return {
    google_configured: configured,
    missing_env: missing,
    live_available: configured,
    gmail: configured ? "ready" : "missing_auth",
    calendar: configured ? "ready" : "missing_auth",
  };
}

function assembleQueue(
  inbox: InboxFixture,
  calendar: CalendarFixture,
  asOfIso: string,
  mode: "demo" | "live",
  workspaceLabel: string,
): QueueResult {
  const asOf = new Date(asOfIso);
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
  const debt = summarizeDebt(decisions, asOf);

  return {
    generated_at: new Date().toISOString(),
    mode,
    as_of: asOfIso,
    workspace_label: workspaceLabel,
    decisions,
    skipped_noise: skippedNoise,
    debt,
  };
}

/** Synchronous demo queue from fixtures (tests + offline). */
export function buildQueue(options?: BuildQueueOptions): QueueResult {
  const asOfIso = options?.asOf ?? DEMO_AS_OF;
  const inbox = options?.inbox ?? loadInboxFixture();
  const calendar = options?.calendar ?? loadCalendarFixture();
  const owner = inbox.owner?.email ? `${inbox.owner.name} · demo snapshot` : "Demo workspace";

  return assembleQueue(inbox, calendar, asOfIso, "demo", owner);
}

export interface LiveQueueResult {
  queue: QueueResult;
  fallback_reason?: string;
}

/**
 * Prefer live Gmail + Calendar when configured and mode allows it.
 * Always falls back to demo fixtures on missing auth or fetch errors.
 */
export async function buildQueueAsync(
  options?: BuildQueueOptions,
): Promise<LiveQueueResult> {
  const requested = options?.mode ?? "auto";

  if (requested === "demo") {
    return { queue: buildQueue({ ...options, mode: "demo" }) };
  }

  const wantLive =
    requested === "live" || (requested === "auto" && isGoogleLiveConfigured());

  if (!wantLive) {
    return { queue: buildQueue({ ...options, mode: "demo" }) };
  }

  // Injected inbox/calendar (tests / offline live-shape) skip Google env.
  const hasInjected = Boolean(options?.inbox && options?.calendar);
  if (!hasInjected && !isGoogleLiveConfigured()) {
    return {
      queue: buildQueue({ ...options, mode: "demo" }),
      fallback_reason:
        "Live mode requested but Google OAuth env is incomplete — using demo fixtures.",
    };
  }

  try {
    const asOf = options?.asOf ? new Date(options.asOf) : new Date();
    const [inbox, calendar] = await Promise.all([
      options?.inbox
        ? Promise.resolve(options.inbox)
        : fetchGmailInbox(),
      options?.calendar
        ? Promise.resolve(options.calendar)
        : fetchGoogleCalendar({ asOf }),
    ]);

    const workspace = hasInjected
      ? `Live · ${inbox.owner.email} (injected)`
      : `Live · ${inbox.owner.email}`;
    const queue = assembleQueue(
      inbox,
      calendar,
      asOf.toISOString(),
      "live",
      workspace,
    );
    return { queue };
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : "Live connector failed";
    return {
      queue: buildQueue({ ...options, mode: "demo" }),
      fallback_reason: `Fell back to demo fixtures: ${reason}`,
    };
  }
}
