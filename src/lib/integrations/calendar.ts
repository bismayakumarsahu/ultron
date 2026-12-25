import crypto from "crypto";
import { google } from "googleapis";
import { getAuthorizedGoogleClient } from "@/lib/integrations/google-oauth";

export interface CalendarEventDTO {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  start: string;
  end: string;
  htmlLink: string | null;
  meetLink: string | null;
  attendees: string[];
  status: string | null;
}

export async function listUpcomingCalendarEvents(
  ownerId: string,
  daysAhead = 7,
  maxResults = 25
): Promise<CalendarEventDTO[]> {
  const { client } = await getAuthorizedGoogleClient(ownerId);
  const calendar = google.calendar({ version: "v3", auth: client });

  const now = new Date();
  const timeMax = new Date(now.getTime() + daysAhead * 86_400_000);

  const res = await calendar.events.list({
    calendarId: "primary",
    timeMin: now.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: true,
    orderBy: "startTime",
    maxResults,
  });

  return (res.data.items ?? []).map((ev) => ({
    id: ev.id ?? crypto.randomUUID(),
    title: ev.summary ?? "Untitled Event",
    description: ev.description ?? null,
    location: ev.location ?? null,
    start: ev.start?.dateTime ?? ev.start?.date ?? "",
    end: ev.end?.dateTime ?? ev.end?.date ?? "",
    htmlLink: ev.htmlLink ?? null,
    meetLink:
      ev.hangoutLink ??
      ev.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")?.uri ??
      null,
    attendees: (ev.attendees ?? []).map((a) => a.email).filter(Boolean) as string[],
    status: ev.status ?? null,
  }));
}

export async function createCalendarEvent(
  ownerId: string,
  input: {
    title: string;
    description?: string;
    startIso: string;
    endIso: string;
    timeZone?: string;
    attendees?: string[];
    addMeetLink?: boolean;
  }
): Promise<CalendarEventDTO> {
  const { client } = await getAuthorizedGoogleClient(ownerId);
  const calendar = google.calendar({ version: "v3", auth: client });

  const res = await calendar.events.insert({
    calendarId: "primary",
    conferenceDataVersion: input.addMeetLink ? 1 : 0,
    requestBody: {
      summary: input.title,
      description: input.description,
      start: {
        dateTime: input.startIso,
        timeZone: input.timeZone ?? "Asia/Kolkata",
      },
      end: {
        dateTime: input.endIso,
        timeZone: input.timeZone ?? "Asia/Kolkata",
      },
      attendees: input.attendees?.map((email) => ({ email })),
      conferenceData: input.addMeetLink
        ? {
            createRequest: {
              requestId: crypto.randomUUID(),
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          }
        : undefined,
    },
  });

  const ev = res.data;
  return {
    id: ev.id ?? crypto.randomUUID(),
    title: ev.summary ?? input.title,
    description: ev.description ?? null,
    location: ev.location ?? null,
    start: ev.start?.dateTime ?? input.startIso,
    end: ev.end?.dateTime ?? input.endIso,
    htmlLink: ev.htmlLink ?? null,
    meetLink:
      ev.hangoutLink ??
      ev.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")?.uri ??
      null,
    attendees: (ev.attendees ?? []).map((a) => a.email).filter(Boolean) as string[],
    status: ev.status ?? null,
  };
}

export async function deleteCalendarEvent(
  ownerId: string,
  eventId: string
): Promise<void> {
  const { client } = await getAuthorizedGoogleClient(ownerId);
  const calendar = google.calendar({ version: "v3", auth: client });
  await calendar.events.delete({
    calendarId: "primary",
    eventId,
  });
}
