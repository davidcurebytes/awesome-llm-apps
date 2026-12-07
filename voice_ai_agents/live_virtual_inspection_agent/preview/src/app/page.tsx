"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SAMPLE_CLAIM } from "@/lib/checklist";
import { createSession, saveSession, loadSession } from "@/lib/session";
import type { ClaimDetails } from "@/lib/types";

export default function HomePage() {
  const router = useRouter();
  const [claim, setClaim] = useState<ClaimDetails>(SAMPLE_CLAIM);
  const [guidance, setGuidance] = useState<"local" | "gemini" | "checking">("checking");
  const [lastId, setLastId] = useState<string | null>(null);

  useEffect(() => {
    const id = localStorage.getItem("lvi-last-session");
    if (id && loadSession(id)) setLastId(id);
    fetch("/api/status")
      .then((r) => r.json())
      .then((data) => setGuidance(data.guidance === "gemini" ? "gemini" : "local"))
      .catch(() => setGuidance("local"));
  }, []);

  function update<K extends keyof ClaimDetails>(key: K, value: ClaimDetails[K]) {
    setClaim((prev) => ({ ...prev, [key]: value }));
  }

  function start() {
    const session = createSession(claim);
    saveSession(session);
    router.push(`/inspect?id=${session.id}`);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>Live Virtual Inspection</h1>
          <p>Basement water damage · camera capture · sealed adjuster packet</p>
        </div>
        <div className="meta-row">
          <span className={`pill ${guidance === "gemini" ? "ok" : "warn"}`}>
            Guidance: {guidance === "checking" ? "…" : guidance}
          </span>
          <span className="pill">Claim type: basement water</span>
        </div>
      </header>

      <div className="grid-start">
        <section className="panel">
          <div className="panel-head">
            <h2>Open inspection session</h2>
            <span className="mono muted">FNOL → guided capture</span>
          </div>
          <div className="panel-body">
            <p className="help" style={{ marginTop: 0 }}>
              Start a real inspection for an insured on site. Sample claim fields are prefilled so you
              can jump straight to camera capture; edit anything that matters for the packet.
            </p>
            <div className="field-grid">
              <div className="field">
                <label htmlFor="insuredName">Insured</label>
                <input
                  id="insuredName"
                  value={claim.insuredName}
                  onChange={(e) => update("insuredName", e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="policyNumber">Policy #</label>
                <input
                  id="policyNumber"
                  value={claim.policyNumber}
                  onChange={(e) => update("policyNumber", e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="claimNumber">Claim #</label>
                <input
                  id="claimNumber"
                  value={claim.claimNumber}
                  placeholder="optional"
                  onChange={(e) => update("claimNumber", e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="contactMethod">Contact</label>
                <input
                  id="contactMethod"
                  value={claim.contactMethod}
                  onChange={(e) => update("contactMethod", e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="dateOfLoss">Date of loss</label>
                <input
                  id="dateOfLoss"
                  type="date"
                  value={claim.dateOfLoss}
                  onChange={(e) => update("dateOfLoss", e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="inspectionAddress">Inspection address</label>
                <input
                  id="inspectionAddress"
                  value={claim.inspectionAddress}
                  onChange={(e) => update("inspectionAddress", e.target.value)}
                />
              </div>
              <div className="field full">
                <label htmlFor="lossDescription">Loss description</label>
                <textarea
                  id="lossDescription"
                  value={claim.lossDescription}
                  onChange={(e) => update("lossDescription", e.target.value)}
                />
              </div>
              <div className="field full">
                <label htmlFor="severityNotes">Severity notes</label>
                <textarea
                  id="severityNotes"
                  value={claim.severityNotes}
                  onChange={(e) => update("severityNotes", e.target.value)}
                />
              </div>
              <div className="field full">
                <label htmlFor="injuriesOrSafety">Injuries / safety</label>
                <input
                  id="injuriesOrSafety"
                  value={claim.injuriesOrSafety}
                  onChange={(e) => update("injuriesOrSafety", e.target.value)}
                />
              </div>
            </div>
            <div className="btn-row">
              <button className="primary" type="button" onClick={start}>
                Start inspection
              </button>
              {lastId ? (
                <button
                  className="ghost"
                  type="button"
                  onClick={() => router.push(`/inspect?id=${lastId}`)}
                >
                  Resume last session
                </button>
              ) : null}
            </div>
          </div>
        </section>

        <aside className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>What this does</h2>
            </div>
            <div className="panel-body">
              <ol className="help" style={{ margin: 0, paddingLeft: 18 }}>
                <li>Walk the water-damage checklist item by item.</li>
                <li>Capture real camera frames per angle (not fixture images).</li>
                <li>Seal each frame with SHA-256, timestamp, and item metadata.</li>
                <li>Review coverage gaps and download an adjuster ZIP packet.</li>
              </ol>
              <p className="help">
                Works fully without API keys. Optional <span className="mono">GOOGLE_API_KEY</span>{" "}
                upgrades coaching text via Gemini; capture + packet never require it.
              </p>
            </div>
          </section>
          <section className="panel">
            <div className="panel-head">
              <h2>Checklist preview</h2>
            </div>
            <div className="panel-body">
              <ul className="checklist">
                {[
                  ["Water source / entry point", "required"],
                  ["Water line on walls/floors", "required"],
                  ["Damaged flooring / carpet", "required"],
                  ["Room overview", "required"],
                  ["Mitigation already done", "recommended"],
                ].map(([label, priority]) => (
                  <li key={label}>
                    <span className="status-dot pending" />
                    <span>{label}</span>
                    <span className="mono muted">{priority === "required" ? "req" : "rec"}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
