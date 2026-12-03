"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { summarizeDebt } from "@/lib/debt";
import {
  clearPersistedState,
  defaultPersistedState,
  loadPersistedState,
  reviveExpiredSnoozes,
  savePersistedState,
  type QueueFilter,
} from "@/lib/persistence";
import type { DecisionItem, DraftReply, QueueResult } from "@/lib/types";
import { formatDollars, snoozeUntilIso } from "@/lib/utils";
import { DecisionCard } from "./decision-card";

type ModePreference = "demo" | "live" | "auto";

interface StatusPayload {
  openai_drafts: boolean;
  connectors: {
    live_available: boolean;
    missing_env: string[];
  };
}

type QueuePayload = QueueResult & { fallback_reason?: string | null };

export function QueueShell() {
  const [queue, setQueue] = useState<QueuePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [modePreference, setModePreference] = useState<ModePreference>("auto");
  const [filter, setFilter] = useState<QueueFilter>("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftReply>>({});
  const [draftingId, setDraftingId] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, DecisionItem["status"]>>(
    {},
  );
  const [snoozeUntil, setSnoozeUntil] = useState<Record<string, string>>({});
  const [restoredNote, setRestoredNote] = useState<string | null>(null);

  // Hydrate memorable state from localStorage once.
  useEffect(() => {
    const saved = loadPersistedState();
    if (saved) {
      const revived = reviveExpiredSnoozes(saved.statuses, saved.snoozeUntil);
      setModePreference(saved.modePreference);
      setFilter(saved.filter);
      setSelectedId(saved.selectedId);
      setStatuses(revived.statuses);
      setSnoozeUntil(revived.snoozeUntil);
      setDrafts(saved.drafts);
      setRestoredNote(
        `Restored session from ${new Date(saved.updatedAt).toLocaleString()}`,
      );
    }
    setHydrated(true);
  }, []);

  // Persist whenever meaningful state changes.
  useEffect(() => {
    if (!hydrated) return;
    savePersistedState({
      ...defaultPersistedState(),
      modePreference,
      filter,
      selectedId,
      statuses,
      snoozeUntil,
      drafts,
    });
  }, [hydrated, modePreference, filter, selectedId, statuses, snoozeUntil, drafts]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/status");
        if (!res.ok) return;
        const data = (await res.json()) as StatusPayload;
        if (!cancelled) setStatus(data);
      } catch {
        // Status is optional chrome.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadQueue = useCallback(async (mode: ModePreference) => {
    setError(null);
    try {
      const res = await fetch(`/api/queue?mode=${mode}`);
      if (!res.ok) throw new Error(`Queue failed (${res.status})`);
      const data = (await res.json()) as QueuePayload;
      setQueue(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load queue");
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void loadQueue(modePreference);
  }, [hydrated, modePreference, loadQueue]);

  // Default selection: first open decision (PRD 5.1); keep a valid prior pick.
  useEffect(() => {
    if (!queue) return;
    setSelectedId((prev) => {
      if (prev && queue.decisions.some((d) => d.id === prev)) return prev;
      const firstOpen = queue.decisions.find((d) => {
        const status = statuses[d.id] ?? d.status;
        return status === "open" || status === "drafted";
      });
      return firstOpen?.id ?? queue.decisions[0]?.id ?? null;
    });
  }, [queue, statuses]);

  const decisions = useMemo(() => {
    if (!queue) return [];
    return queue.decisions.map((d) => ({
      ...d,
      status: statuses[d.id] ?? d.status,
    }));
  }, [queue, statuses]);

  const visible = useMemo(() => {
    return decisions.filter((d) => {
      if (filter === "all") return true;
      if (filter === "closed") return d.status === "done" || d.status === "snoozed";
      return d.status === "open" || d.status === "drafted";
    });
  }, [decisions, filter]);

  const closedCount = decisions.filter(
    (d) => d.status === "done" || d.status === "snoozed",
  ).length;

  // Session-aware debt so clearing decisions updates the sidebar (PRD daily-use bar).
  const debt = useMemo(() => {
    if (!queue) {
      return {
        open: 0,
        overdue: 0,
        due_within_24h: 0,
        dollars_at_risk: 0,
        top_blocker: null as string | null,
      };
    }
    return summarizeDebt(decisions, new Date(queue.as_of), statuses);
  }, [queue, decisions, statuses]);

  const onDraft = useCallback(
    async (decisionId: string, tone: DraftReply["tone"], intent?: string) => {
      setDraftingId(decisionId);
      setError(null);
      try {
        const res = await fetch("/api/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision_id: decisionId,
            tone,
            intent,
            mode: modePreference,
          }),
        });
        if (!res.ok) throw new Error(`Draft failed (${res.status})`);
        const draft = (await res.json()) as DraftReply;
        setDrafts((prev) => ({ ...prev, [decisionId]: draft }));
        setStatuses((prev) => ({ ...prev, [decisionId]: "drafted" }));
        setSelectedId(decisionId);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Draft failed");
      } finally {
        setDraftingId(null);
      }
    },
    [modePreference],
  );

  const onSnooze = useCallback((decisionId: string) => {
    setStatuses((prev) => ({ ...prev, [decisionId]: "snoozed" }));
    setSnoozeUntil((prev) => ({
      ...prev,
      [decisionId]: snoozeUntilIso(16),
    }));
  }, []);

  if (error && !queue) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-20 text-[var(--ink)]">
        <p className="font-display text-2xl">Couldn’t load the decision queue</p>
        <p className="mt-2 text-[var(--muted)]">{error}</p>
      </div>
    );
  }

  if (!queue) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-20 text-[var(--muted)]">
        Building your decision queue…
      </div>
    );
  }

  const liveReady = Boolean(status?.connectors.live_available);
  const openaiReady = Boolean(status?.openai_drafts);

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-6 py-10 lg:grid-cols-[300px_minmax(0,1fr)] lg:py-14">
      <aside className="lg:sticky lg:top-10 lg:self-start">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
          Decision Queue
        </p>
        <h1 className="mt-3 font-display text-4xl leading-[1.05] text-[var(--ink)] md:text-5xl">
          Clear the decisions you owe
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">
          Ranked decision debt from inbox + calendar — deadlines, consequences,
          and a concrete next action on every card. Not another chat-with-Gmail.
        </p>

        <div className="mt-6 rounded-xl border border-[var(--line)] bg-[var(--panel)]/70 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            Decision debt
          </p>
          <dl className="mt-3 space-y-2 text-sm">
            <Row label="Open" value={String(debt.open)} />
            <Row label="Overdue" value={String(debt.overdue)} />
            <Row label="Due in 24h" value={String(debt.due_within_24h)} />
            <Row
              label="$ at risk"
              value={
                debt.dollars_at_risk > 0
                  ? formatDollars(debt.dollars_at_risk)
                  : "—"
              }
            />
            <Row label="Closed this session" value={String(closedCount)} />
          </dl>
          {debt.top_blocker && (
            <p className="mt-3 text-xs leading-relaxed text-[var(--ink-soft)]">
              Top blocker: {debt.top_blocker}
            </p>
          )}
        </div>

        <dl className="mt-6 space-y-3 border-t border-[var(--line)] pt-6 text-sm">
          <Row label="Workspace" value={queue.workspace_label} />
          <Row label="Mode" value={queue.mode} />
          <Row
            label="As of"
            value={new Date(queue.as_of).toUTCString().replace(" GMT", " UTC")}
          />
          <Row label="Skipped noise" value={String(queue.skipped_noise)} />
          <Row
            label="Drafts"
            value={openaiReady ? "LLM + templates" : "Templates (no OpenAI key)"}
          />
        </dl>

        <div className="mt-6 space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            Source
          </p>
          <div className="flex flex-wrap gap-2">
            {(["auto", "demo", "live"] as ModePreference[]).map((mode) => (
              <button
                key={mode}
                type="button"
                disabled={mode === "live" && !liveReady}
                onClick={() => setModePreference(mode)}
                className={cnMode(modePreference === mode)}
                title={
                  mode === "live" && !liveReady
                    ? "Configure Google OAuth env to enable live mode"
                    : undefined
                }
              >
                {mode}
              </button>
            ))}
          </div>
          {!liveReady && (
            <p className="text-xs leading-relaxed text-[var(--muted)]">
              Live Gmail + Calendar needs Google OAuth env.{" "}
              <a className="underline decoration-[var(--accent)]" href="/api/auth/google">
                Connect Google
              </a>{" "}
              (or see README). Demo fixtures stay available.
            </p>
          )}
          {queue.fallback_reason && (
            <p className="text-xs text-amber-800" role="status">
              {queue.fallback_reason}
            </p>
          )}
        </div>

        <div className="mt-6 space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            Show
          </p>
          <div className="flex flex-wrap gap-2">
            {(["open", "all", "closed"] as QueueFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={cnMode(filter === f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            className={cnMode(false)}
            onClick={() => void loadQueue(modePreference)}
          >
            Refresh
          </button>
          <button
            type="button"
            className={cnMode(false)}
            onClick={() => {
              clearPersistedState();
              setStatuses({});
              setSnoozeUntil({});
              setDrafts({});
              setFilter("open");
              setRestoredNote(null);
            }}
          >
            Reset session
          </button>
        </div>

        {restoredNote && (
          <p className="mt-4 text-xs text-[var(--muted)]">{restoredNote}</p>
        )}
        {error && (
          <p className="mt-4 text-sm text-rose-700" role="status">
            {error}
          </p>
        )}
      </aside>

      <section className="min-w-0 rounded-2xl border border-[var(--line)] bg-[var(--panel)]/80 px-4 shadow-[0_20px_60px_rgba(28,25,23,0.06)] backdrop-blur md:px-6">
        {visible.length === 0 ? (
          <div className="py-16 text-center text-[var(--muted)]">
            {filter === "open" && queue.mode === "live" && decisions.length === 0 ? (
              <>
                Live inbox/calendar returned no decision-shaped items (noise was
                filtered). Switch Source to{" "}
                <button
                  type="button"
                  className="underline decoration-[var(--accent)]"
                  onClick={() => setModePreference("demo")}
                >
                  demo
                </button>{" "}
                or refresh after new mail arrives — never a silent empty live
                attach.
              </>
            ) : filter === "open" ? (
              "No open decisions — decision debt cleared for this view."
            ) : (
              "Nothing in this filter."
            )}
          </div>
        ) : (
          visible.map((item, index) => (
            <DecisionCard
              key={item.id}
              item={item}
              rank={index + 1}
              asOf={queue.as_of}
              selected={selectedId === item.id}
              draft={drafts[item.id]}
              drafting={draftingId === item.id}
              onSelect={() => setSelectedId(item.id)}
              onDraft={(tone, intent) => onDraft(item.id, tone, intent)}
              onMarkDone={() =>
                setStatuses((prev) => ({ ...prev, [item.id]: "done" }))
              }
              onSnooze={() => onSnooze(item.id)}
              onReopen={() => {
                setStatuses((prev) => ({ ...prev, [item.id]: "open" }));
                setSnoozeUntil((prev) => {
                  const next = { ...prev };
                  delete next[item.id];
                  return next;
                });
              }}
            />
          ))
        )}
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-[var(--muted)]">{label}</dt>
      <dd className="text-right font-medium text-[var(--ink)]">{value}</dd>
    </div>
  );
}

function cnMode(active: boolean): string {
  return [
    "rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-wide transition",
    active
      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
      : "border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)] disabled:opacity-40",
  ].join(" ");
}
