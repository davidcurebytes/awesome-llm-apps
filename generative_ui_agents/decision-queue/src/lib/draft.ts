import type { DecisionItem, DraftReply, DraftTone } from "./types";

export type { DraftTone };

function greeting(item: DecisionItem): string {
  const name = item.stakeholders[0]?.split(/[\s@]/)[0] ?? "there";
  const pretty = name.charAt(0).toUpperCase() + name.slice(1);
  return `Hi ${pretty},`;
}

function signOff(): string {
  return ["Thanks,", "Alex"].join("\n");
}

function deadlineLine(item: DecisionItem): string | null {
  if (!item.deadline_at) return null;
  const d = new Date(item.deadline_at);
  return `Locking this before ${d.toUTCString().replace(" GMT", " UTC")}.`;
}

function decisiveBody(item: DecisionItem, intent?: string): string {
  const lower = `${item.title} ${item.ask} ${intent ?? ""}`.toLowerCase();

  if (intent === "freeze_deck" || lower.includes("board deck") || lower.includes("arr slide")) {
    return [
      greeting(item),
      "",
      "Decision: freeze the Q2 board deck with the current ARR slide and hiring plan numbers.",
      "I'll send the locked PDF before Wednesday's sync — no blockers on my side.",
      deadlineLine(item),
      "",
      signOff(),
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (intent === "approve_offer" || ((lower.includes("staff eng") || lower.includes("sam")) && intent !== "pass_offer")) {
    return [
      greeting(item),
      "",
      "Decision: APPROVE — please send Sam the Staff Eng offer today so we beat the competing-offer deadline.",
      "I'm comfortable with the scorecard tradeoff (strong systems / medium product sense) given the ingestion rewrite risk.",
      "Next step for you: send the letter and ping me when it's out.",
      "",
      signOff(),
    ].join("\n");
  }

  if (intent === "pass_offer") {
    return [
      greeting(item),
      "",
      "Decision: PASS on Sam for this Staff Eng seat.",
      "Please close the loop politely and keep the pipeline warm for systems-heavy candidates who can own the ingestion rewrite.",
      "",
      signOff(),
    ].join("\n");
  }

  if (intent === "downgrade" || ((lower.includes("databridge") || lower.includes("renewal")) && !intent?.includes("confirm") && intent !== "cancel_renewal")) {
    return [
      greeting(item),
      "",
      "Decision: DOWNGRADE us to the Starter tier for the upcoming renewal. Do not auto-renew Pro.",
      "Finance will follow up if you need a PO update. Please confirm the new annual amount in writing.",
      "",
      signOff(),
    ].join("\n");
  }

  if (intent === "confirm_renewal") {
    return [
      greeting(item),
      "",
      "Decision: CONFIRM — keep DataBridge Pro for another year.",
      "Please send the renewal invoice to finance@northstar.io.",
      "",
      signOff(),
    ].join("\n");
  }

  if (intent === "cancel_renewal") {
    return [
      greeting(item),
      "",
      "Decision: CANCEL the DataBridge Pro renewal. Please confirm cancellation in writing before the auto-charge date and share any export window.",
      "",
      signOff(),
    ].join("\n");
  }

  if (intent === "sso_p0" || (lower.includes("priorit") && !intent?.includes("offline"))) {
    return [
      greeting(item),
      "",
      "Decision: SSO is P0 for the June launch; mobile offline is P1 immediately after.",
      "Acme is blocked without SSO — please re-plan the sprint today and bring the revised cut list to the war-room.",
      "",
      "— Alex",
    ].join("\n");
  }

  if (intent === "offline_p0") {
    return [
      greeting(item),
      "",
      "Decision: mobile offline is P0; SSO moves to P1 right after the pilots are unblocked.",
      "Please re-plan the sprint and flag any Acme risk in the war-room notes.",
      "",
      "— Alex",
    ].join("\n");
  }

  if (intent === "approve_carveout" || lower.includes("indemnity") || lower.includes("carve-out")) {
    if (intent === "reject_carveout") {
      return [
        greeting(item),
        "",
        "Decision: REJECT the mutual indemnity carve-out. Hold our unilateral standard.",
        "Please tell Acme we need 2–3 more negotiation weeks rather than accepting this language.",
        "",
        signOff(),
      ].join("\n");
    }
    return [
      greeting(item),
      "",
      "Decision: APPROVE the mutual indemnity carve-out for data breaches so we can sign this week and unlock the Acme close.",
      "Keep the rest of our standard MSA intact. Next step: send the execution copy.",
      "",
      signOff(),
    ].join("\n");
  }

  if (intent === "reject_carveout") {
    return [
      greeting(item),
      "",
      "Decision: REJECT the mutual indemnity carve-out. Hold our unilateral standard.",
      "Please tell Acme we need more negotiation time rather than accepting this language.",
      "",
      signOff(),
    ].join("\n");
  }

  if (intent === "approve_exception" || lower.includes("pricing exception")) {
    return [
      greeting(item),
      "",
      "Decision: APPROVE the pricing exception as proposed so the deal can move.",
      "Please document the exception in the CRM and send me the revised quote before it goes to the customer.",
      "",
      signOff(),
    ].join("\n");
  }

  if (intent === "counter_exception") {
    return [
      greeting(item),
      "",
      "Decision: COUNTER — we can meet halfway on discount but keep the annual prepay term.",
      "Please propose revised numbers and I'll sign off the same day.",
      "",
      signOff(),
    ].join("\n");
  }

  if (intent === "rsvp_tentative") {
    return [
      greeting(item),
      "",
      `Marking myself tentative for "${item.title.replace(/^RSVP:\s*/i, "")}".`,
      "I'll confirm a hard yes/no before the start time — please send materials asynchronously in case I can't make it.",
      "",
      signOff(),
    ].join("\n");
  }

  if (intent === "rsvp_accept" || lower.includes("rsvp")) {
    if (intent === "rsvp_decline") {
      return [
        greeting(item),
        "",
        `I need to decline "${item.title.replace(/^RSVP:\s*/i, "")}". Please proceed without me; happy to pre-read materials asynchronously.`,
        "",
        signOff(),
      ].join("\n");
    }
    return [
      greeting(item),
      "",
      `Accepting the invite for "${item.title.replace(/^RSVP:\s*/i, "")}". I'll come prepared with the open decisions noted on the event.`,
      "",
      signOff(),
    ].join("\n");
  }

  if (intent === "rsvp_decline") {
    return [
      greeting(item),
      "",
      `Declining "${item.title.replace(/^RSVP:\s*/i, "")}". Please proceed without me.`,
      "",
      signOff(),
    ].join("\n");
  }

  return [
    greeting(item),
    "",
    `Decision on "${item.title}": proceed as recommended so we don't block the deadline.`,
    item.cost_of_delay ? `If we wait: ${item.cost_of_delay}` : item.consequence,
    deadlineLine(item),
    "Next step: treat this email as the commit and move forward.",
    "",
    signOff(),
  ]
    .filter(Boolean)
    .join("\n");
}

function clarifyBody(item: DecisionItem, intent?: string): string {
  return [
    greeting(item),
    "",
    `Before I decide on "${item.title}", I need one clarifying input:`,
    `1) What is the minimum viable option?`,
    `2) What specifically slips if we wait 48 hours?`,
    intent?.includes("legal")
      ? "Also: is there a narrower carve-out that legal would accept without mutualizing the whole indemnity?"
      : null,
    "",
    `Open ask I'm reacting to: ${item.ask}`,
    "",
    signOff(),
  ]
    .filter(Boolean)
    .join("\n");
}

function deferBody(item: DecisionItem): string {
  return [
    greeting(item),
    "",
    `Parking a final call on "${item.title}" until after the next related meeting.`,
    `I'll follow up with an explicit yes/no within one business day. Cost of waiting I'm accepting: ${item.cost_of_delay}`,
    "",
    "Thanks for your patience,",
    "Alex",
  ].join("\n");
}

export function buildTemplateDraft(
  item: DecisionItem,
  tone: DraftTone = "decisive",
  intent?: string,
): DraftReply {
  // Intent-specific RSVP / decide templates win over generic defer/clarify shells.
  let body: string;
  if (intent === "rsvp_tentative" || intent === "rsvp_accept" || intent === "rsvp_decline") {
    body = decisiveBody(item, intent);
  } else if (tone === "clarify") {
    body = clarifyBody(item, intent);
  } else if (tone === "defer") {
    body = deferBody(item);
  } else {
    body = decisiveBody(item, intent);
  }

  return {
    decision_id: item.id,
    to: item.draft_to ?? [],
    subject: item.draft_subject ?? `Re: ${item.title}`,
    body,
    mode: "template",
    tone,
    intent,
  };
}

export async function buildLlmDraft(
  item: DecisionItem,
  tone: DraftTone,
  apiKey: string,
  model = process.env.OPENAI_MODEL || "gpt-4.1-mini",
  intent?: string,
): Promise<DraftReply> {
  const system = [
    "You draft short, executive email replies that CLOSE decisions.",
    "Lead with an explicit Decision: line. Include a concrete next step for the recipient.",
    "Acknowledge the deadline or cost of delay in one line when present.",
    "No fluff, no hedging. 4-8 sentences max. Sign as Alex.",
  ].join(" ");

  const user = JSON.stringify(
    {
      tone,
      intent: intent ?? null,
      title: item.title,
      ask: item.ask,
      consequence: item.consequence,
      cost_of_delay: item.cost_of_delay,
      why_now: item.why_now,
      deadline_at: item.deadline_at,
      stakeholders: item.stakeholders,
      dollars_at_risk: item.dollars_at_risk ?? null,
    },
    null,
    2,
  );

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.35,
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: `Draft a ${tone} reply for this decision:\n${user}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI draft failed: ${response.status}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const body = data.choices?.[0]?.message?.content?.trim();
  if (!body) {
    throw new Error("OpenAI draft returned empty content");
  }

  return {
    decision_id: item.id,
    to: item.draft_to ?? [],
    subject: item.draft_subject ?? `Re: ${item.title}`,
    body,
    mode: "llm",
    tone,
    intent,
  };
}
