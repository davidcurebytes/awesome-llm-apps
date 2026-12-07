"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { WATER_DAMAGE_CHECKLIST } from "@/lib/checklist";
import { buildPacketSummary, buildPacketZip, downloadBlob } from "@/lib/packet";
import { loadSession } from "@/lib/session";
import type { InspectionSession } from "@/lib/types";

function PacketInner() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("id") || "";
  const [session, setSession] = useState<InspectionSession | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
  }, [id, router]);

  const packet = useMemo(() => (session ? buildPacketSummary(session) : null), [session]);

  async function onDownload() {
    if (!session) return;
    setDownloading(true);
    setError(null);
    try {
      const blob = await buildPacketZip(session);
      downloadBlob(blob, `inspection-packet-${session.id.slice(0, 8)}.zip`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed");
    } finally {
      setDownloading(false);
    }
  }

  if (!session || !packet) {
    return (
      <div className="app-shell">
        <p className="muted">Loading packet…</p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>Adjuster packet</h1>
          <p>
            Session {session.id.slice(0, 8)} · generated {new Date(packet.generatedAt).toLocaleString()}
          </p>
        </div>
        <div className="meta-row">
          <span className={`pill ${packet.routing === "ready_for_adjuster" ? "ok" : "warn"}`}>
            {packet.routing}
          </span>
          <span className="pill danger">Human settlement required</span>
          <Link className="ghost" href={`/inspect?id=${session.id}`}>
            Back to capture
          </Link>
          <button className="primary" type="button" onClick={onDownload} disabled={downloading}>
            {downloading ? "Building ZIP…" : "Download ZIP"}
          </button>
        </div>
      </header>

      {error ? <p className="error">{error}</p> : null}

      <div className="grid-start">
        <div className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>Coverage</h2>
              <span className="mono muted">
                {packet.coverage.captured}/{packet.coverage.total}
              </span>
            </div>
            <div className="panel-body">
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {WATER_DAMAGE_CHECKLIST.map((item) => {
                    const row = session.progress.find((p) => p.itemId === item.id);
                    const ev = session.evidence.filter((e) => e.checklistItemId === item.id);
                    return (
                      <tr key={item.id}>
                        <td>{item.label}</td>
                        <td className="mono">{item.priority}</td>
                        <td className="mono">{row?.status ?? "pending"}</td>
                        <td className="mono">{ev.length ? `${ev.length} sealed` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Gaps</h2>
              <span className="mono muted">{packet.gaps.length}</span>
            </div>
            <div className="panel-body">
              {packet.gaps.length === 0 ? (
                <p className="help">No gaps — all checklist items captured or skipped.</p>
              ) : (
                <ul className="checklist">
                  {packet.gaps.map((gap) => (
                    <li key={gap.itemId}>
                      <span className={`status-dot ${gap.status}`} />
                      <div>
                        <div>{gap.label}</div>
                        <div className="mono muted">
                          {gap.priority} · {gap.status}
                        </div>
                      </div>
                      <span />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Evidence thumbs</h2>
              <span className="mono muted">{session.evidence.length}</span>
            </div>
            <div className="panel-body">
              {session.evidence.length === 0 ? (
                <p className="help">No sealed frames yet. Capture from the inspection workspace.</p>
              ) : (
                <div className="thumb-grid">
                  {session.evidence.map((ev) => (
                    <div className="thumb" key={ev.evidenceId}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ev.dataUrl} alt={ev.label} />
                      <div className="cap">
                        <strong>{ev.label}</strong>
                        <div className="mono">
                          sha256:{ev.sha256.slice(0, 16)}…
                          <br />
                          {new Date(ev.capturedAt).toLocaleString()}
                          <br />
                          {ev.byteLength} bytes
                        </div>
                        <div>{ev.caption}</div>
                        {ev.notes ? <div className="muted">{ev.notes}</div> : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>Claim snapshot</h2>
            </div>
            <div className="panel-body">
              <table className="table">
                <tbody>
                  {(
                    [
                      ["Insured", session.claim.insuredName],
                      ["Policy", session.claim.policyNumber],
                      ["Claim #", session.claim.claimNumber || "not assigned"],
                      ["Contact", session.claim.contactMethod],
                      ["DOL", session.claim.dateOfLoss],
                      ["Address", session.claim.inspectionAddress],
                      ["Loss", session.claim.lossDescription],
                      ["Severity", session.claim.severityNotes],
                      ["Safety", session.claim.injuriesOrSafety],
                    ] as const
                  ).map(([k, v]) => (
                    <tr key={k}>
                      <th style={{ width: 90 }}>{k}</th>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Packet markdown</h2>
            </div>
            <div className="panel-body">
              <pre className="packet-md">{packet.markdown}</pre>
              <p className="help">
                ZIP includes <span className="mono">inspection.md</span>,{" "}
                <span className="mono">evidence.json</span>,{" "}
                <span className="mono">session.json</span>, and sealed images under{" "}
                <span className="mono">evidence/</span>.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

export default function PacketPage() {
  return (
    <Suspense
      fallback={
        <div className="app-shell">
          <p className="muted">Loading packet…</p>
        </div>
      }
    >
      <PacketInner />
    </Suspense>
  );
}
