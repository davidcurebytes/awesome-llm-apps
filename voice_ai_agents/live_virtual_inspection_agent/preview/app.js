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

const routeLabels = {
  safety_escalation: ["Escalate to human", "danger"],
  needs_human_review: ["Human review", "warning"],
  incomplete_capture: ["Incomplete capture", "warning"],
  ready_for_adjuster: ["Ready for adjuster", "success"],
};

let catalog = [];
let current = null;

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
      option.textContent = `${item.title} (${item.progress}% captured)`;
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
  current = payload;
  fixtureSelect.value = id;
  render();
}

function render() {
  if (!current) return;
  const packet = current.packet || {};
  const route = packet.routing_decision || "incomplete_capture";
  const [label, tone] = routeLabels[route] || [route, "warning"];

  fixtureTitle.textContent = current.title;
  fixtureMeta.textContent = [
    current.peril_type?.replaceAll("_", " "),
    current.line,
    `${current.progress ?? 0}% captured`,
    "human settlement required",
  ]
    .filter(Boolean)
    .join(" · ");

  callStatus.textContent = "Fixture loaded";
  callStatus.className = "pill";

  stampEl.hidden = false;
  stampEl.textContent = label;
  stampEl.className = `stamp ${tone}`;

  readinessEl.textContent = `${current.progress ?? 0}% captured`;
  readinessEl.className = `pill ${(current.progress || 0) >= 80 ? "" : (current.progress || 0) >= 40 ? "warning" : "neutral"}`;

  renderTranscript();
  renderNotes();
  renderChecklist();
  renderEvidence();

  packetMarkdownEl.textContent = packet.markdown || "No packet yet.";
  const blob = new Blob([packet.markdown || ""], { type: "text/markdown;charset=utf-8" });
  downloadPacket.href = URL.createObjectURL(blob);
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
    cls: "aside",
    text: packet.next_capture_prompt || "Checklist complete for this fixture sample.",
  });
  notes.push({
    cls: "flag",
    text: "Human settlement required — no auto-pay or coverage confirmation.",
  });
  notesEl.innerHTML = notes
    .filter((note) => note.text)
    .map((note) => `<div class="note ${note.cls || ""}">${escapeHtml(note.text)}</div>`)
    .join("");
}

function renderChecklist() {
  const items = current.checklist?.items || [];
  neededListEl.innerHTML = items.length
    ? items
        .map((item) => {
          const done = item.already_captured;
          return `<li class="${done ? "done" : ""}"><span class="tick-box"></span><span>${escapeHtml(item.label)} — ${escapeHtml(item.status || "pending")}<br><em>${escapeHtml(item.prompt)}</em></span></li>`;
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
        <span class="tag ${item.confirmed ? "" : "unconfirmed"}">${item.confirmed ? "Confirmed fixture capture" : "Unconfirmed"} · ${(item.checklist_item_ids || []).join(", ") || "unmapped"}</span>
      </figure>`
        )
        .join("")
    : "";
}

fixtureSelect.addEventListener("change", () => {
  if (fixtureSelect.value) loadFixture(fixtureSelect.value).catch((error) => {
    fixtureTitle.textContent = error.message;
  });
});

loadDefault.addEventListener("click", () => {
  const preferred = catalog.find((item) => item.id === "basement_water") || catalog[0];
  if (preferred) loadFixture(preferred.id);
});

openPacket.addEventListener("click", () => {
  if (!current) return;
  packetDialog.showModal();
});

closePacket.addEventListener("click", () => packetDialog.close());

init();
