import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fetchGoogleCalendar } from "./connectors/calendar";
import { fetchGmailInbox } from "./connectors/gmail";
import { summarizeDebt } from "./debt";
import { extractFromCalendar, extractFromEmail } from "./extract";
import {
  GMAIL_SEND,
  googleClientConfigured,
  googleEnvStatus,
  isGoogleLiveConfigured,
  refreshAccessToken,
} from "./google-auth";
import { rankDecisions } from "./ranker";
import type {
  CalendarFixture,
  DecisionItem,
  InboxFixture,
  QueueResult,
} from "./types";
import { getGoogleConnection } from "./user-store";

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
  /** When set, prefer that user's stored Google refresh token for live mode. */
  userId?: string | null;
  /** Injected access token (tests). */
  accessToken?: string;
}

export interface ConnectorStatus {
  google_configured: boolean;
  missing_env: string[];
  live_available: boolean;
  gmail: "ready" | "missing_auth";
  calendar: "ready" | "missing_auth";
  can_send: boolean;
  auth_source: "user" | "env" | "none";
}

export function getConnectorStatus(options?: {
  userConnected?: boolean;
  userCanSend?: boolean;
}): ConnectorStatus {
  const { configured, missing } = googleEnvStatus();
  const client = googleClientConfigured();
  const userConnected = Boolean(options?.userConnected);
  const live = configured || (client.configured && userConnected);
  return {
    google_configured: client.configured,
    missing_env: configured ? [] : missing,
    live_available: live,
    gmail: live ? "ready" : "missing_auth",
    calendar: live ? "ready" : "missing_auth",
    can_send: Boolean(options?.userCanSend),
    auth_source: userConnected ? "user" : configured ? "env" : "none",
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

async function resolveLiveAccessToken(
  options?: BuildQueueOptions,
): Promise<{ token: string; source: "user" | "env" | "injected" } | null> {
  if (options?.accessToken) {
    return { token: options.accessToken, source: "injected" };
  }

  if (options?.userId) {
    const connection = await getGoogleConnection(options.userId);
    if (connection?.refreshToken) {
      const token = await refreshAccessToken(connection.refreshToken);
      return { token, source: "user" };
    }
  }

  if (isGoogleLiveConfigured()) {
    const token = await refreshAccessToken(
      process.env.DECISION_QUEUE_GOOGLE_REFRESH_TOKEN!,
    );
    return { token, source: "env" };
  }

  return null;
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

  // Injected inbox/calendar (tests / offline live-shape) skip Google env.
  const hasInjected = Boolean(options?.inbox && options?.calendar);
  if (hasInjected) {
    const asOf = options?.asOf ? new Date(options.asOf) : new Date();
    const inbox = options!.inbox!;
    const calendar = options!.calendar!;
    const queue = assembleQueue(
      inbox,
      calendar,
      asOf.toISOString(),
      "live",
      `Live · ${inbox.owner.email} (injected)`,
    );
    return { queue };
  }

  const wantLive = requested === "live" || requested === "auto";
  if (!wantLive) {
    return { queue: buildQueue({ ...options, mode: "demo" }) };
  }

  // For auto: only attempt live when some auth path exists.
  if (requested === "auto") {
    let hasUser = false;
    if (options?.userId) {
      const connection = await getGoogleConnection(options.userId);
      hasUser = Boolean(connection);
    }
    if (!hasUser && !isGoogleLiveConfigured()) {
      return { queue: buildQueue({ ...options, mode: "demo" }) };
    }
  }

  try {
    const resolved = await resolveLiveAccessToken(options);
    if (!resolved) {
      return {
        queue: buildQueue({ ...options, mode: "demo" }),
        fallback_reason:
          "Live mode requested but no Google connection (sign in + Connect Google, or set env refresh token) — using demo fixtures.",
      };
    }

    const asOf = options?.asOf ? new Date(options.asOf) : new Date();
    const [inbox, calendar] = await Promise.all([
      fetchGmailInbox({ accessToken: resolved.token }),
      fetchGoogleCalendar({ asOf, accessToken: resolved.token }),
    ]);

    const workspace = `Live · ${inbox.owner.email}`;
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

export async function resolveUserSendCapability(
  userId: string | null | undefined,
): Promise<boolean> {
  if (!userId) return false;
  const connection = await getGoogleConnection(userId);
  return Boolean(
    connection?.scopes.some((s) => s === GMAIL_SEND || s.includes("gmail.send")),
  );
}
