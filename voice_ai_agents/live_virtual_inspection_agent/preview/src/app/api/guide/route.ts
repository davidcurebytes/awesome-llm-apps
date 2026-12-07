import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";
import { getItem } from "@/lib/checklist";

export const runtime = "nodejs";

type GuideBody = {
  itemId?: string;
  claimSummary?: string;
  capturedCount?: number;
  pendingCount?: number;
  lastCaption?: string;
};

function localGuide(itemId: string): { mode: "local"; guidance: string; tips: string[] } {
  const item = getItem(itemId);
  if (!item) {
    return {
      mode: "local",
      guidance: "Select a checklist item to continue the inspection.",
      tips: [],
    };
  }
  return {
    mode: "local",
    guidance: item.prompt,
    tips: item.tips,
  };
}

export async function POST(request: Request) {
  let body: GuideBody = {};
  try {
    body = (await request.json()) as GuideBody;
  } catch {
    body = {};
  }

  const itemId = body.itemId?.trim() || "";
  const fallback = localGuide(itemId);
  const apiKey = process.env.GOOGLE_API_KEY?.trim();

  if (!apiKey || !itemId) {
    return NextResponse.json({ ...fallback, googleApiKeyConfigured: Boolean(apiKey) });
  }

  try {
    const item = getItem(itemId);
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
    const prompt = [
      "You are a virtual claims inspection guide for a basement water-damage inspection.",
      "Give 2–4 short spoken-style coaching lines for the insured holding a phone camera.",
      "Be concrete about framing, scale, and safety. Do not invent coverage decisions.",
      "Return plain text only, no markdown headings.",
      "",
      `Checklist item: ${item?.label ?? itemId}`,
      `Standard prompt: ${item?.prompt ?? ""}`,
      `Why it matters: ${item?.reason ?? ""}`,
      `Claim context: ${body.claimSummary ?? "basement water damage"}`,
      `Progress: ${body.capturedCount ?? 0} captured, ${body.pendingCount ?? 0} pending`,
      `Last caption: ${body.lastCaption ?? "none"}`,
    ].join("\n");

    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    if (!text) {
      return NextResponse.json({ ...fallback, googleApiKeyConfigured: true });
    }

    return NextResponse.json({
      mode: "gemini",
      guidance: text,
      tips: item?.tips ?? [],
      googleApiKeyConfigured: true,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "guidance unavailable";
    return NextResponse.json({
      ...fallback,
      googleApiKeyConfigured: true,
      warning: `Live guidance unavailable (${message}). Using checklist prompt.`,
    });
  }
}
