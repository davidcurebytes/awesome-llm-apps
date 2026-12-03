import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildTemplateDraft } from "./draft";
import { inferDeadline } from "./extract";
import { buildQueue, DEMO_AS_OF } from "./pipeline";
import { scoreDeadline, scoreDecision } from "./ranker";

describe("decision queue pipeline", () => {
  it("extracts and ranks fixture decisions without API keys", () => {
    const queue = buildQueue({ mode: "demo" });
    assert.equal(queue.mode, "demo");
    assert.ok(queue.decisions.length >= 5, "expected several decisions");
    assert.ok(queue.skipped_noise >= 1, "newsletters/personal should be noise");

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
  });

  it("does not treat newsletter noise as a decision", () => {
    const queue = buildQueue();
    assert.ok(
      !queue.decisions.some((d) => /tldr|newsletter/i.test(d.title)),
      "newsletter should be filtered",
    );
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

  it("infers Thursday deadlines from prose", () => {
    const asOf = new Date(DEMO_AS_OF);
    const deadline = inferDeadline("competing offer expires Thursday 5pm PT", asOf);
    assert.ok(deadline);
    assert.equal(new Date(deadline!).getUTCDay(), 4);
  });

  it("builds deterministic template drafts", () => {
    const queue = buildQueue();
    const hire = queue.decisions.find((d) => /sam|staff eng/i.test(d.title));
    assert.ok(hire, "hiring decision should exist");
    const draft = buildTemplateDraft(hire!, "decisive");
    assert.equal(draft.mode, "template");
    assert.match(draft.body, /Approved|Sam|offer/i);
    assert.ok(draft.to.length >= 1);
  });

  it("keeps score components bounded", () => {
    const queue = buildQueue();
    for (const item of queue.decisions) {
      const scored = scoreDecision(item, new Date(DEMO_AS_OF));
      assert.ok(scored.deadline <= 40);
      assert.ok(scored.consequence <= 40);
      assert.ok(scored.stakeholder <= 35);
      assert.ok(scored.total <= 100);
    }
  });
});
