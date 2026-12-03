import { NextResponse } from "next/server";

import { auth } from "@/auth";
import {
  buildGoogleConsentUrl,
  googleClientConfigured,
  googleClientId,
} from "@/lib/google-auth";

export const runtime = "nodejs";

function redirectUri(request: Request): string {
  const url = new URL(request.url);
  const configured = process.env.DECISION_QUEUE_GOOGLE_REDIRECT_URI;
  if (configured) return configured;
  return `${url.origin}/api/auth/google/callback`;
}

/**
 * Start Google OAuth (offline access) for Gmail + Calendar + send.
 * When signed in, the callback stores the refresh token for that user.
 * Anonymous visitors still get a one-shot token page (legacy env paste).
 */
export async function GET(request: Request) {
  const { configured, missing } = googleClientConfigured();
  if (!configured || !googleClientId()) {
    return NextResponse.json(
      {
        error: `Set Google OAuth client env before starting OAuth. Missing: ${missing.join(", ") || "client id"}`,
        docs: "See README → Product setup",
      },
      { status: 400 },
    );
  }

  try {
    const session = await auth();
    const url = new URL(request.url);
    const forceEnv = url.searchParams.get("legacy") === "1";
    const state = session?.user?.id && !forceEnv
      ? `user:${session.user.id}`
      : "legacy-env";

    const consent = buildGoogleConsentUrl(redirectUri(request), state);
    return NextResponse.redirect(consent);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "OAuth start failed" },
      { status: 500 },
    );
  }
}
