import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { listUpcomingCalendarEvents } from "@/lib/integrations/calendar";
import { listMeetingNotes, saveMeetingNote } from "@/lib/memory/repository";
import { summarizeMeetingTranscript } from "@/lib/ai/summarizer";

export async function GET() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const notes = await listMeetingNotes(auth.ownerId);
  let upcomingMeetEvents: Array<{
    id: string;
    title: string;
    start: string;
    meetLink: string | null;
    description: string | null;
  }> = [];
  let googleConnected = false;

  try {
    const events = await listUpcomingCalendarEvents(auth.ownerId, 14, 25);
    googleConnected = true;
    upcomingMeetEvents = events
      .filter((e) => Boolean(e.meetLink))
      .map((e) => ({
        id: e.id,
        title: e.title,
        start: e.start,
        meetLink: e.meetLink,
        description: e.description,
      }));
  } catch {
    googleConnected = false;
  }

  return NextResponse.json({ ok: true, googleConnected, upcomingMeetEvents, notes });
}

const SaveNoteSchema = z.object({
  id: z.string().optional(),
  event_id: z.string().nullable().optional(),
  title: z.string().min(1).max(200),
  meet_link: z.string().nullable().optional(),
  scheduled_at: z.string().nullable().optional(),
  prep_notes: z.string().nullable().optional(),
  transcript: z.string().nullable().optional(),
  consent_confirmed: z.boolean().default(false),
  summarize: z.boolean().optional(),
});

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = SaveNoteSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }

    if (parsed.data.transcript?.trim() && !parsed.data.consent_confirmed) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Please confirm participant consent before storing or summarizing a meeting transcript.",
        },
        { status: 400 }
      );
    }

    let summary: string | null = null;
    let actionItems: string[] = [];

    if (parsed.data.summarize && (parsed.data.transcript?.trim() || parsed.data.prep_notes?.trim())) {
      const res = await summarizeMeetingTranscript({
        title: parsed.data.title,
        transcript: parsed.data.transcript || parsed.data.prep_notes || "",
        prepNotes: parsed.data.prep_notes,
      });
      summary = res.summary;
      actionItems = res.actionItems;
    }

    const note = await saveMeetingNote(auth.ownerId, {
      id: parsed.data.id,
      event_id: parsed.data.event_id ?? null,
      title: parsed.data.title,
      meet_link: parsed.data.meet_link ?? null,
      scheduled_at: parsed.data.scheduled_at ?? null,
      prep_notes: parsed.data.prep_notes ?? null,
      transcript: parsed.data.transcript ?? null,
      summary,
      action_items: actionItems,
      consent_confirmed: parsed.data.consent_confirmed,
    });

    return NextResponse.json({ ok: true, note });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to save meeting note." },
      { status: 500 }
    );
  }
}
