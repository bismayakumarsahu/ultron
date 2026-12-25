import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/guard";
import { getGeminiClient } from "@/lib/ai/gemini";
import { serverEnv } from "@/lib/utils/env";

const MAX_AUDIO_BYTES = 8 * 1024 * 1024; // 8 MB

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const gemini = getGeminiClient();
  if (!gemini) {
    return NextResponse.json(
      { ok: false, error: "GEMINI_API_KEY is not configured for voice transcription." },
      { status: 503 }
    );
  }

  try {
    const form = await req.formData();
    const audio = form.get("audio");
    const language = String(form.get("language") || "auto");

    if (!(audio instanceof File)) {
      return NextResponse.json({ ok: false, error: "Missing audio recording." }, { status: 400 });
    }
    if (audio.size === 0 || audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Audio recording is empty or exceeds 8 MB limit." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await audio.arrayBuffer());
    const base64Audio = buffer.toString("base64");
    const mimeType = audio.type?.split(";")[0] || "audio/webm";

    const langHint =
      language === "hi-IN"
        ? "The speaker may speak Hindi (Devanagari or Hinglish)."
        : language === "auto"
          ? "The speaker may speak English, Hindi, or Hinglish."
          : `The speaker is likely speaking ${language}.`;

    const response = await gemini.models.generateContent({
      model: serverEnv.geminiModel,
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Audio,
              },
            },
            {
              text: `Transcribe the spoken words accurately and return ONLY the plain transcript text with no quotes, labels, or extra commentary. ${langHint} If there is only silence or background noise, return an empty string.`,
            },
          ],
        },
      ],
    });

    const transcript = (response.text ?? "").trim();
    return NextResponse.json({ ok: true, transcript });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Voice transcription failed.",
      },
      { status: 502 }
    );
  }
}
