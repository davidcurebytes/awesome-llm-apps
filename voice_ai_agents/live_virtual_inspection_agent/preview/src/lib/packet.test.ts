import assert from "node:assert/strict";
import { test } from "node:test";
import { createSession, attachEvidence, skipItem } from "./session";
import { buildPacketSummary } from "./packet";
import type { SealedEvidence } from "./types";

function fakeEvidence(itemId: string): SealedEvidence {
  return {
    evidenceId: `ev-${itemId}`,
    checklistItemId: itemId,
    label: itemId,
    caption: "test",
    notes: "",
    capturedAt: "2026-12-07T12:00:00.000Z",
    sha256: "abc",
    mimeType: "image/jpeg",
    byteLength: 12,
    dataUrl: "data:image/jpeg;base64,AAAA",
    width: 10,
    height: 10,
    source: "browser_camera",
  };
}

test("new session starts incomplete with all pending", () => {
  const session = createSession();
  const packet = buildPacketSummary(session);
  assert.equal(packet.routing, "incomplete_capture");
  assert.equal(packet.coverage.pending, 5);
  assert.equal(packet.coverage.requiredPending, 4);
  assert.equal(packet.humanSettlementRequired, true);
});

test("capturing all required items marks ready_for_adjuster", () => {
  let session = createSession();
  for (const id of ["water_source", "water_line", "damaged_flooring", "affected_rooms"]) {
    session = attachEvidence(session, fakeEvidence(id));
  }
  session = skipItem(session, "mitigation", "No equipment on site");
  const packet = buildPacketSummary(session);
  assert.equal(packet.routing, "ready_for_adjuster");
  assert.equal(packet.coverage.requiredPending, 0);
  assert.equal(packet.coverage.captured, 4);
  assert.equal(packet.coverage.skipped, 1);
  assert.match(packet.markdown, /Human settlement required/);
});

test("skipping a required item keeps incomplete_capture", () => {
  let session = createSession();
  session = attachEvidence(session, fakeEvidence("water_source"));
  session = skipItem(session, "water_line", "Inaccessible");
  for (const id of ["damaged_flooring", "affected_rooms"]) {
    session = attachEvidence(session, fakeEvidence(id));
  }
  const packet = buildPacketSummary(session);
  assert.equal(packet.routing, "incomplete_capture");
  assert.ok(packet.gaps.some((g) => g.itemId === "water_line" && g.status === "skipped"));
});
