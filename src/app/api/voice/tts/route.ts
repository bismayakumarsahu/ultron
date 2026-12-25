import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { getSettings } from "@/lib/memory/repository";
import { synthesizeWithElevenLabs } from "@/lib/voice/elevenlabs";
import { serverEnv } from "@/lib/utils/env";

const TtsSchema = z.object({
  text: z.string().min(1).max(4000),
  voiceId: z.string().optional(),
});

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  if (!serverEnv.elevenLabsApiKey) {
    return NextResponse.json(
      { ok: false, fallback: "browser", error: "ELEVENLABS_API_KEY not configured." },
      { status: 503 }
    );
  }

  try {
    const parsed = TtsSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Text is required." }, { status: 400 });
    }
    const settings = await getSettings(auth.ownerId);
    const audioBuffer = await synthesizeWithElevenLabs({
      text: parsed.data.text,
      voiceId: parsed.data.voiceId || settings.voice_id,
    });

    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        fallback: "browser",
        error: err instanceof Error ? err.message : "Speech synthesis failed.",
      },
      { status: 502 }
    );
  }
}
