import { NextResponse } from "next/server";

import { buildQueue } from "@/lib/pipeline";

export const runtime = "nodejs";

export async function GET() {
  const queue = buildQueue({ mode: "demo" });
  return NextResponse.json(queue);
}
