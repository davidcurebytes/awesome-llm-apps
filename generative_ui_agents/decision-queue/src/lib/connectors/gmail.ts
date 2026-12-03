import { fetchGoogleAccessToken } from "../google-auth";
import type { InboxFixture, InboxMessage, Person } from "../types";

interface GmailListResponse {
  messages?: Array<{ id: string; threadId: string }>;
}

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: GmailPayloadPart[];
  headers?: GmailHeader[];
}

interface GmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  internalDate?: string;
  payload?: GmailPayloadPart;
  snippet?: string;
}

function headerValue(headers: GmailHeader[] | undefined, name: string): string {
  const hit = headers?.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return hit?.value ?? "";
}

function decodeBodyData(data?: string): string {
  if (!data) return "";
  const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
  try {
    return Buffer.from(normalized, "base64").toString("utf8");
  } catch {
    return "";
  }
}

function extractPlainText(payload?: GmailPayloadPart): string {
  if (!payload) return "";
  if (payload.mimeType === "text/plain" && payload.body?.data) {
    return decodeBodyData(payload.body.data);
  }
  if (payload.parts?.length) {
    for (const part of payload.parts) {
      const text = extractPlainText(part);
      if (text) return text;
    }
  }
  if (payload.body?.data) {
    return decodeBodyData(payload.body.data);
  }
  return "";
}

function parseAddressList(raw: string): string[] {
  if (!raw.trim()) return [];
  return raw
    .split(",")
    .map((part) => {
      const match = part.match(/<([^>]+)>/);
      return (match?.[1] ?? part).trim();
    })
    .filter(Boolean);
}

function parseFrom(raw: string): Person {
  const match = raw.match(/^(.*)<([^>]+)>$/);
  if (match) {
    return {
      name: match[1]!.replace(/"/g, "").trim() || match[2]!,
      email: match[2]!.trim(),
    };
  }
  return { name: raw.trim() || "Unknown", email: raw.trim() };
}

function stripHtml(text: string): string {
  return text
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function fetchGmailInbox(options?: {
  maxResults?: number;
  query?: string;
  accessToken?: string;
}): Promise<InboxFixture> {
  const accessToken = options?.accessToken ?? (await fetchGoogleAccessToken());
  const maxResults = options?.maxResults ?? 30;
  const query = options?.query ?? "in:inbox newer_than:21d -category:promotions -category:social";

  const listUrl = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
  listUrl.searchParams.set("maxResults", String(maxResults));
  listUrl.searchParams.set("q", query);

  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!listRes.ok) {
    throw new Error(`Gmail list failed (${listRes.status})`);
  }

  const list = (await listRes.json()) as GmailListResponse;
  const refs = list.messages ?? [];

  const profileRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const profile = profileRes.ok
    ? ((await profileRes.json()) as { emailAddress?: string })
    : {};
  const ownerEmail = profile.emailAddress ?? "me@gmail.com";

  const messages: InboxMessage[] = [];

  // Sequential to stay gentle on quota; volume is small for a decision queue.
  for (const ref of refs) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${ref.id}?format=full`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!msgRes.ok) continue;
    const raw = (await msgRes.json()) as GmailMessage;
    const headers = raw.payload?.headers ?? [];
    const subject = headerValue(headers, "Subject") || "(no subject)";
    const from = parseFrom(headerValue(headers, "From"));
    const to = parseAddressList(headerValue(headers, "To"));
    const cc = parseAddressList(headerValue(headers, "Cc"));
    const bodyText =
      stripHtml(extractPlainText(raw.payload)) || stripHtml(raw.snippet ?? "");

    messages.push({
      id: raw.id,
      thread_id: raw.threadId,
      from,
      to,
      cc,
      subject,
      received_at: raw.internalDate
        ? new Date(Number(raw.internalDate)).toISOString()
        : new Date().toISOString(),
      labels: raw.labelIds ?? ["INBOX"],
      body: bodyText.slice(0, 4000),
    });
  }

  return {
    generated_at: new Date().toISOString(),
    owner: { name: ownerEmail.split("@")[0] ?? "me", email: ownerEmail },
    messages,
  };
}
