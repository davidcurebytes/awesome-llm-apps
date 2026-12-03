import { NextResponse } from "next/server";

import { buildLlmDraft, buildTemplateDraft, type DraftTone } from "@/lib/draft";
import { buildQueueAsync, type QueueModeRequest } from "@/lib/pipeline";
import { getSessionUser } from "@/lib/session-user";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    decision_id?: string;
    tone?: DraftTone;
    intent?: string;
    mode?: QueueModeRequest;
  };

  if (!body.decision_id) {
    return NextResponse.json({ error: "decision_id is required" }, { status: 400 });
  }

  const tone: DraftTone = body.tone ?? "decisive";
  const mode: QueueModeRequest = body.mode ?? "auto";
  const user = await getSessionUser();
  const { queue } = await buildQueueAsync({ mode, userId: user?.id });
  const item = queue.decisions.find((d) => d.id === body.decision_id);

  if (!item) {
    return NextResponse.json({ error: "decision not found" }, { status: 404 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (apiKey) {
    try {
      const draft = await buildLlmDraft(
        item,
        tone,
        apiKey,
        process.env.OPENAI_MODEL || "gpt-4.1-mini",
        body.intent,
      );
      return NextResponse.json(draft);
    } catch {
      // Fall through to deterministic template draft.
    }
  }

  return NextResponse.json(buildTemplateDraft(item, tone, body.intent));
}
