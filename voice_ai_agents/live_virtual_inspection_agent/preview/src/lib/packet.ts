import JSZip from "jszip";
import { WATER_DAMAGE_CHECKLIST } from "./checklist";
import { dataUrlToBytes } from "./evidence";
import type { InspectionSession, PacketSummary } from "./types";

export function buildPacketSummary(session: InspectionSession): PacketSummary {
  const items = WATER_DAMAGE_CHECKLIST;
  const byId = new Map(session.progress.map((p) => [p.itemId, p]));
  let captured = 0;
  let skipped = 0;
  let pending = 0;
  let requiredPending = 0;
  let requiredMissing = 0;
  const gaps: PacketSummary["gaps"] = [];

  for (const item of items) {
    const row = byId.get(item.id);
    const status = row?.status ?? "pending";
    if (status === "captured") captured += 1;
    else if (status === "skipped") {
      skipped += 1;
      if (item.priority === "required") requiredMissing += 1;
    } else {
      pending += 1;
      if (item.priority === "required") {
        requiredPending += 1;
        requiredMissing += 1;
      }
    }
    if (status !== "captured") {
      gaps.push({
        itemId: item.id,
        label: item.label,
        priority: item.priority,
        status,
      });
    }
  }

  // Ready only when every required angle is sealed — skips still leave gaps for the adjuster.
  const routing = requiredMissing === 0 ? "ready_for_adjuster" : "incomplete_capture";
  const generatedAt = new Date().toISOString();

  const evidenceRows = session.evidence.map(({ dataUrl: _d, ...rest }) => ({
    ...rest,
    hasImage: Boolean(_d),
  }));

  const markdown = renderMarkdown(session, {
    captured,
    skipped,
    pending,
    requiredPending,
    routing,
    generatedAt,
  });

  return {
    sessionId: session.id,
    generatedAt,
    claimType: session.claimType,
    claim: session.claim,
    coverage: {
      total: items.length,
      captured,
      skipped,
      pending,
      requiredPending,
    },
    gaps,
    evidence: evidenceRows,
    routing,
    humanSettlementRequired: true,
    markdown,
  };
}

function renderMarkdown(
  session: InspectionSession,
  meta: {
    captured: number;
    skipped: number;
    pending: number;
    requiredPending: number;
    routing: string;
    generatedAt: string;
  },
): string {
  const c = session.claim;
  const lines: string[] = [
    `# Virtual inspection packet — basement water damage`,
    ``,
    `Generated: ${meta.generatedAt}`,
    `Session: ${session.id}`,
    `Routing: **${meta.routing}**`,
    `Human settlement required: **yes** (coverage/payment stay with licensed adjuster)`,
    ``,
    `## Claim`,
    ``,
    `| Field | Value |`,
    `| --- | --- |`,
    `| Insured | ${c.insuredName} |`,
    `| Policy | ${c.policyNumber} |`,
    `| Claim # | ${c.claimNumber || "not assigned"} |`,
    `| Contact | ${c.contactMethod} |`,
    `| Date of loss | ${c.dateOfLoss} |`,
    `| Address | ${c.inspectionAddress} |`,
    `| Loss | ${c.lossDescription} |`,
    `| Severity notes | ${c.severityNotes} |`,
    `| Safety | ${c.injuriesOrSafety} |`,
    ``,
    `## Checklist coverage`,
    ``,
    `- Captured: ${meta.captured}`,
    `- Skipped: ${meta.skipped}`,
    `- Pending: ${meta.pending} (required pending: ${meta.requiredPending})`,
    ``,
  ];

  for (const item of WATER_DAMAGE_CHECKLIST) {
    const row = session.progress.find((p) => p.itemId === item.id);
    const status = row?.status ?? "pending";
    const ev = session.evidence.filter((e) => e.checklistItemId === item.id);
    lines.push(`### ${item.label} — ${status}`);
    lines.push(`Priority: ${item.priority}`);
    if (row?.skipReason) lines.push(`Skip reason: ${row.skipReason}`);
    if (ev.length === 0) {
      lines.push(`Evidence: none`);
    } else {
      for (const e of ev) {
        lines.push(
          `- ${e.evidenceId} · ${e.capturedAt} · sha256:${e.sha256} · ${e.byteLength} bytes · ${e.caption}`,
        );
        if (e.notes) lines.push(`  Notes: ${e.notes}`);
      }
    }
    lines.push(``);
  }

  if (session.sessionNotes.length) {
    lines.push(`## Session notes`, ``);
    for (const note of session.sessionNotes) lines.push(`- ${note}`);
    lines.push(``);
  }

  lines.push(
    `## Manifest`,
    ``,
    `Images are stored under \`evidence/\` in the ZIP. Hashes are SHA-256 of the raw image bytes at capture time.`,
    ``,
  );

  return lines.join("\n");
}

export async function buildPacketZip(session: InspectionSession): Promise<Blob> {
  const summary = buildPacketSummary(session);
  const zip = new JSZip();
  zip.file("inspection.md", summary.markdown);
  zip.file(
    "evidence.json",
    JSON.stringify(
      {
        ...summary,
        evidence: session.evidence.map(({ dataUrl, ...meta }) => ({
          ...meta,
          file: `evidence/${meta.evidenceId}.${extFor(meta.mimeType)}`,
        })),
      },
      null,
      2,
    ),
  );
  zip.file(
    "session.json",
    JSON.stringify(
      {
        id: session.id,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        claimType: session.claimType,
        claim: session.claim,
        progress: session.progress,
        sessionNotes: session.sessionNotes,
        guidanceMode: session.guidanceMode,
      },
      null,
      2,
    ),
  );

  const folder = zip.folder("evidence");
  for (const item of session.evidence) {
    const { bytes } = dataUrlToBytes(item.dataUrl);
    folder?.file(`${item.evidenceId}.${extFor(item.mimeType)}`, bytes);
  }

  return zip.generateAsync({ type: "blob" });
}

function extFor(mime: string): string {
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  return "jpg";
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
