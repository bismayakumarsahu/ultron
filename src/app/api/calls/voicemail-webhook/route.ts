import { NextResponse } from "next/server";
import {
  createCallEvent,
  createDeviceNotification,
} from "@/lib/devices/repository";
import { timingSafeEqualString } from "@/lib/auth/crypto";
import { DEFAULT_OWNER_ID } from "@/lib/auth/session";

const GREETING_TEXT =
  "Hello, Bismaya is currently busy and cannot answer your call right now. " +
  "Please leave your message, and I will make sure he receives it. Thank you.";

/**
 * Optional Cloud Telephony Voicemail Webhook (Twilio / compatible TwiML provider).
 *
 * Android cannot answer ordinary SIM calls or play custom TTS greetings inside
 * the cellular uplink. When you forward unanswered/busy calls (61, 62, or 67 GSM codes)
 * to a Twilio number pointing at this endpoint, callers hear your exact greeting,
 * leave a voicemail, and ULTRON saves the transcript & notifies you.
 *
 * Required security env var: ULTRON_CALL_WEBHOOK_SECRET (fail-closed if unset)
 */
export async function POST(req: Request) {
  const secret = process.env.ULTRON_CALL_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "Voicemail webhook is disabled until ULTRON_CALL_WEBHOOK_SECRET is configured." },
      { status: 503 }
    );
  }
  const url = new URL(req.url);
  const provided = url.searchParams.get("token") || req.headers.get("x-ultron-webhook-token") || "";
  if (!provided || !timingSafeEqualString(provided, secret)) {
    return NextResponse.json({ ok: false, error: "Invalid webhook token." }, { status: 401 });
  }

  const contentType = req.headers.get("content-type") || "";
  let callerNumber = "Unknown";
  let transcript = "";
  let recordingUrl = "";

  if (contentType.includes("application/x-www-form-urlencoded")) {
    const form = await req.formData();
    callerNumber = String(form.get("From") || form.get("caller") || "Unknown");
    transcript = String(form.get("TranscriptionText") || "");
    recordingUrl = String(form.get("RecordingUrl") || "");
  } else {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    callerNumber = String(body.From || body.callerNumber || "Unknown");
    transcript = String(body.TranscriptionText || body.transcript || "");
    recordingUrl = String(body.RecordingUrl || body.recordingUrl || "");
  }

  // If this is the callback with a completed recording or transcript, log it in ULTRON
  if (transcript || recordingUrl) {
    await createCallEvent(DEFAULT_OWNER_ID, {
      device_id: null,
      caller_number: callerNumber,
      caller_name: null,
      call_type: "voicemail",
      greeting_played: true,
      voicemail_transcript: transcript || null,
      voicemail_audio_url: recordingUrl || null,
      source: "cloud_webhook",
      consent_verified: true,
    });

    await createDeviceNotification(DEFAULT_OWNER_ID, {
      source_device_id: null,
      app_name: "ULTRON Voicemail",
      title: `Voicemail from ${callerNumber}`,
      body: transcript
        ? transcript.slice(0, 200)
        : "Caller left a voice message. Open Phone Assistant to listen.",
      priority: "urgent",
      metadata: { callerNumber, recordingUrl },
    });

    return NextResponse.json({ ok: true, saved: true });
  }

  // Initial incoming forwarded call: return TwiML greeting + voicemail recorder
  const callbackUrl = new URL(req.url).toString().replace(/&/g, "&amp;");
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Matthew">${GREETING_TEXT}</Say>
  <Record maxLength="120" playBeep="true" transcribe="true" transcribeCallback="${callbackUrl}" />
  <Say voice="Polly.Matthew">Thank you. Goodbye.</Say>
</Response>`;

  return new NextResponse(twiml, {
    status: 200,
    headers: { "Content-Type": "text/xml; charset=utf-8" },
  });
}
