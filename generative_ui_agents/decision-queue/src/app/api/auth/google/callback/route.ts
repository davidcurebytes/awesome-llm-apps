import { NextResponse } from "next/server";

import { exchangeGoogleAuthCode, GOOGLE_ENV } from "@/lib/google-auth";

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
 * OAuth callback — shows the refresh token once so you can paste it into .env.
 * Tokens are never written to disk by this template.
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

    const envBlock = [
      `${GOOGLE_ENV.clientId}=…`,
      `${GOOGLE_ENV.clientSecret}=…`,
      `${GOOGLE_ENV.refreshToken}=${refresh}`,
    ].join("\n");

    return htmlPage(
      "Google connected — copy your refresh token",
      `<p>Paste these into <code>.env.local</code> (or your host’s env), then restart the app. Live mode will pull Gmail + Calendar; demo fixtures remain the fallback.</p>
       <pre>${escapeHtml(envBlock)}</pre>
       <p><strong>Do not commit this token.</strong> Read scopes only — no send.</p>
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
