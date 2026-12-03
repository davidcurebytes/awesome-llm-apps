import { NextResponse } from "next/server";

import { getConnectorStatus } from "@/lib/pipeline";

export const runtime = "nodejs";

export async function GET() {
  const connectors = getConnectorStatus();
  return NextResponse.json({
    openai_drafts: Boolean(process.env.OPENAI_API_KEY),
    connectors,
    auth_setup_path: "/api/auth/google",
  });
}
