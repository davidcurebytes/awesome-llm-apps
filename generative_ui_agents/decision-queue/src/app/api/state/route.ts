import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/session-user";
import {
  clearQueueState,
  loadQueueState,
  saveQueueState,
} from "@/lib/user-store";
import {
  defaultPersistedState,
  type PersistedQueueState,
} from "@/lib/persistence";

export const runtime = "nodejs";

/** Load durable queue session for the signed-in user. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ authenticated: false, state: null });
  }
  const state = (await loadQueueState(user.id)) ?? defaultPersistedState();
  return NextResponse.json({ authenticated: true, state });
}

/** Upsert durable queue session. */
export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const body = (await request.json()) as Partial<PersistedQueueState>;
  const saved = await saveQueueState(user.id, {
    ...defaultPersistedState(),
    ...body,
    version: 1,
  });
  return NextResponse.json({ ok: true, state: saved });
}

/** Clear durable queue session (keeps Google connection). */
export async function DELETE() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  await clearQueueState(user.id);
  return NextResponse.json({ ok: true });
}
