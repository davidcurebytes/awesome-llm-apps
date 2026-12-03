"use client";

import { useEffect, useState } from "react";

import type { DecisionItem, DraftReply, NextAction } from "@/lib/types";
import { cn, formatDeadline, formatDollars } from "@/lib/utils";
import { ScoreBadge } from "./score-badge";

interface DecisionCardProps {
  item: DecisionItem;
  rank: number;
  asOf: string;
  selected: boolean;
  draft?: DraftReply | null;
  drafting?: boolean;
  sending?: boolean;
  canSend?: boolean;
  sendHint?: string | null;
  onSelect: () => void;
  onDraft: (tone: DraftReply["tone"], intent?: string) => void;
  onMarkDone: () => void;
  onSnooze: () => void;
  onReopen?: () => void;
  onSend?: () => void;
}

export function DecisionCard({
  item,
  rank,
  asOf,
  selected,
  draft,
  drafting,
  sending,
  canSend,
  sendHint,
  onSelect,
  onDraft,
  onMarkDone,
  onSnooze,
  onReopen,
  onSend,
}: DecisionCardProps) {
  const closed = item.status === "done" || item.status === "snoozed";
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [draft?.body, draft?.subject]);

  const runAction = (action: NextAction) => {
    if (action.kind === "done") onMarkDone();
    else if (action.kind === "snooze") onSnooze();
    else onDraft(action.tone ?? "decisive", action.intent);
  };

  return (
    <article
      className={cn(
        "decision-card border-b border-[var(--line)] py-5 transition-colors",
        selected && "bg-[var(--surface-active)]",
        closed && "opacity-55",
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex w-full flex-col gap-3 text-left"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 font-mono text-xs text-[var(--muted)]">
              {String(rank).padStart(2, "0")}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl leading-snug text-[var(--ink)] md:text-2xl">
                  {item.title}
                </h2>
                {item.status === "drafted" && (
                  <StatusChip>Draft ready</StatusChip>
                )}
                {item.status === "done" && <StatusChip>Decided</StatusChip>}
                {item.status === "snoozed" && <StatusChip>Snoozed</StatusChip>}
              </div>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {item.source_label} · {formatDeadline(item.deadline_at, asOf)}
                {typeof item.dollars_at_risk === "number" && item.dollars_at_risk > 0
                  ? ` · ${formatDollars(item.dollars_at_risk)} at risk`
                  : ""}
              </p>
            </div>
          </div>
          <ScoreBadge total={item.score.total} />
        </div>

        <p className="pl-8 text-[15px] leading-relaxed text-[var(--ink-soft)]">
          {item.ask}
        </p>
        <p className="pl-8 text-sm text-[var(--accent)]">
          Why now: {item.why_now || item.cost_of_delay}
        </p>
      </button>

      {selected && (
        <div className="mt-4 space-y-4 pl-8">
          <div className="grid gap-3 text-sm md:grid-cols-3">
            <Meta label="If you wait" value={item.consequence} />
            <Meta
              label="Score breakdown"
              value={`Deadline ${item.score.deadline} · Consequence ${item.score.consequence} · Stakeholder ${item.score.stakeholder} · Aging ${item.score.aging}`}
            />
            <Meta label="Stakeholders" value={item.stakeholders.join(", ")} />
          </div>

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
              Next actions
            </p>
            <div className="flex flex-wrap gap-2">
              {item.next_actions.map((action) => (
                <ActionButton
                  key={action.id}
                  onClick={() => runAction(action)}
                  disabled={drafting && action.kind === "draft"}
                  subtle={!action.primary}
                >
                  {drafting && action.kind === "draft" && action.primary
                    ? "Drafting…"
                    : action.label}
                </ActionButton>
              ))}
              {closed && onReopen && (
                <ActionButton onClick={onReopen} subtle>
                  Reopen
                </ActionButton>
              )}
              {!closed && (
                <ActionButton onClick={onMarkDone} subtle>
                  Mark decided
                </ActionButton>
              )}
            </div>
          </div>

          {draft && (
            <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs uppercase tracking-wide text-[var(--muted)]">
                <span>Draft · {draft.mode}</span>
                <span>·</span>
                <span>{draft.tone}</span>
                {draft.intent && (
                  <>
                    <span>·</span>
                    <span>{draft.intent.replace(/_/g, " ")}</span>
                  </>
                )}
                <span>·</span>
                <span>To: {draft.to.join(", ") || "—"}</span>
              </div>
              <p className="mb-2 text-sm font-medium text-[var(--ink)]">
                Subject: {draft.subject}
              </p>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--ink-soft)]">
                {draft.body}
              </pre>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {canSend && onSend ? (
                  <ActionButton onClick={onSend} disabled={sending}>
                    {sending ? "Sending…" : "Send reply"}
                  </ActionButton>
                ) : null}
                <ActionButton
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        `To: ${draft.to.join(", ")}\nSubject: ${draft.subject}\n\n${draft.body}`,
                      );
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2000);
                    } catch {
                      setCopied(false);
                    }
                  }}
                  subtle
                >
                  {copied ? "Copied" : "Copy draft"}
                </ActionButton>
                <ActionButton onClick={onMarkDone} subtle={Boolean(canSend)}>
                  Looks good — mark decided
                </ActionButton>
                {!canSend && sendHint && (
                  <span className="text-xs text-[var(--muted)]" role="status">
                    {sendHint}
                  </span>
                )}
                {copied && canSend && (
                  <span className="text-xs text-[var(--muted)]" role="status">
                    Copied — or use Send reply.
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function StatusChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded border border-[var(--line)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
      {children}
    </span>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
        {label}
      </p>
      <p className="mt-1 text-[var(--ink-soft)]">{value}</p>
    </div>
  );
}

function ActionButton({
  children,
  onClick,
  disabled,
  subtle,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  subtle?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-md px-3 py-2 text-sm font-medium transition disabled:opacity-50",
        subtle
          ? "border border-[var(--line)] bg-transparent text-[var(--ink)] hover:bg-[var(--surface)]"
          : "bg-[var(--accent)] text-[var(--accent-ink)] hover:brightness-110",
      )}
    >
      {children}
    </button>
  );
}
