import type { DecisionItem, DraftReply } from "./types";

export const STORAGE_KEY = "decision-queue:v1";

export type QueueFilter = "open" | "all" | "closed";

export interface PersistedQueueState {
  version: 1;
  updatedAt: string;
  modePreference: "demo" | "live" | "auto";
  filter: QueueFilter;
  selectedId: string | null;
  statuses: Record<string, DecisionItem["status"]>;
  snoozeUntil: Record<string, string>;
  drafts: Record<string, DraftReply>;
}

export function defaultPersistedState(): PersistedQueueState {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    modePreference: "auto",
    filter: "open",
    selectedId: null,
    statuses: {},
    snoozeUntil: {},
    drafts: {},
  };
}

export function loadPersistedState(): PersistedQueueState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedQueueState;
    if (parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePersistedState(state: PersistedQueueState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...state, updatedAt: new Date().toISOString() }),
    );
  } catch {
    // Ignore quota / private-mode failures — demo still works in-memory.
  }
}

export function clearPersistedState(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

/** Re-open snoozed items whose snooze window has elapsed. */
export function reviveExpiredSnoozes(
  statuses: Record<string, DecisionItem["status"]>,
  snoozeUntil: Record<string, string>,
  asOf = new Date(),
): {
  statuses: Record<string, DecisionItem["status"]>;
  snoozeUntil: Record<string, string>;
} {
  const nextStatuses = { ...statuses };
  const nextSnooze = { ...snoozeUntil };
  for (const [id, until] of Object.entries(snoozeUntil)) {
    if (new Date(until).getTime() <= asOf.getTime()) {
      if (nextStatuses[id] === "snoozed") {
        nextStatuses[id] = "open";
      }
      delete nextSnooze[id];
    }
  }
  return { statuses: nextStatuses, snoozeUntil: nextSnooze };
}
