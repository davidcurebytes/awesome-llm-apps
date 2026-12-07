import { SAMPLE_CLAIM, WATER_DAMAGE_CHECKLIST } from "./checklist";
import type { ClaimDetails, InspectionSession, SealedEvidence } from "./types";

const STORAGE_PREFIX = "lvi-session:";

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createSession(claim?: Partial<ClaimDetails>): InspectionSession {
  const now = new Date().toISOString();
  const merged: ClaimDetails = { ...SAMPLE_CLAIM, ...claim };
  return {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    claimType: "basement_water",
    claim: merged,
    progress: WATER_DAMAGE_CHECKLIST.map((item) => ({
      itemId: item.id,
      status: "pending",
      evidenceIds: [],
    })),
    evidence: [],
    sessionNotes: [],
    guidanceMode: "local",
  };
}

export function saveSession(session: InspectionSession): void {
  if (typeof window === "undefined") return;
  const next = { ...session, updatedAt: new Date().toISOString() };
  localStorage.setItem(`${STORAGE_PREFIX}${session.id}`, JSON.stringify(next));
  localStorage.setItem("lvi-last-session", session.id);
}

export function loadSession(id: string): InspectionSession | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(`${STORAGE_PREFIX}${id}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as InspectionSession;
  } catch {
    return null;
  }
}

export function listRecentSessionIds(): string[] {
  if (typeof window === "undefined") return [];
  const ids: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key?.startsWith(STORAGE_PREFIX)) {
      ids.push(key.slice(STORAGE_PREFIX.length));
    }
  }
  return ids;
}

export function attachEvidence(
  session: InspectionSession,
  evidence: SealedEvidence,
  options?: { replace?: boolean },
): InspectionSession {
  const progress = session.progress.map((row) => {
    if (row.itemId !== evidence.checklistItemId) return row;
    const evidenceIds = options?.replace
      ? [evidence.evidenceId]
      : [...row.evidenceIds.filter((id) => id !== evidence.evidenceId), evidence.evidenceId];
    return {
      ...row,
      status: "captured" as const,
      evidenceIds,
      skipReason: undefined,
    };
  });

  const evidenceList = options?.replace
    ? [
        ...session.evidence.filter((e) => e.checklistItemId !== evidence.checklistItemId),
        evidence,
      ]
    : [...session.evidence, evidence];

  return {
    ...session,
    progress,
    evidence: evidenceList,
    updatedAt: new Date().toISOString(),
  };
}

export function skipItem(
  session: InspectionSession,
  itemId: string,
  reason: string,
): InspectionSession {
  return {
    ...session,
    progress: session.progress.map((row) =>
      row.itemId === itemId
        ? { ...row, status: "skipped" as const, skipReason: reason.trim() || "Skipped by inspector" }
        : row,
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function nextPendingItemId(session: InspectionSession): string | null {
  const pending = session.progress.find((row) => row.status === "pending");
  return pending?.itemId ?? null;
}

export function addNote(session: InspectionSession, note: string): InspectionSession {
  const trimmed = note.trim();
  if (!trimmed) return session;
  return {
    ...session,
    sessionNotes: [...session.sessionNotes, `${new Date().toISOString()} — ${trimmed}`],
    updatedAt: new Date().toISOString(),
  };
}
