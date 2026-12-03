/**
 * Google OAuth helpers for Decision Queue.
 *
 * Two live paths:
 * 1) Per-user refresh token stored after /api/auth/google (product path)
 * 2) Env DECISION_QUEUE_GOOGLE_REFRESH_TOKEN (single-tenant / legacy fallback)
 *
 * Product scopes include send so drafts can leave the app.
 */

export const GOOGLE_ENV = {
  clientId: "DECISION_QUEUE_GOOGLE_CLIENT_ID",
  clientSecret: "DECISION_QUEUE_GOOGLE_CLIENT_SECRET",
  refreshToken: "DECISION_QUEUE_GOOGLE_REFRESH_TOKEN",
} as const;

export const GMAIL_READONLY = "https://www.googleapis.com/auth/gmail.readonly";
export const GMAIL_SEND = "https://www.googleapis.com/auth/gmail.send";
export const CALENDAR_READONLY =
  "https://www.googleapis.com/auth/calendar.readonly";

/** Full product scopes — read inbox/calendar + send replies. */
export const GOOGLE_SCOPES = [
  GMAIL_READONLY,
  GMAIL_SEND,
  CALENDAR_READONLY,
  "openid",
  "email",
  "profile",
] as const;

export function googleClientConfigured(): {
  configured: boolean;
  missing: string[];
} {
  const missing = [GOOGLE_ENV.clientId, GOOGLE_ENV.clientSecret].filter(
    (name) => !process.env[name] && !authGoogleFallback(name),
  );
  // Prefer AUTH_GOOGLE_* as aliases for the same OAuth client.
  const stillMissing = missing.filter((name) => {
    if (name === GOOGLE_ENV.clientId) {
      return !(
        process.env.DECISION_QUEUE_GOOGLE_CLIENT_ID ||
        process.env.AUTH_GOOGLE_ID
      );
    }
    if (name === GOOGLE_ENV.clientSecret) {
      return !(
        process.env.DECISION_QUEUE_GOOGLE_CLIENT_SECRET ||
        process.env.AUTH_GOOGLE_SECRET
      );
    }
    return !process.env[name];
  });
  return { configured: stillMissing.length === 0, missing: stillMissing };
}

function authGoogleFallback(name: string): boolean {
  if (name === GOOGLE_ENV.clientId) return Boolean(process.env.AUTH_GOOGLE_ID);
  if (name === GOOGLE_ENV.clientSecret)
    return Boolean(process.env.AUTH_GOOGLE_SECRET);
  return false;
}

export function googleClientId(): string | undefined {
  return (
    process.env.DECISION_QUEUE_GOOGLE_CLIENT_ID || process.env.AUTH_GOOGLE_ID
  );
}

export function googleClientSecret(): string | undefined {
  return (
    process.env.DECISION_QUEUE_GOOGLE_CLIENT_SECRET ||
    process.env.AUTH_GOOGLE_SECRET
  );
}

/** Legacy single-tenant: client + secret + env refresh token. */
export function googleEnvStatus(): {
  configured: boolean;
  missing: string[];
} {
  const client = googleClientConfigured();
  const missing = [...client.missing];
  if (!process.env[GOOGLE_ENV.refreshToken]) {
    missing.push(GOOGLE_ENV.refreshToken);
  }
  return { configured: missing.length === 0, missing };
}

export function isGoogleLiveConfigured(): boolean {
  return googleEnvStatus().configured;
}

export async function refreshAccessToken(
  refreshToken: string,
): Promise<string> {
  const clientId = googleClientId();
  const clientSecret = googleClientSecret();
  if (!clientId || !clientSecret) {
    throw new Error("Google client id/secret required to refresh access token");
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `Google token refresh failed (${response.status}): ${detail.slice(0, 200)}`,
    );
  }

  const payload = (await response.json()) as { access_token?: string };
  if (!payload.access_token) {
    throw new Error("Google token refresh returned no access_token");
  }
  return payload.access_token;
}

export async function fetchGoogleAccessToken(
  refreshToken?: string,
): Promise<string> {
  const token = refreshToken || process.env[GOOGLE_ENV.refreshToken];
  if (!token) {
    const { missing } = googleEnvStatus();
    throw new Error(`Missing Google OAuth env: ${missing.join(", ")}`);
  }
  return refreshAccessToken(token);
}

/** Build the consent URL for a one-time offline refresh-token grant. */
export function buildGoogleConsentUrl(
  redirectUri: string,
  state = "decision-queue",
): string {
  const clientId = googleClientId();
  if (!clientId) {
    throw new Error(
      `${GOOGLE_ENV.clientId} (or AUTH_GOOGLE_ID) is required to start OAuth`,
    );
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleAuthCode(
  code: string,
  redirectUri: string,
): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  id_token?: string;
}> {
  const clientId = googleClientId();
  const clientSecret = googleClientSecret();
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
    throw new Error(
      `Google code exchange failed (${response.status}): ${detail.slice(0, 200)}`,
    );
  }

  return (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    id_token?: string;
  };
}

export async function fetchGoogleUserEmail(
  accessToken: string,
): Promise<string | null> {
  try {
    const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { email?: string };
    return data.email ?? null;
  } catch {
    return null;
  }
}
