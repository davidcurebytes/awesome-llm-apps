export type ClaimType = "basement_water";

export type ChecklistPriority = "required" | "recommended";

export type ItemStatus = "pending" | "captured" | "skipped";

export interface ChecklistItem {
  id: string;
  label: string;
  prompt: string;
  reason: string;
  priority: ChecklistPriority;
  tips: string[];
}

export interface ClaimDetails {
  insuredName: string;
  policyNumber: string;
  claimNumber: string;
  contactMethod: string;
  dateOfLoss: string;
  inspectionAddress: string;
  lossDescription: string;
  severityNotes: string;
  injuriesOrSafety: string;
}

export interface SealedEvidence {
  evidenceId: string;
  checklistItemId: string;
  label: string;
  caption: string;
  notes: string;
  capturedAt: string;
  sha256: string;
  mimeType: string;
  byteLength: number;
  /** data URL kept in session storage for thumbs / packet ZIP */
  dataUrl: string;
  width: number;
  height: number;
  source: "browser_camera";
}

export interface ChecklistProgress {
  itemId: string;
  status: ItemStatus;
  evidenceIds: string[];
  skipReason?: string;
}

export interface InspectionSession {
  id: string;
  createdAt: string;
  updatedAt: string;
  claimType: ClaimType;
  claim: ClaimDetails;
  progress: ChecklistProgress[];
  evidence: SealedEvidence[];
  sessionNotes: string[];
  guidanceMode: "local" | "gemini";
}

export interface PacketSummary {
  sessionId: string;
  generatedAt: string;
  claimType: ClaimType;
  claim: ClaimDetails;
  coverage: {
    total: number;
    captured: number;
    skipped: number;
    pending: number;
    requiredPending: number;
  };
  gaps: Array<{ itemId: string; label: string; priority: ChecklistPriority; status: ItemStatus }>;
  evidence: Array<Omit<SealedEvidence, "dataUrl"> & { hasImage: boolean }>;
  routing: "ready_for_adjuster" | "incomplete_capture";
  humanSettlementRequired: true;
  markdown: string;
}
