"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { DecisionItem, DraftReply, QueueResult } from "@/lib/types";
import { DecisionCard } from "./decision-card";

export function QueueShell() {
  const [queue, setQueue] = useState<QueueResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftReply>>({});
  const [draftingId, setDraftingId] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, DecisionItem["status"]>>(
    {},
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/queue");
        if (!res.ok) throw new Error(`Queue failed (${res.status})`);
        const data = (await res.json()) as QueueResult;
        if (!cancelled) {
          setQueue(data);
          setSelectedId(data.decisions[0]?.id ?? null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load queue");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const decisions = useMemo(() => {
    if (!queue) return [];
    return queue.decisions.map((d) => ({
      ...d,
      status: statuses[d.id] ?? d.status,
    }));
  }, [queue, statuses]);

  const openCount = decisions.filter((d) => d.status === "open" || d.status === "drafted").length;

  const onDraft = useCallback(async (decisionId: string, tone: DraftReply["tone"]) => {
    setDraftingId(decisionId);
    try {
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision_id: decisionId, tone }),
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
        Building your decision queue from inbox + calendar fixtures…
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-6 py-10 lg:grid-cols-[280px_minmax(0,1fr)] lg:py-14">
      <aside className="lg:sticky lg:top-10 lg:self-start">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
          Decision Queue
        </p>
        <h1 className="mt-3 font-display text-4xl leading-[1.05] text-[var(--ink)] md:text-5xl">
          What you owe a call on
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">
          Demo mode ranks decisions from sample inbox + calendar — not another
          chat-with-Gmail. Scores blend deadline urgency, consequence, and
          stakeholder weight.
        </p>
        <dl className="mt-8 space-y-3 border-t border-[var(--line)] pt-6 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-[var(--muted)]">Open decisions</dt>
            <dd className="font-medium text-[var(--ink)]">{openCount}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-[var(--muted)]">Skipped noise</dt>
            <dd className="font-medium text-[var(--ink)]">{queue.skipped_noise}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-[var(--muted)]">Mode</dt>
            <dd className="font-medium text-[var(--ink)]">{queue.mode}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-[var(--muted)]">As of</dt>
            <dd className="font-medium text-[var(--ink)]">
              {new Date(queue.as_of).toUTCString().replace(" GMT", " UTC")}
            </dd>
          </div>
        </dl>
        {error && (
          <p className="mt-4 text-sm text-rose-700" role="status">
            {error}
          </p>
        )}
      </aside>

      <section className="min-w-0 rounded-2xl border border-[var(--line)] bg-[var(--panel)]/80 px-4 shadow-[0_20px_60px_rgba(28,25,23,0.06)] backdrop-blur md:px-6">
        {decisions.map((item, index) => (
          <DecisionCard
            key={item.id}
            item={item}
            rank={index + 1}
            asOf={queue.as_of}
            selected={selectedId === item.id}
            draft={drafts[item.id]}
            drafting={draftingId === item.id}
            onSelect={() => setSelectedId(item.id)}
            onDraft={(tone) => onDraft(item.id, tone)}
            onMarkDone={() =>
              setStatuses((prev) => ({ ...prev, [item.id]: "done" }))
            }
            onSnooze={() =>
              setStatuses((prev) => ({ ...prev, [item.id]: "snoozed" }))
            }
          />
        ))}
      </section>
    </div>
  );
}
