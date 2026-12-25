import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { listUpcomingCalendarEvents } from "@/lib/integrations/calendar";
import { createPendingAction } from "@/lib/memory/repository";

export async function GET(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const days = Math.min(30, Math.max(1, Number(searchParams.get("days") ?? 14)));
    const events = await listUpcomingCalendarEvents(auth.ownerId, days, 30);
    return NextResponse.json({ ok: true, connected: true, events });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Calendar fetch failed.";
    const notConnected = msg.toLowerCase().includes("not connected") || msg.toLowerCase().includes("not configured");
    return NextResponse.json(
      { ok: false, connected: !notConnected, error: msg, events: [] },
      { status: notConnected ? 200 : 500 }
    );
  }
}

const CreateEventSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(4000).optional(),
  start_iso: z.string().min(8),
  end_iso: z.string().min(8),
  attendees: z.array(z.string().email()).optional(),
  add_meet_link: z.boolean().optional(),
});

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = CreateEventSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }
    const pending = await createPendingAction(auth.ownerId, {
      action_type: "create_calendar_event",
      summary: `Create Calendar event "${parsed.data.title}" (${new Date(parsed.data.start_iso).toLocaleString()})`,
      payload: parsed.data,
      risk_level: parsed.data.attendees?.length ? "high" : "medium",
    });
    return NextResponse.json({
      ok: true,
      status: "confirmation_required",
      message: "Queued for approval in Confirmations before creating the Google Calendar event.",
      pendingAction: pending,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to queue event." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get("id");
  const title = searchParams.get("title") || eventId;
  if (!eventId) {
    return NextResponse.json({ ok: false, error: "Event ID required." }, { status: 400 });
  }
  const pending = await createPendingAction(auth.ownerId, {
    action_type: "delete_calendar_event",
    summary: `Delete Google Calendar event "${title}"`,
    payload: { eventId },
    risk_level: "high",
  });
  return NextResponse.json({
    ok: true,
    status: "confirmation_required",
    pendingAction: pending,
  });
}
