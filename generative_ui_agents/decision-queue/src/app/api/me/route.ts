import { NextResponse } from "next/server";

import { GMAIL_SEND, googleClientConfigured } from "@/lib/google-auth";
import { getSessionUser } from "@/lib/session-user";
import { getGoogleConnection } from "@/lib/user-store";
import { googleEnvStatus } from "@/lib/google-auth";

export const runtime = "nodejs";

/** Account + connector readiness for the current browser session. */
export async function GET() {
  const user = await getSessionUser();
  const client = googleClientConfigured();
  const envLive = googleEnvStatus();

  if (!user) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      google: {
        client_configured: client.configured,
        connected: false,
        can_send: false,
        email: null,
        env_live_fallback: envLive.configured,
      },
      auth: {
        sign_in_path: "/api/auth/signin",
        sign_out_path: "/api/auth/signout",
        connect_path: "/api/auth/google",
      },
    });
  }

  const connection = await getGoogleConnection(user.id);
  const canSend = Boolean(
    connection?.scopes.some((s) => s === GMAIL_SEND || s.includes("gmail.send")),
  );

  return NextResponse.json({
    authenticated: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
    },
    google: {
      client_configured: client.configured,
      connected: Boolean(connection) || envLive.configured,
      connection_stored: Boolean(connection),
      can_send: canSend,
      email: connection?.email ?? user.email ?? null,
      scopes: connection?.scopes ?? [],
      env_live_fallback: envLive.configured,
    },
    auth: {
      sign_in_path: "/api/auth/signin",
      sign_out_path: "/api/auth/signout",
      connect_path: "/api/auth/google",
    },
  });
}
