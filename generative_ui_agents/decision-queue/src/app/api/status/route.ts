import { NextResponse } from "next/server";

import {
  getConnectorStatus,
  resolveUserSendCapability,
} from "@/lib/pipeline";
import { getSessionUser } from "@/lib/session-user";
import { getGoogleConnection } from "@/lib/user-store";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  const connection = user ? await getGoogleConnection(user.id) : null;
  const canSend = await resolveUserSendCapability(user?.id);
  const connectors = getConnectorStatus({
    userConnected: Boolean(connection),
    userCanSend: canSend,
  });

  return NextResponse.json({
    openai_drafts: Boolean(process.env.OPENAI_API_KEY),
    connectors,
    authenticated: Boolean(user),
    can_send: canSend,
    auth_setup_path: "/api/auth/google",
    sign_in_path: "/api/auth/signin",
  });
}
