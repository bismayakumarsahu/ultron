import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import {
  createCallEvent,
  createDeviceNotification,
  listCallEvents,
} from "@/lib/devices/repository";
import { writeAuditLog } from "@/lib/memory/repository";

const CallEventSchema = z.object({
  callerNumber: z.string().min(1).max(40),
  callerName: z.string().max(120).optional(),
  callType: z.enum(["missed", "screened", "voicemail", "rejected"]),
  greetingPlayed: z.boolean().optional(),
  voicemailTranscript: z.string().max(10000).optional(),
  voicemailAudioUrl: z.string().url().max(500).optional(),
  source: z
    .enum(["call_screening", "carrier_voicemail", "cloud_webhook", "manual"])
    .optional(),
  consentVerified: z.boolean(),
});

export async function GET() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const events = await listCallEvents(auth.ownerId, 50);
  return NextResponse.json({ ok: true, events });
}

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = CallEventSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }

    if (!parsed.data.consentVerified) {
      return NextResponse.json(
        { ok: false, error: "Call event logging requires explicit owner consent and permission." },
        { status: 403 }
      );
    }

    const event = await createCallEvent(auth.ownerId, {
      device_id: auth.deviceId ?? null,
      caller_number: parsed.data.callerNumber,
      caller_name: parsed.data.callerName ?? null,
      call_type: parsed.data.callType,
      greeting_played: parsed.data.greetingPlayed ?? false,
      voicemail_transcript: parsed.data.voicemailTranscript ?? null,
      voicemail_audio_url: parsed.data.voicemailAudioUrl ?? null,
      source: parsed.data.source ?? "call_screening",
      consent_verified: true,
    });

    await createDeviceNotification(auth.ownerId, {
      source_device_id: auth.deviceId ?? null,
      app_name: "ULTRON Phone Assistant",
      title: `Missed call from ${event.caller_name || event.caller_number}`,
      body: event.voicemail_transcript
        ? `Message: ${event.voicemail_transcript.slice(0, 180)}`
        : `Logged via ${event.source.replace("_", " ")}.`,
      priority: "high",
      metadata: { callEventId: event.id },
    });

    await writeAuditLog(
      auth.ownerId,
      "call_event_logged",
      "executed",
      `Logged ${event.call_type} call from ${event.caller_name || event.caller_number}`
    );

    return NextResponse.json({ ok: true, event });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to log call event." },
      { status: 500 }
    );
  }
}
