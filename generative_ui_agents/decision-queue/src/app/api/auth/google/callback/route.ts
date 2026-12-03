import { NextResponse } from "next/server";

import { auth } from "@/auth";
import {
  exchangeGoogleAuthCode,
  fetchGoogleUserEmail,
  GOOGLE_ENV,
  GOOGLE_SCOPES,
} from "@/lib/google-auth";
import { upsertGoogleConnection } from "@/lib/user-store";

export const runtime = "nodejs";

function redirectUri(request: Request): string {
  const url = new URL(request.url);
  const configured = process.env.DECISION_QUEUE_GOOGLE_REDIRECT_URI;
  if (configured) return configured;
  return `${url.origin}/api/auth/google/callback`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * OAuth callback — stores refresh token for the signed-in user (product path),
 * or shows a one-time env paste page (legacy / unsigned).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) {
    return htmlPage(
      "Google auth cancelled",
      `<p>Provider returned <code>${escapeHtml(error)}</code>.</p><p><a href="/">Back to queue</a></p>`,
      400,
    );
  }

  const code = url.searchParams.get("code");
  if (!code) {
    return htmlPage("Missing code", `<p>No authorization code in callback.</p>`, 400);
  }

  const state = url.searchParams.get("state") ?? "";

  try {
    const tokens = await exchangeGoogleAuthCode(code, redirectUri(request));
    const refresh = tokens.refresh_token;
    if (!refresh) {
      return htmlPage(
        "No refresh token returned",
        `<p>Google did not return a refresh token. Revoke prior grants for this client, then retry with <code>prompt=consent</code> (already set).</p>
         <p><a href="/api/auth/google">Try again</a></p>`,
        400,
      );
    }

    const scopes = (tokens.scope || GOOGLE_SCOPES.join(" "))
      .split(" ")
      .filter(Boolean);
    const email = await fetchGoogleUserEmail(tokens.access_token);

    const session = await auth();
    const stateUserId = state.startsWith("user:") ? state.slice("user:".length) : null;

    if (session?.user?.id && stateUserId && session.user.id === stateUserId) {
      await upsertGoogleConnection({
        userId: session.user.id,
        email: email ?? session.user.email ?? null,
        refreshToken: refresh,
        scopes,
      });
      return NextResponse.redirect(new URL("/?connected=1", url.origin));
    }

    // Legacy: show token for .env paste (unsigned or mismatched session).
    const envBlock = [
      `${GOOGLE_ENV.clientId}=…`,
      `${GOOGLE_ENV.clientSecret}=…`,
      `${GOOGLE_ENV.refreshToken}=${refresh}`,
    ].join("\n");

    const hint =
      stateUserId && !session?.user?.id
        ? `<p>Sign-in session expired before the callback finished. <a href="/api/auth/signin">Sign in</a> and <a href="/api/auth/google">connect again</a> so the token is stored on your account.</p>`
        : `<p>You are not signed in (or used legacy mode), so the token was not stored server-side.
       Paste into <code>.env.local</code> — or <a href="/api/auth/signin">sign in</a> and <a href="/api/auth/google">connect again</a>.</p>`;

    return htmlPage(
      "Google connected — copy your refresh token",
      `${hint}
       <pre>${escapeHtml(envBlock)}</pre>
       <p><strong>Do not commit this token.</strong> Scopes include read + send.</p>
       <p><a href="/">Open Decision Queue</a></p>`,
      200,
    );
  } catch (err) {
    return htmlPage(
      "Token exchange failed",
      `<p>${escapeHtml(err instanceof Error ? err.message : "Unknown error")}</p>
       <p><a href="/api/auth/google">Try again</a></p>`,
      500,
    );
  }
}

function htmlPage(title: string, body: string, status: number) {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} · Decision Queue</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, sans-serif; max-width: 42rem; margin: 3rem auto; padding: 0 1.25rem; color: #1c1917; line-height: 1.5; }
    pre { background: #f5f0e8; padding: 1rem; overflow: auto; border-radius: 8px; font-size: 0.85rem; }
    a { color: #0f766e; }
    code { font-size: 0.9em; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${body}
</body>
</html>`;
  return new NextResponse(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
