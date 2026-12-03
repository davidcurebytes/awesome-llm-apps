import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

import { buildRawMessageForTests } from "./connectors/send-gmail";
import { resetDbForTests } from "./db";
import { defaultPersistedState } from "./persistence";
import {
  clearQueueState,
  getGoogleConnection,
  loadQueueState,
  saveQueueState,
  upsertGoogleConnection,
} from "./user-store";

describe("product persistence + send helpers", () => {
  let dataDir = "";

  before(() => {
    dataDir = mkdtempSync(join(tmpdir(), "dq-product-"));
    process.env.DECISION_QUEUE_DATABASE_URL = `file:${join(dataDir, "test.db")}`;
    resetDbForTests();
  });

  after(() => {
    resetDbForTests();
    delete process.env.DECISION_QUEUE_DATABASE_URL;
    if (dataDir) rmSync(dataDir, { recursive: true, force: true });
  });

  it("persists queue state per user", async () => {
    const base = defaultPersistedState();
    base.filter = "closed";
    base.statuses = { "email:1": "done" };
    const saved = await saveQueueState("user-a", base);
    assert.equal(saved.filter, "closed");
    assert.equal(saved.statuses["email:1"], "done");

    const loaded = await loadQueueState("user-a");
    assert.ok(loaded);
    assert.equal(loaded!.filter, "closed");

    await clearQueueState("user-a");
    assert.equal(await loadQueueState("user-a"), null);
  });

  it("stores google connection scopes including send", async () => {
    await upsertGoogleConnection({
      userId: "user-b",
      email: "founder@example.com",
      refreshToken: "refresh-test-token",
      scopes: [
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/gmail.send",
        "https://www.googleapis.com/auth/calendar.readonly",
      ],
    });
    const conn = await getGoogleConnection("user-b");
    assert.ok(conn);
    assert.equal(conn!.email, "founder@example.com");
    assert.ok(conn!.scopes.some((s) => s.includes("gmail.send")));
  });

  it("encodes RFC2822 raw messages for Gmail send", () => {
    const raw = buildRawMessageForTests({
      to: ["ceo@acme.com"],
      subject: "Decision: approve",
      body: "Decision: APPROVE\n\nNext: ship offer letter.",
    });
    assert.ok(raw.length > 20);
    assert.equal(raw.includes("+"), false);
    assert.equal(raw.includes("/"), false);
    const decoded = Buffer.from(
      raw.replace(/-/g, "+").replace(/_/g, "/"),
      "base64",
    ).toString("utf8");
    assert.match(decoded, /To: ceo@acme.com/);
    assert.match(decoded, /Subject: Decision: approve/);
    assert.match(decoded, /Decision: APPROVE/);
  });
});
