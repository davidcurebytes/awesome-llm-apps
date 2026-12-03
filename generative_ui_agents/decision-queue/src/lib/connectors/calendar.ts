import { fetchGoogleAccessToken } from "../google-auth";
import type { CalendarEvent, CalendarFixture } from "../types";

interface GoogleCalendarListResponse {
  items?: Array<{
    id: string;
    summary?: string;
    description?: string;
    start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string };
    organizer?: { email?: string; displayName?: string; self?: boolean };
    attendees?: Array<{
      email?: string;
      displayName?: string;
      responseStatus?: string;
      self?: boolean;
    }>;
    status?: string;
  }>;
  timeZone?: string;
}

function mapResponseStatus(
  status?: string,
): CalendarEvent["response_status"] {
  switch (status) {
    case "accepted":
      return "accepted";
    case "declined":
      return "declined";
    case "tentative":
      return "tentative";
    default:
      return "needsAction";
  }
}

export async function fetchGoogleCalendar(options?: {
  daysAhead?: number;
  daysBehind?: number;
  maxResults?: number;
  accessToken?: string;
  asOf?: Date;
}): Promise<CalendarFixture> {
  const accessToken = options?.accessToken ?? (await fetchGoogleAccessToken());
  const asOf = options?.asOf ?? new Date();
  const daysAhead = options?.daysAhead ?? 14;
  const daysBehind = options?.daysBehind ?? 1;
  const maxResults = options?.maxResults ?? 40;

  const timeMin = new Date(asOf.getTime() - daysBehind * 24 * 3600 * 1000).toISOString();
  const timeMax = new Date(asOf.getTime() + daysAhead * 24 * 3600 * 1000).toISOString();

  const url = new URL(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
  );
  url.searchParams.set("timeMin", timeMin);
  url.searchParams.set("timeMax", timeMax);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", String(maxResults));

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Google Calendar list failed (${res.status})`);
  }

  const data = (await res.json()) as GoogleCalendarListResponse;
  const events: CalendarEvent[] = [];

  for (const item of data.items ?? []) {
    if (item.status === "cancelled") continue;
    const starts =
      item.start?.dateTime ||
      (item.start?.date ? `${item.start.date}T09:00:00Z` : null);
    const ends =
      item.end?.dateTime ||
      (item.end?.date ? `${item.end.date}T10:00:00Z` : null);
    if (!starts || !ends) continue;

    const selfAttendee = item.attendees?.find((a) => a.self);
    const response_status = mapResponseStatus(selfAttendee?.responseStatus);

    events.push({
      id: item.id,
      title: item.summary || "(untitled event)",
      starts_at: starts,
      ends_at: ends,
      organizer: item.organizer?.email || "unknown",
      attendees: (item.attendees ?? [])
        .map((a) => a.email)
        .filter((e): e is string => Boolean(e)),
      response_status,
      description: item.description || "",
    });
  }

  return {
    generated_at: new Date().toISOString(),
    timezone: data.timeZone || "UTC",
    events,
  };
}
