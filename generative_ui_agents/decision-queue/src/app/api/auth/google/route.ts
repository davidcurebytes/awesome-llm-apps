import { NextResponse } from "next/server";

import { buildGoogleConsentUrl, GOOGLE_ENV } from "@/lib/google-auth";

export const runtime = "nodejs";

function redirectUri(request: Request): string {
  const url = new URL(request.url);
  const configured = process.env.DECISION_QUEUE_GOOGLE_REDIRECT_URI;
  if (configured) return configured;
  return `${url.origin}/api/auth/google/callback`;
}

/**
 * Start Google OAuth (offline access) to obtain a refresh token.
 * Requires DECISION_QUEUE_GOOGLE_CLIENT_ID (+ secret for the callback).
 */
export async function GET(request: Request) {
  if (!process.env[GOOGLE_ENV.clientId]) {
    return NextResponse.json(
      {
        error: `Set ${GOOGLE_ENV.clientId} (and ${GOOGLE_ENV.clientSecret}) before starting OAuth.`,
        docs: "See README → Live Gmail + Calendar",
      },
      { status: 400 },
    );
  }

  try {
    const url = buildGoogleConsentUrl(redirectUri(request));
    return NextResponse.redirect(url);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "OAuth start failed" },
      { status: 500 },
    );
  }
}
