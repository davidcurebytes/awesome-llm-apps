/**
 * Google OAuth helpers — same refresh-token pattern as always_on agents
 * (Release Radar / AgentScout Gmail delivery).
 *
 * Required for live mode:
 *   DECISION_QUEUE_GOOGLE_CLIENT_ID
 *   DECISION_QUEUE_GOOGLE_CLIENT_SECRET
 *   DECISION_QUEUE_GOOGLE_REFRESH_TOKEN
 *
 * Scopes used (read-only):
 *   https://www.googleapis.com/auth/gmail.readonly
 *   https://www.googleapis.com/auth/calendar.readonly
 */

export const GOOGLE_ENV = {
  clientId: "DECISION_QUEUE_GOOGLE_CLIENT_ID",
  clientSecret: "DECISION_QUEUE_GOOGLE_CLIENT_SECRET",
  refreshToken: "DECISION_QUEUE_GOOGLE_REFRESH_TOKEN",
} as const;

export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
] as const;

export function googleEnvStatus(): {
  configured: boolean;
  missing: string[];
} {
  const missing = Object.values(GOOGLE_ENV).filter((name) => !process.env[name]);
  return { configured: missing.length === 0, missing };
}

export function isGoogleLiveConfigured(): boolean {
  return googleEnvStatus().configured;
}

export async function fetchGoogleAccessToken(): Promise<string> {
  const { configured, missing } = googleEnvStatus();
  if (!configured) {
    throw new Error(`Missing Google OAuth env: ${missing.join(", ")}`);
  }

  const body = new URLSearchParams({
    client_id: process.env[GOOGLE_ENV.clientId]!,
    client_secret: process.env[GOOGLE_ENV.clientSecret]!,
    refresh_token: process.env[GOOGLE_ENV.refreshToken]!,
    grant_type: "refresh_token",
  });

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Google token refresh failed (${response.status}): ${detail.slice(0, 200)}`);
  }

  const payload = (await response.json()) as { access_token?: string };
  if (!payload.access_token) {
    throw new Error("Google token refresh returned no access_token");
  }
  return payload.access_token;
}

/** Build the consent URL for a one-time offline refresh-token grant. */
export function buildGoogleConsentUrl(redirectUri: string, state = "decision-queue"): string {
  const clientId = process.env[GOOGLE_ENV.clientId];
  if (!clientId) {
    throw new Error(`${GOOGLE_ENV.clientId} is required to start OAuth`);
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleAuthCode(
  code: string,
  redirectUri: string,
): Promise<{ access_token: string; refresh_token?: string; expires_in?: number }> {
  const clientId = process.env[GOOGLE_ENV.clientId];
  const clientSecret = process.env[GOOGLE_ENV.clientSecret];
  if (!clientId || !clientSecret) {
    throw new Error("Google client id/secret required to exchange auth code");
  }

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Google code exchange failed (${response.status}): ${detail.slice(0, 200)}`);
  }

  return (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };
}
