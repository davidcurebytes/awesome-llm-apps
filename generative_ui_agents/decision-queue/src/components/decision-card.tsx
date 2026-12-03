"use client";

import type { DecisionItem, DraftReply } from "@/lib/types";
import { cn, formatDeadline } from "@/lib/utils";
import { ScoreBadge } from "./score-badge";

interface DecisionCardProps {
  item: DecisionItem;
  rank: number;
  asOf: string;
  selected: boolean;
  draft?: DraftReply | null;
  drafting?: boolean;
  onSelect: () => void;
  onDraft: (tone: DraftReply["tone"]) => void;
  onMarkDone: () => void;
  onSnooze: () => void;
}

export function DecisionCard({
  item,
  rank,
  asOf,
  selected,
  draft,
  drafting,
  onSelect,
  onDraft,
  onMarkDone,
  onSnooze,
}: DecisionCardProps) {
  const done = item.status === "done" || item.status === "snoozed";

  return (
    <article
      className={cn(
        "decision-card border-b border-[var(--line)] py-5 transition-colors",
        selected && "bg-[var(--surface-active)]",
        done && "opacity-55",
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
              <h2 className="font-display text-xl leading-snug text-[var(--ink)] md:text-2xl">
                {item.title}
              </h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {item.source_label} · {formatDeadline(item.deadline_at, asOf)}
              </p>
            </div>
          </div>
          <ScoreBadge total={item.score.total} />
        </div>

        <p className="pl-8 text-[15px] leading-relaxed text-[var(--ink-soft)]">
          {item.ask}
        </p>
      </button>

      {selected && (
        <div className="mt-4 space-y-4 pl-8">
          <div className="grid gap-3 text-sm md:grid-cols-3">
            <Meta label="Consequence" value={item.consequence} />
            <Meta
              label="Score breakdown"
              value={`Deadline ${item.score.deadline} · Consequence ${item.score.consequence} · Stakeholder ${item.score.stakeholder}`}
            />
            <Meta label="Stakeholders" value={item.stakeholders.join(", ")} />
          </div>

          <div className="flex flex-wrap gap-2">
            <ActionButton onClick={() => onDraft("decisive")} disabled={drafting}>
              {drafting ? "Drafting…" : "One-click draft reply"}
            </ActionButton>
            <ActionButton onClick={() => onDraft("clarify")} disabled={drafting} subtle>
              Draft clarifying ask
            </ActionButton>
            <ActionButton onClick={() => onDraft("defer")} disabled={drafting} subtle>
              Draft deferral
            </ActionButton>
            <ActionButton onClick={onMarkDone} subtle>
              Mark decided
            </ActionButton>
            <ActionButton onClick={onSnooze} subtle>
              Snooze
            </ActionButton>
          </div>

          {draft && (
            <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs uppercase tracking-wide text-[var(--muted)]">
                <span>Draft · {draft.mode}</span>
                <span>·</span>
                <span>{draft.tone}</span>
                <span>·</span>
                <span>To: {draft.to.join(", ") || "—"}</span>
              </div>
              <p className="mb-2 text-sm font-medium text-[var(--ink)]">
                Subject: {draft.subject}
              </p>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--ink-soft)]">
                {draft.body}
              </pre>
            </div>
          )}
        </div>
      )}
    </article>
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
