import type { SealedEvidence } from "./types";

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as unknown as BufferSource);
  return toHex(digest);
}

export function dataUrlToBytes(dataUrl: string): { mimeType: string; bytes: Uint8Array } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) {
    throw new Error("Invalid data URL");
  }
  const mimeType = match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { mimeType, bytes };
}

function copyBytes(bytes: Uint8Array): Uint8Array {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

export async function sealCapture(input: {
  checklistItemId: string;
  label: string;
  caption: string;
  notes: string;
  dataUrl: string;
  width: number;
  height: number;
}): Promise<SealedEvidence> {
  const { mimeType, bytes } = dataUrlToBytes(input.dataUrl);
  const sha256 = await sha256Hex(copyBytes(bytes));
  const capturedAt = new Date().toISOString();
  const evidenceId = `ev-${input.checklistItemId}-${capturedAt.replace(/[:.]/g, "")}-${sha256.slice(0, 8)}`;

  return {
    evidenceId,
    checklistItemId: input.checklistItemId,
    label: input.label,
    caption: input.caption.trim() || `Captured: ${input.label}`,
    notes: input.notes.trim(),
    capturedAt,
    sha256,
    mimeType,
    byteLength: bytes.byteLength,
    dataUrl: input.dataUrl,
    width: input.width,
    height: input.height,
    source: "browser_camera",
  };
}

export function verifySeal(evidence: SealedEvidence): Promise<boolean> {
  const { bytes } = dataUrlToBytes(evidence.dataUrl);
  return sha256Hex(copyBytes(bytes)).then((hash) => hash === evidence.sha256);
}
