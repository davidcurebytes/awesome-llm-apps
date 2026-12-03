import { NextResponse } from "next/server";

import { buildQueueAsync, type QueueModeRequest } from "@/lib/pipeline";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const modeParam = url.searchParams.get("mode");
  const mode: QueueModeRequest =
    modeParam === "live" || modeParam === "demo" || modeParam === "auto"
      ? modeParam
      : "auto";

  const { queue, fallback_reason } = await buildQueueAsync({ mode });
  return NextResponse.json({ ...queue, fallback_reason: fallback_reason ?? null });
}
