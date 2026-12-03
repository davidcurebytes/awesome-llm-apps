import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildTemplateDraft } from "./draft";
import { inferDeadline } from "./extract";
import { googleEnvStatus } from "./google-auth";
import { buildQueue, DEMO_AS_OF, getConnectorStatus } from "./pipeline";
import { scoreDeadline, scoreDecision } from "./ranker";

describe("decision queue pipeline", () => {
  it("extracts and ranks fixture decisions without API keys", () => {
    const queue = buildQueue({ mode: "demo" });
    assert.equal(queue.mode, "demo");
    assert.ok(queue.decisions.length >= 6, "expected several decisions including debt");
    assert.ok(queue.skipped_noise >= 1, "newsletters/personal should be noise");
    assert.ok(queue.workspace_label.length > 0);
    assert.ok(queue.debt.open >= 5);
    assert.ok(typeof queue.debt.dollars_at_risk === "number");

    const ids = queue.decisions.map((d) => d.id);
    assert.ok(ids.some((id) => id.includes("email")));
    assert.ok(ids.some((id) => id.includes("cal")));

    const scores = queue.decisions.map((d) => d.score.total);
    for (let i = 1; i < scores.length; i += 1) {
      assert.ok(scores[i - 1]! >= scores[i]!, "decisions should be sorted by score");
    }

    const top = queue.decisions[0]!;
    assert.ok(top.score.total >= 70, "top item should be high urgency");
    assert.ok(top.ask.length > 0);
    assert.ok(top.consequence.length > 0);
    assert.ok(top.cost_of_delay.length > 0);
    assert.ok(top.why_now.length > 0);
    assert.ok(top.next_actions.length >= 2);
    assert.ok(top.next_actions.some((a) => a.primary));
  });

  it("does not treat newsletter noise as a decision", () => {
    const queue = buildQueue();
    assert.ok(
      !queue.decisions.some((d) => /tldr|newsletter/i.test(d.title)),
      "newsletter should be filtered",
    );
  });

  it("surfaces overdue pricing exception as decision debt", () => {
    const queue = buildQueue();
    const pricing = queue.decisions.find((d) => /brightline|pricing exception/i.test(d.title));
    assert.ok(pricing, "stale pricing exception should be in the queue");
    assert.ok(pricing!.score.aging > 0, "aging should bump stale asks");
    assert.ok((pricing!.dollars_at_risk ?? 0) >= 36000);
  });

  it("scores nearer deadlines higher", () => {
    const asOf = new Date(DEMO_AS_OF);
    const soon = scoreDeadline(
      new Date(asOf.getTime() + 12 * 3600 * 1000).toISOString(),
      asOf,
    );
    const later = scoreDeadline(
      new Date(asOf.getTime() + 6 * 24 * 3600 * 1000).toISOString(),
      asOf,
    );
    assert.ok(soon > later);
  });

  it("infers Thursday and month-day deadlines from prose", () => {
    const asOf = new Date(DEMO_AS_OF);
    const thursday = inferDeadline("competing offer expires Thursday 5pm PT", asOf);
    assert.ok(thursday);
    assert.equal(new Date(thursday!).getUTCDay(), 4);

    const may17 = inferDeadline("renews automatically on May 17 unless you cancel", asOf);
    assert.ok(may17);
    assert.equal(new Date(may17!).getUTCMonth(), 4);
    assert.equal(new Date(may17!).getUTCDate(), 17);
  });

  it("builds intent-aware template drafts", () => {
    const queue = buildQueue();
    const hire = queue.decisions.find((d) => /sam|staff eng/i.test(d.title));
    assert.ok(hire, "hiring decision should exist");
    const draft = buildTemplateDraft(hire!, "decisive", "approve_offer");
    assert.equal(draft.mode, "template");
    assert.match(draft.body, /Decision:|APPROVE|Sam|offer/i);
    assert.ok(draft.to.length >= 1);
    assert.equal(draft.intent, "approve_offer");
  });

  it("keeps score components bounded", () => {
    const queue = buildQueue();
    for (const item of queue.decisions) {
      const scored = scoreDecision(item, new Date(DEMO_AS_OF));
      assert.ok(scored.deadline <= 40);
      assert.ok(scored.consequence <= 40);
      assert.ok(scored.stakeholder <= 35);
      assert.ok(scored.aging <= 15);
      assert.ok(scored.total <= 100);
    }
  });

  it("reports live connectors as unavailable without Google env", () => {
    const status = getConnectorStatus();
    const env = googleEnvStatus();
    assert.equal(status.live_available, env.configured);
    if (!env.configured) {
      assert.ok(status.missing_env.length >= 1);
      assert.equal(status.gmail, "missing_auth");
    }
  });
});
