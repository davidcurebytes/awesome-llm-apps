import type { DecisionItem, DraftReply } from "./types";

export type DraftTone = DraftReply["tone"];

function greeting(item: DecisionItem): string {
  const name = item.stakeholders[0]?.split(/[\s@]/)[0] ?? "there";
  const pretty = name.charAt(0).toUpperCase() + name.slice(1);
  return `Hi ${pretty},`;
}

function decisiveBody(item: DecisionItem): string {
  const lower = `${item.title} ${item.ask}`.toLowerCase();

  if (lower.includes("board deck") || lower.includes("arr slide")) {
    return [
      greeting(item),
      "",
      "Confirming we freeze the Q2 board deck with the current ARR slide and hiring plan numbers.",
      "I'll send the locked PDF before Wednesday's sync. No blockers on my side.",
      "",
      "Best,",
      "Alex",
    ].join("\n");
  }

  if (lower.includes("staff eng") || lower.includes("sam")) {
    return [
      greeting(item),
      "",
      "Approved — please send Sam the Staff Eng offer today so we beat the Thursday competing-offer deadline.",
      "I'm comfortable with the scorecard tradeoff (strong systems / medium product sense) given the ingestion rewrite risk.",
      "",
      "Thanks,",
      "Alex",
    ].join("\n");
  }

  if (lower.includes("databridge") || lower.includes("renewal")) {
    return [
      greeting(item),
      "",
      "Please DOWNGRADE us to the Starter tier for the upcoming renewal. We do not want Pro auto-renewed.",
      "Finance will follow up if you need a PO update.",
      "",
      "Thanks,",
      "Alex",
    ].join("\n");
  }

  if (lower.includes("offline") || lower.includes("sso") || lower.includes("priorit")) {
    return [
      greeting(item),
      "",
      "Decision: SSO is P0 for the June launch; mobile offline is P1 immediately after.",
      "Acme is blocked without SSO, so please re-plan the sprint around that and keep offline on deck for the following cycle.",
      "",
      "— Alex",
    ].join("\n");
  }

  if (lower.includes("indemnity") || lower.includes("msa") || lower.includes("carve-out")) {
    return [
      greeting(item),
      "",
      "Approved — accept the mutual indemnity carve-out for data breaches so we can sign this week and unlock the Acme close.",
      "Please keep the rest of our standard MSA intact.",
      "",
      "Best,",
      "Alex",
    ].join("\n");
  }

  if (lower.includes("rsvp")) {
    return [
      greeting(item),
      "",
      `Accepting the invite for "${item.title.replace(/^RSVP:\s*/i, "")}". I'll come prepared with the open decisions noted on the event.`,
      "",
      "Thanks,",
      "Alex",
    ].join("\n");
  }

  return [
    greeting(item),
    "",
    `Thanks for flagging this. My decision on "${item.title}": proceed as recommended so we don't block the deadline.`,
    item.consequence,
    "",
    "Best,",
    "Alex",
  ].join("\n");
}

function clarifyBody(item: DecisionItem): string {
  return [
    greeting(item),
    "",
    `Before I decide on "${item.title}", can you share the minimum viable option and what slips if we wait 48 hours?`,
    `Open ask I'm reacting to: ${item.ask}`,
    "",
    "Thanks,",
    "Alex",
  ].join("\n");
}

function deferBody(item: DecisionItem): string {
  return [
    greeting(item),
    "",
    `Parking a final call on "${item.title}" until after the next related meeting. I'll follow up with a yes/no within one business day.`,
    "",
    "Thanks for your patience,",
    "Alex",
  ].join("\n");
}

export function buildTemplateDraft(
  item: DecisionItem,
  tone: DraftTone = "decisive",
): DraftReply {
  const body =
    tone === "clarify"
      ? clarifyBody(item)
      : tone === "defer"
        ? deferBody(item)
        : decisiveBody(item);

  return {
    decision_id: item.id,
    to: item.draft_to ?? [],
    subject: item.draft_subject ?? `Re: ${item.title}`,
    body,
    mode: "template",
    tone,
  };
}

export async function buildLlmDraft(
  item: DecisionItem,
  tone: DraftTone,
  apiKey: string,
  model = process.env.OPENAI_MODEL || "gpt-4.1-mini",
): Promise<DraftReply> {
  const system =
    "You draft short, executive email replies that close decisions. No fluff. 4-8 sentences max. Sign as Alex.";
  const user = JSON.stringify(
    {
      tone,
      title: item.title,
      ask: item.ask,
      consequence: item.consequence,
      deadline_at: item.deadline_at,
      stakeholders: item.stakeholders,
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
      temperature: 0.4,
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
  };
}
