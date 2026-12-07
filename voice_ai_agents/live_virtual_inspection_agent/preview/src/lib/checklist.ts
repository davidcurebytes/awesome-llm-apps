import type { ChecklistItem, ClaimDetails } from "./types";

/** Basement water damage — single clear claim type for a usable ops flow. */
export const WATER_DAMAGE_CHECKLIST: ChecklistItem[] = [
  {
    id: "water_source",
    label: "Water source / entry point",
    prompt:
      "Frame the water source or entry point clearly—sump pit, pipe, window well, or door threshold. Hold steady for 2 seconds.",
    reason: "Documents origin of water for cause-of-loss review.",
    priority: "required",
    tips: [
      "Include surrounding floor/wall so the location is obvious.",
      "If the sump is open, keep hands clear and do not reach into water.",
    ],
  },
  {
    id: "water_line",
    label: "Water line on walls/floors",
    prompt:
      "Show the highest water line on a wall or cabinet. Place a measuring tape, ruler, or known object for scale in the frame.",
    reason: "Establishes inundation height for severity.",
    priority: "required",
    tips: [
      "Shoot perpendicular to the wall so the line is readable.",
      "Include baseboard or flooring for context.",
    ],
  },
  {
    id: "damaged_flooring",
    label: "Damaged flooring / carpet",
    prompt:
      "Pan slowly across the wet or damaged flooring, then capture a close-up of one clearly damaged area.",
    reason: "Supports contents and flooring repair scope.",
    priority: "required",
    tips: [
      "Avoid walking on saturated carpet if it feels unstable.",
      "Close-up should show texture change or staining.",
    ],
  },
  {
    id: "affected_rooms",
    label: "Room overview",
    prompt:
      "Stand in a doorway and slowly pan the full affected room so layout, openings, and extent of damage are visible.",
    reason: "Gives adjuster spatial context for the loss.",
    priority: "required",
    tips: [
      "Start at one corner and rotate slowly.",
      "Include stairs or exits if they are in frame.",
    ],
  },
  {
    id: "mitigation",
    label: "Mitigation already done",
    prompt:
      "Show any fans, dehumidifiers, pulled carpet, wet vac, or other mitigation already in place. If none, photograph the area and note that in the caption.",
    reason: "Documents steps taken to prevent further damage.",
    priority: "recommended",
    tips: [
      "Capture equipment serial/brand plates if visible.",
      "If nothing is set up yet, capture the dry staging area and note “no mitigation yet.”",
    ],
  },
];

export const SAMPLE_CLAIM: ClaimDetails = {
  insuredName: "Maya Singh",
  policyNumber: "H0-44721",
  claimNumber: "",
  contactMethod: "415-555-0134",
  dateOfLoss: new Date().toISOString().slice(0, 10),
  inspectionAddress: "1842 Larimer Street, Denver, CO",
  lossDescription:
    "Finished basement flooded after sump pump failure; soaked carpet and water line on drywall.",
  severityNotes: "Localized finished basement; water appears standing / recently drained.",
  injuriesOrSafety: "None reported. No electrical hazard observed at intake.",
};

export function getChecklist(): ChecklistItem[] {
  return WATER_DAMAGE_CHECKLIST;
}

export function getItem(itemId: string): ChecklistItem | undefined {
  return WATER_DAMAGE_CHECKLIST.find((item) => item.id === itemId);
}
