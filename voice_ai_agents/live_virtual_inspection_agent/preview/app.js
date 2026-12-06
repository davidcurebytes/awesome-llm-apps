const fixtureSelect = document.querySelector("#fixtureSelect");
const notesEl = document.querySelector("#notes");
const pinboardEl = document.querySelector("#pinboard");
const stampEl = document.querySelector("#stamp");
const transcriptEl = document.querySelector("#transcript");
const neededListEl = document.querySelector("#neededList");
const readinessEl = document.querySelector("#readiness");
const callStatus = document.querySelector("#callStatus");
const pageDate = document.querySelector("#pageDate");
const fixtureTitle = document.querySelector("#fixtureTitle");
const fixtureMeta = document.querySelector("#fixtureMeta");
const packetDialog = document.querySelector("#packetDialog");
const packetMarkdownEl = document.querySelector("#packetMarkdown");
const downloadPacket = document.querySelector("#downloadPacket");
const openPacket = document.querySelector("#openPacket");
const closePacket = document.querySelector("#closePacket");
const loadDefault = document.querySelector("#loadDefault");
const guidePanel = document.querySelector("#guidePanel");
const guideDone = document.querySelector("#guideDone");
const guideKicker = document.querySelector("#guideKicker");
const guidePrompt = document.querySelector("#guidePrompt");
const guideReason = document.querySelector("#guideReason");
const captureNext = document.querySelector("#captureNext");
const completeAll = document.querySelector("#completeAll");
const openPacketInline = document.querySelector("#openPacketInline");
const resetFixture = document.querySelector("#resetFixture");

const routeLabels = {
  safety_escalation: ["Escalate to human", "danger"],
  needs_human_review: ["Human review", "warning"],
  incomplete_capture: ["Incomplete capture", "warning"],
  ready_for_adjuster: ["Ready for adjuster", "success"],
};

const CAPTURE_CAPTIONS = {
  water_source: "Captured: water source / entry point in clear view.",
  water_line: "Captured: highest water line with a scale object.",
  damaged_flooring: "Captured: wet or damaged flooring overview and close-up.",
  affected_rooms: "Captured: doorway pan of the full affected room.",
  mitigation: "Captured: fans, dehumidifiers, or other mitigation in place.",
  fire_origin: "Captured: apparent fire or heat origin area from a safe distance.",
  smoke_damage: "Captured: smoke staining on ceilings, walls, or vents.",
  structural_damage: "Captured: charred or compromised materials without entering unsafe areas.",
  contents: "Captured: representative damaged contents sample.",
  roof_overview: "Captured: ground-level roof face overview.",
  roof_edge: "Captured: roof edge, drip edge, or soffit/fascia damage.",
  hail_impacts: "Captured: hail marks on soft metal with a coin for scale.",
  exterior_walls: "Captured: storm-facing exterior cladding.",
  roof_face: "Captured: damaged roof face end to end from the ground.",
  missing_shingles: "Captured: missing, creased, or lifted shingles.",
  interior_stain: "Captured: interior ceiling or attic stain related to the roof.",
  gutters_vents: "Captured: gutters, downspouts, and roof vents.",
  vehicle_overview: "Captured: full vehicle walkaround including the plate.",
  impact_point: "Captured: primary impact area close-up and context.",
  vin_odometer: "Captured: VIN plate and odometer reading.",
  scene_or_other_vehicle: "Captured: scene layout or other vehicle damage/plate.",
  airbags_interior: "Captured: cabin interior and airbag/seat condition.",
  entry_point: "Captured: forced entry point.",
  missing_area: "Captured: area where items were taken or vandalized.",
  serial_or_receipt: "Captured: ownership proof on camera.",
  police_report_ref: "Captured: police report number or incident card.",
  overview: "Captured: loss overview pan.",
  close_up: "Captured: damage close-up with a scale object.",
  adjacent_areas: "Captured: adjacent undamaged area for comparison.",
};

let catalog = [];
let current = null;
let baseline = null;
let downloadUrl = null;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Failed to load ${path}`);
  return response.json();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function requiredFactCount(inspection) {
  const keys = [
    "insured_name",
    "policy_number",
    "contact_method",
    "date_of_loss",
    "inspection_address",
    "loss_description",
  ];
  return keys.filter((key) => {
    const value = String(inspection?.[key] || "").trim().toLowerCase();
    return value && value !== "not specified";
  }).length;
}

function outstandingItems() {
  return (current?.checklist?.items || []).filter((item) => !item.already_captured);
}

function nextItem() {
  return outstandingItems()[0] || null;
}

function computeProgress() {
  const items = current.checklist?.items || [];
  const facts = requiredFactCount(current.inspection);
  return Math.round((100 * (facts + items.filter((item) => item.already_captured).length)) / Math.max(1, 6 + items.length));
}

function computeRoute() {
  if (outstandingItems().length) return "incomplete_capture";
  return "ready_for_adjuster";
}

function rebuildPacket() {
  const items = current.checklist?.items || [];
  const insp = current.inspection || {};
  const classification = current.classification || {};
  const route = computeRoute();
  const next = nextItem();
  const summary = String(insp.raw_narrative_summary || insp.loss_description || "not specified")
    .trim()
    .replace(/\.+$/, "");
  const handoff =
    `${insp.insured_name || "Unknown insured"} — ` +
    `${String(classification.peril_type || current.peril_type || "other").replaceAll("_", " ")} inspection at ` +
    `${insp.inspection_address || "an unknown location"} on ${insp.date_of_loss || "an unknown date"}. ` +
    `Summary: ${summary || "not specified"}. ` +
    `Estimated loss: ${insp.estimated_loss_usd ?? "not supplied"}.`;
  const nextPrompt = next
    ? next.prompt
    : "The guided capture checklist for this peril is complete. Download the adjuster packet when you are ready. This packet has not been submitted and does not approve payment or coverage.";
  const checklistLines = items
    .map((item) => {
      const mark = item.already_captured ? "x" : " ";
      return `- [${mark}] **${item.label}** (\`${item.item_id}\`) — ${item.reason}\n  - Prompt: ${item.prompt}`;
    })
    .join("\n");
  const findings = outstandingItems().length
    ? outstandingItems()
        .map(
          (item) =>
            `- \`CAP-001\` [medium] Outstanding capture: ${item.label}. ${item.reason}`
        )
        .join("\n")
    : "- No deterministic capture findings were generated.";
  const evidenceLines = (current.sample_evidence || [])
    .map((item) => {
      const ids = (item.checklist_item_ids || []).join(", ") || "unmapped";
      return `- ${item.id}: ${item.caption} — ${item.confirmed ? "confirmed" : "unconfirmed"}; checklist=${ids}`;
    })
    .join("\n");

  const markdown = `# Live Virtual Inspection Packet

**Peril:** ${String(classification.peril_type || current.peril_type || "other").replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}  
**Inspection status:** Valid  
**Severity:** ${String(classification.severity || "medium").replace(/\b\w/g, (c) => c.toUpperCase())}  
**Routing decision:** ${route.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}  
**Human settlement required:** Yes — this packet does not approve coverage or payment.

## Missing Information
- No required inspection fields are missing.

## Guided Capture Checklist
${checklistLines || "- No capture angles identified for this peril."}

## Evidence Manifest
${evidenceLines || "No evidence captured."}

## Inspection Notes
- This inspection packet is assistive only. Settlement and coverage decisions stay with a licensed adjuster.
- Peril checklist applied: ${String(classification.peril_type || current.peril_type || "other").replaceAll("_", " ")}.
- Hosted fixture preview updated the capture checklist interactively.

## Adjuster Handoff Summary
${handoff}

## Next Capture Prompt
${nextPrompt}

## Deterministic Findings
${findings}

## Safety Signals
- No deterministic safety signal was triggered.

## Audit Trail
1. Loaded offline fixture facts.
2. Applied peril capture checklist.
3. Updated captures in hosted preview.
4. Final route selected: ${route}.
5. Human settlement required: coverage and payment stay with a licensed adjuster.

---
Educational demo only. Not a coverage determination, settlement offer, or carrier submission.
`;

  current.progress = computeProgress();
  current.packet = {
    ...(current.packet || {}),
    markdown,
    routing_decision: route,
    severity: classification.severity || current.packet?.severity || "medium",
    adjuster_handoff_summary: handoff,
    next_capture_prompt: nextPrompt,
    human_settlement_required: true,
    missing_information: [],
  };
  current.checklist.next_prompt = nextPrompt;
}

async function init() {
  pageDate.textContent = `Virtual inspection notes · ${new Date().toLocaleDateString([], {
    month: "short",
    day: "numeric",
  })}`;
  try {
    const data = await fetchJson("./data/catalog.json");
    catalog = data.fixtures || [];
    fixtureSelect.innerHTML = `<option value="">Choose a fixture…</option>`;
    for (const item of catalog) {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.title;
      fixtureSelect.appendChild(option);
    }
    const preferred = catalog.find((item) => item.id === "basement_water") || catalog[0];
    if (preferred) await loadFixture(preferred.id);
  } catch (error) {
    fixtureSelect.innerHTML = `<option value="">Failed to load fixtures</option>`;
    fixtureTitle.textContent = error.message;
    callStatus.textContent = "Error";
    callStatus.className = "pill danger";
  }
}

async function loadFixture(id) {
  if (!id) return;
  const payload = await fetchJson(`./data/${id}.json`);
  baseline = clone(payload);
  current = clone(payload);
  rebuildPacket();
  fixtureSelect.value = id;
  render();
}

function captureItem(item, { announce = true } = {}) {
  if (!item || item.already_captured) return;
  const evidenceId = `cap-${item.item_id}-${Date.now().toString(36)}`;
  item.already_captured = true;
  item.status = "confirmed";
  item.evidence_ids = [evidenceId];
  current.sample_evidence = current.sample_evidence || [];
  current.sample_evidence.push({
    id: evidenceId,
    checklist_item_ids: [item.item_id],
    label: item.label,
    caption: CAPTURE_CAPTIONS[item.item_id] || `Captured: ${item.label}.`,
    confirmed: true,
    captured_at: new Date().toISOString(),
    evidence_type: "guided capture",
  });
  if (announce) {
    current.dialogue = current.dialogue || [];
    current.dialogue.push({
      speaker: "Agent",
      text: `Got it — I pinned “${item.label}”. ${nextItem() ? "Next I'll ask for another angle." : "That completes the required captures for this peril."}`,
    });
  }
}

function captureNextAngle() {
  const item = nextItem();
  if (!item) return;
  captureItem(item);
  rebuildPacket();
  render();
}

function completeRemaining() {
  const remaining = outstandingItems();
  for (const item of remaining) captureItem(item, { announce: false });
  if (remaining.length) {
    current.dialogue = current.dialogue || [];
    current.dialogue.push({
      speaker: "Agent",
      text: `I marked the remaining ${remaining.length} capture angle${remaining.length === 1 ? "" : "s"} complete for this demo. The adjuster packet is ready to download.`,
    });
  }
  rebuildPacket();
  render();
}

function render() {
  if (!current) return;
  const packet = current.packet || {};
  const route = packet.routing_decision || "incomplete_capture";
  const [label, tone] = routeLabels[route] || [route, "warning"];
  const next = nextItem();

  fixtureTitle.textContent = current.title;
  fixtureMeta.textContent = [
    current.peril_type?.replaceAll("_", " "),
    current.line,
    `${current.progress ?? 0}% captured`,
    "human settlement required",
  ]
    .filter(Boolean)
    .join(" · ");

  callStatus.textContent = next ? "Guiding capture" : "Ready for adjuster";
  callStatus.className = `pill ${next ? "warning" : ""}`;

  stampEl.hidden = false;
  stampEl.textContent = label;
  stampEl.className = `stamp ${tone}`;

  readinessEl.textContent = `${current.progress ?? 0}% captured`;
  readinessEl.className = `pill ${(current.progress || 0) >= 80 ? "" : (current.progress || 0) >= 40 ? "warning" : "neutral"}`;

  if (next) {
    guidePanel.hidden = false;
    guideDone.hidden = true;
    guideKicker.textContent = `Next angle · ${next.label}`;
    guidePrompt.textContent = next.prompt;
    guideReason.textContent = next.reason;
  } else {
    guidePanel.hidden = true;
    guideDone.hidden = false;
  }

  renderTranscript();
  renderNotes();
  renderChecklist();
  renderEvidence();

  packetMarkdownEl.textContent = packet.markdown || "No packet yet.";
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = URL.createObjectURL(new Blob([packet.markdown || ""], { type: "text/markdown;charset=utf-8" }));
  downloadPacket.href = downloadUrl;
  downloadPacket.download = `${current.id}-inspection-packet.md`;
}

function renderTranscript() {
  const turns = current.dialogue || [];
  transcriptEl.innerHTML = turns.length
    ? turns
        .map((turn) => {
          const speaker = turn.speaker === "Agent" ? "Agent" : "Insured";
          const cls = speaker === "Agent" ? "agent" : "claimant";
          const who = speaker === "Agent" ? "AI" : "You";
          return `<article class="turn ${cls}"><span class="who">${who}</span><p>${escapeHtml(turn.text)}</p></article>`;
        })
        .join("")
    : `<article class="turn system"><span class="who">!</span><p>No dialogue in this fixture.</p></article>`;
  transcriptEl.scrollTop = transcriptEl.scrollHeight;
}

function renderNotes() {
  const insp = current.inspection || {};
  const packet = current.packet || {};
  const next = nextItem();
  const notes = [];
  notes.push({
    cls: "title",
    text: [insp.insured_name, insp.policy_number].filter(Boolean).join("  ·  "),
  });
  notes.push({
    text: [insp.inspection_address, insp.date_of_loss].filter(Boolean).join(", "),
  });
  notes.push({ text: insp.loss_description || packet.adjuster_handoff_summary || "" });
  if (insp.severity_notes && insp.severity_notes !== "not specified") {
    notes.push({ cls: "aside", text: `Severity: ${insp.severity_notes}` });
  }
  notes.push({
    cls: next ? "blank" : "check",
    text: next ? `Next: ${next.label}` : "Checklist complete — packet ready for adjuster.",
    blank: Boolean(next),
  });
  notes.push({
    cls: "flag",
    text: "Human settlement required — no auto-pay or coverage confirmation.",
  });
  notesEl.innerHTML = notes
    .filter((note) => note.text)
    .map(
      (note) =>
        `<div class="note ${note.cls || ""}">${escapeHtml(note.text)}${note.blank ? '<span class="blank-line"></span>' : ""}</div>`
    )
    .join("");
}

function renderChecklist() {
  const items = current.checklist?.items || [];
  const nextId = nextItem()?.item_id;
  neededListEl.innerHTML = items.length
    ? items
        .map((item) => {
          const done = item.already_captured;
          const active = item.item_id === nextId;
          return `<li class="${done ? "done" : ""} ${active ? "active-item" : ""}" data-item-id="${escapeHtml(item.item_id)}">
            <span class="tick-box"></span>
            <span>
              <strong>${escapeHtml(item.label)}</strong> — ${escapeHtml(item.status || "pending")}
              <br><em>${escapeHtml(item.prompt)}</em>
              ${done || !active ? "" : `<br><button type="button" class="inline-capture" data-capture="${escapeHtml(item.item_id)}">Capture</button>`}
            </span>
          </li>`;
        })
        .join("")
    : `<li class="empty">No checklist items.</li>`;
}

function renderEvidence() {
  const evidence = current.sample_evidence || [];
  pinboardEl.innerHTML = evidence.length
    ? evidence
        .map(
          (item, index) => `
      <figure class="polaroid evidence-card" style="--tilt: ${index % 2 ? 2 : -2.5}deg">
        <strong>${escapeHtml(item.label || item.id)}</strong>
        <span>${escapeHtml(item.caption || "")}</span>
        <span class="tag ${item.confirmed ? "" : "unconfirmed"}">${item.confirmed ? "Confirmed capture" : "Unconfirmed"} · ${(item.checklist_item_ids || []).join(", ") || "unmapped"}</span>
      </figure>`
        )
        .join("")
    : `<p class="aside-empty">No evidence pinned yet. Capture the next checklist angle.</p>`;
}

fixtureSelect.addEventListener("change", () => {
  if (fixtureSelect.value) {
    loadFixture(fixtureSelect.value).catch((error) => {
      fixtureTitle.textContent = error.message;
    });
  }
});

loadDefault.addEventListener("click", () => {
  const preferred = catalog.find((item) => item.id === "basement_water") || catalog[0];
  if (preferred) loadFixture(preferred.id);
});

captureNext.addEventListener("click", () => captureNextAngle());
completeAll.addEventListener("click", () => completeRemaining());
openPacket.addEventListener("click", () => {
  if (!current) return;
  packetDialog.showModal();
});
openPacketInline.addEventListener("click", () => {
  if (!current) return;
  packetDialog.showModal();
});
resetFixture.addEventListener("click", () => {
  if (!baseline) return;
  current = clone(baseline);
  rebuildPacket();
  render();
});
closePacket.addEventListener("click", () => packetDialog.close());

neededListEl.addEventListener("click", (event) => {
  const button = event.target.closest("[data-capture]");
  if (!button) return;
  const item = (current.checklist?.items || []).find((entry) => entry.item_id === button.dataset.capture);
  if (!item) return;
  captureItem(item);
  rebuildPacket();
  render();
});

init();
