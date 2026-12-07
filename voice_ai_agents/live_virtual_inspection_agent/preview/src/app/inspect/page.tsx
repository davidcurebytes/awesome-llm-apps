"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { CameraCapture } from "@/components/CameraCapture";
import { WATER_DAMAGE_CHECKLIST, getItem } from "@/lib/checklist";
import { sealCapture } from "@/lib/evidence";
import { buildPacketSummary } from "@/lib/packet";
import {
  addNote,
  attachEvidence,
  loadSession,
  nextPendingItemId,
  saveSession,
  skipItem,
} from "@/lib/session";
import type { InspectionSession } from "@/lib/types";

function InspectInner() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("id") || "";
  const [session, setSession] = useState<InspectionSession | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [notes, setNotes] = useState("");
  const [skipReason, setSkipReason] = useState("");
  const [guidance, setGuidance] = useState("Loading guidance…");
  const [guidanceMode, setGuidanceMode] = useState<"local" | "gemini">("local");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionNote, setSessionNote] = useState("");

  useEffect(() => {
    if (!id) {
      router.replace("/");
      return;
    }
    const loaded = loadSession(id);
    if (!loaded) {
      router.replace("/");
      return;
    }
    setSession(loaded);
    setActiveId(nextPendingItemId(loaded) ?? loaded.progress[0]?.itemId ?? null);
  }, [id, router]);

  const activeItem = useMemo(
    () => (activeId ? getItem(activeId) : undefined),
    [activeId],
  );

  const packet = useMemo(() => (session ? buildPacketSummary(session) : null), [session]);

  useEffect(() => {
    if (!session || !activeItem) return;
    setCaption(`Captured: ${activeItem.label}`);
    let cancelled = false;
    async function loadGuide() {
      try {
        const res = await fetch("/api/guide", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            itemId: activeItem!.id,
            claimSummary: `${session!.claim.lossDescription} @ ${session!.claim.inspectionAddress}`,
            capturedCount: packet?.coverage.captured ?? 0,
            pendingCount: packet?.coverage.pending ?? 0,
            lastCaption: session!.evidence.at(-1)?.caption,
          }),
        });
        const data = await res.json();
        if (cancelled) return;
        setGuidance(data.guidance || activeItem!.prompt);
        setGuidanceMode(data.mode === "gemini" ? "gemini" : "local");
        if (data.mode) {
          const next = { ...session!, guidanceMode: data.mode === "gemini" ? "gemini" as const : "local" as const };
          setSession(next);
          saveSession(next);
        }
      } catch {
        if (!cancelled) {
          setGuidance(activeItem!.prompt);
          setGuidanceMode("local");
        }
      }
    }
    void loadGuide();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem?.id, session?.id]);

  function persist(next: InspectionSession) {
    setSession(next);
    saveSession(next);
  }

  async function onCapture(payload: { dataUrl: string; width: number; height: number }) {
    if (!session || !activeItem) return;
    setBusy(true);
    setError(null);
    try {
      const evidence = await sealCapture({
        checklistItemId: activeItem.id,
        label: activeItem.label,
        caption,
        notes,
        dataUrl: payload.dataUrl,
        width: payload.width,
        height: payload.height,
      });
      const next = attachEvidence(session, evidence, { replace: true });
      persist(next);
      const following = nextPendingItemId(next);
      if (following) setActiveId(following);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Capture failed");
    } finally {
      setBusy(false);
    }
  }

  function onSkip() {
    if (!session || !activeItem) return;
    const next = skipItem(session, activeItem.id, skipReason);
    persist(next);
    setSkipReason("");
    const following = nextPendingItemId(next);
    if (following) setActiveId(following);
  }

  function onAddNote() {
    if (!session) return;
    const next = addNote(session, sessionNote);
    persist(next);
    setSessionNote("");
  }

  if (!session || !packet) {
    return (
      <div className="app-shell">
        <p className="muted">Loading session…</p>
      </div>
    );
  }

  const activeProgress = session.progress.find((p) => p.itemId === activeId);
  const activeEvidence = session.evidence.filter((e) => e.checklistItemId === activeId);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>Inspection workspace</h1>
          <p>
            {session.claim.insuredName} · {session.claim.policyNumber} · {session.claim.inspectionAddress}
          </p>
        </div>
        <div className="meta-row">
          <span className={`pill ${packet.routing === "ready_for_adjuster" ? "ok" : "warn"}`}>
            {packet.routing === "ready_for_adjuster" ? "Ready for adjuster" : "Incomplete capture"}
          </span>
          <span className="pill">
            {packet.coverage.captured}/{packet.coverage.total} captured
          </span>
          <span className={`pill ${guidanceMode === "gemini" ? "ok" : ""}`}>
            Guide: {guidanceMode}
          </span>
          <Link className="ghost" href={`/packet?id=${session.id}`}>
            Open packet
          </Link>
          <Link className="ghost" href="/">
            New session
          </Link>
        </div>
      </header>

      <div className="grid-inspect">
        <section className="panel">
          <div className="panel-head">
            <h2>Camera</h2>
            <span className="mono muted">{activeItem?.id ?? "—"}</span>
          </div>
          <div className="panel-body">
            <CameraCapture onCapture={onCapture} disabled={busy || !activeItem} />
            {error ? <p className="error">{error}</p> : null}
          </div>
        </section>

        <section className="stack">
          <div className="panel">
            <div className="panel-head">
              <h2>Current angle</h2>
              <span className="mono muted">{activeProgress?.status ?? "pending"}</span>
            </div>
            <div className="panel-body stack">
              <h3 style={{ margin: 0 }}>{activeItem?.label}</h3>
              <p className="help" style={{ margin: 0 }}>
                {activeItem?.reason}
              </p>
              <div className="guidance-box">
                <strong>Live guide</strong>
                {guidance}
              </div>
              {activeItem?.tips?.length ? (
                <ul className="help" style={{ margin: 0, paddingLeft: 18 }}>
                  {activeItem.tips.map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              ) : null}
              <div className="field">
                <label htmlFor="caption">Caption sealed with evidence</label>
                <input id="caption" value={caption} onChange={(e) => setCaption(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="notes">Inspector notes (optional)</label>
                <textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="skipReason">Skip reason</label>
                <input
                  id="skipReason"
                  value={skipReason}
                  placeholder="Only if this angle cannot be captured"
                  onChange={(e) => setSkipReason(e.target.value)}
                />
              </div>
              <div className="btn-row">
                <button className="danger-ghost" type="button" onClick={onSkip} disabled={!activeItem}>
                  Skip item
                </button>
                {packet.routing === "ready_for_adjuster" ? (
                  <Link className="primary" href={`/packet?id=${session.id}`}>
                    Review adjuster packet
                  </Link>
                ) : null}
              </div>
              {activeEvidence.length ? (
                <div>
                  <p className="help" style={{ marginBottom: 6 }}>
                    Sealed for this item
                  </p>
                  <div className="thumb-grid">
                    {activeEvidence.map((ev) => (
                      <div className="thumb" key={ev.evidenceId}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={ev.dataUrl} alt={ev.label} />
                        <div className="cap mono">
                          {ev.sha256.slice(0, 12)}…
                          <br />
                          {new Date(ev.capturedAt).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <h2>Session notes</h2>
            </div>
            <div className="panel-body">
              <div className="field">
                <label htmlFor="sessionNote">Add note</label>
                <textarea
                  id="sessionNote"
                  value={sessionNote}
                  onChange={(e) => setSessionNote(e.target.value)}
                />
              </div>
              <div className="btn-row">
                <button className="ghost" type="button" onClick={onAddNote}>
                  Save note
                </button>
              </div>
              {session.sessionNotes.length ? (
                <ul className="help">
                  {session.sessionNotes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              ) : (
                <p className="help">No session notes yet.</p>
              )}
            </div>
          </div>
        </section>

        <aside className="panel">
          <div className="panel-head">
            <h2>Checklist</h2>
            <span className="mono muted">
              {packet.coverage.requiredPending} req left
            </span>
          </div>
          <div className="panel-body">
            <ul className="checklist">
              {WATER_DAMAGE_CHECKLIST.map((item) => {
                const row = session.progress.find((p) => p.itemId === item.id);
                const status = row?.status ?? "pending";
                return (
                  <li
                    key={item.id}
                    className={item.id === activeId ? "active" : undefined}
                    onClick={() => setActiveId(item.id)}
                  >
                    <span className={`status-dot ${status}`} />
                    <div>
                      <div>{item.label}</div>
                      <div className="mono muted">{item.priority}</div>
                    </div>
                    <span className="mono muted">{status}</span>
                  </li>
                );
              })}
            </ul>
            <div className="btn-row">
              <Link className="primary" href={`/packet?id=${session.id}`}>
                Packet view
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function InspectPage() {
  return (
    <Suspense
      fallback={
        <div className="app-shell">
          <p className="muted">Loading workspace…</p>
        </div>
      }
    >
      <InspectInner />
    </Suspense>
  );
}
