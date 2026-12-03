import { NextResponse } from "next/server";

import { sendGmailMessage } from "@/lib/connectors/send-gmail";
import { GMAIL_SEND, refreshAccessToken } from "@/lib/google-auth";
import { buildQueueAsync, type QueueModeRequest } from "@/lib/pipeline";
import { getSessionUser } from "@/lib/session-user";
import { getGoogleConnection } from "@/lib/user-store";
import type { DraftReply } from "@/lib/types";

export const runtime = "nodejs";

/**
 * Send a draft reply via Gmail.
 * Requires a signed-in user with a stored Google connection that includes gmail.send.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      {
        error: "Sign in required to send",
        action: "signin",
      },
      { status: 401 },
    );
  }

  const connection = await getGoogleConnection(user.id);
  if (!connection) {
    return NextResponse.json(
      {
        error: "Connect Gmail before sending",
        action: "connect_google",
        connect_path: "/api/auth/google",
      },
      { status: 403 },
    );
  }

  const canSend = connection.scopes.some(
    (s) => s === GMAIL_SEND || s.includes("gmail.send"),
  );
  if (!canSend) {
    return NextResponse.json(
      {
        error:
          "Gmail send scope missing — reconnect Google and approve send access",
        action: "reconnect_google",
        connect_path: "/api/auth/google",
      },
      { status: 403 },
    );
  }

  const body = (await request.json()) as {
    decision_id?: string;
    draft?: DraftReply;
    mode?: QueueModeRequest;
  };

  const draft = body.draft;
  if (!draft?.body || !draft.subject || !draft.to?.length) {
    return NextResponse.json(
      { error: "draft with to, subject, and body is required" },
      { status: 400 },
    );
  }

  // Soft check: decision should still exist when we can resolve the queue.
  if (body.decision_id) {
    const { queue } = await buildQueueAsync({
      mode: body.mode ?? "auto",
      userId: user.id,
    });
    const item = queue.decisions.find((d) => d.id === body.decision_id);
    if (!item && queue.mode === "live") {
      // Still allow send — draft may outlive a refresh; warn only.
    }
  }

  try {
    const accessToken = await refreshAccessToken(connection.refreshToken);
    const result = await sendGmailMessage({
      to: draft.to,
      subject: draft.subject,
      body: draft.body,
      accessToken,
    });

    return NextResponse.json({
      ok: true,
      message_id: result.id,
      thread_id: result.threadId,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Send failed",
      },
      { status: 502 },
    );
  }
}
