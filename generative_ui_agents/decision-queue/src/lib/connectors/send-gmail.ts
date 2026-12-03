/**
 * Send a draft via Gmail API (requires gmail.send scope).
 */

export interface SendMailInput {
  to: string[];
  subject: string;
  body: string;
  /** Optional In-Reply-To / References for threading */
  threadId?: string;
  inReplyTo?: string;
  accessToken: string;
}

export interface SendMailResult {
  id: string;
  threadId: string;
  labelIds?: string[];
}

function encodeRfc2822(input: {
  to: string[];
  subject: string;
  body: string;
  inReplyTo?: string;
}): string {
  const headers = [
    `To: ${input.to.join(", ")}`,
    `Subject: ${input.subject}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
  ];
  if (input.inReplyTo) {
    headers.push(`In-Reply-To: ${input.inReplyTo}`);
    headers.push(`References: ${input.inReplyTo}`);
  }
  const raw = `${headers.join("\r\n")}\r\n\r\n${input.body}`;
  return Buffer.from(raw)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function sendGmailMessage(
  input: SendMailInput,
): Promise<SendMailResult> {
  if (!input.to.length) {
    throw new Error("Draft has no recipients");
  }
  if (!input.subject.trim()) {
    throw new Error("Draft has no subject");
  }

  const raw = encodeRfc2822({
    to: input.to,
    subject: input.subject,
    body: input.body,
    inReplyTo: input.inReplyTo,
  });

  const payload: { raw: string; threadId?: string } = { raw };
  if (input.threadId) payload.threadId = input.threadId;

  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(
      `Gmail send failed (${res.status}): ${detail.slice(0, 240)}`,
    );
  }

  return (await res.json()) as SendMailResult;
}

/** Pure helper for tests — builds the URL-safe base64 RFC2822 payload. */
export function buildRawMessageForTests(input: {
  to: string[];
  subject: string;
  body: string;
}): string {
  return encodeRfc2822(input);
}
