import { NextResponse } from "next/server";

export const runtime = "nodejs";

export function GET() {
  const hasKey = Boolean(process.env.GOOGLE_API_KEY?.trim());
  return NextResponse.json({
    ok: true,
    product: "live-virtual-inspection",
    claimType: "basement_water",
    guidance: hasKey ? "gemini" : "local",
    googleApiKeyConfigured: hasKey,
  });
}
