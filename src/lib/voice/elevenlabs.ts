import { serverEnv } from "@/lib/utils/env";

export interface VoiceOption {
  id: string;
  name: string;
  category: string;
  accent?: string;
  previewUrl?: string;
}

export const CURATED_DEFAULT_VOICES: VoiceOption[] = [
  { id: "gPPH6SLdL8XSX6GNJ40G", name: "ULTRON Custom Voice", category: "custom", accent: "Default" },
  { id: "pNInz6obpgDQGcFmaJgB", name: "Adam (Deep Analytical)", category: "premade", accent: "American" },
  { id: "ErXwobaYiN019PkySvjV", name: "Antoni (Calm Executive)", category: "premade", accent: "American" },
  { id: "nPczCjzI2devNBz1zQrb", name: "Brian (Authoritative Baritone)", category: "premade", accent: "American" },
  { id: "JBFqnCBsd6RMkjVDRZzb", name: "George (British Sophisticated)", category: "premade", accent: "British" },
  { id: "onwK4e9ZLuTAKqWW03F9", name: "Daniel (Crisp Strategic)", category: "premade", accent: "British" },
];

export async function listElevenLabsVoices(): Promise<{
  provider: "elevenlabs" | "browser";
  voices: VoiceOption[];
}> {
  if (!serverEnv.elevenLabsApiKey) {
    return { provider: "browser", voices: CURATED_DEFAULT_VOICES };
  }

  try {
    const res = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers: { "xi-api-key": serverEnv.elevenLabsApiKey },
      cache: "no-store",
    });
    if (!res.ok) {
      return { provider: "elevenlabs", voices: CURATED_DEFAULT_VOICES };
    }
    const data = (await res.json()) as {
      voices?: Array<{
        voice_id: string;
        name: string;
        category?: string;
        labels?: { accent?: string };
        preview_url?: string;
      }>;
    };
    const voices = (data.voices ?? []).map((v) => ({
      id: v.voice_id,
      name: v.name,
      category: v.category ?? "voice",
      accent: v.labels?.accent,
      previewUrl: v.preview_url,
    }));
    return {
      provider: "elevenlabs",
      voices: voices.length > 0 ? voices : CURATED_DEFAULT_VOICES,
    };
  } catch {
    return { provider: "elevenlabs", voices: CURATED_DEFAULT_VOICES };
  }
}

export async function synthesizeWithElevenLabs(params: {
  text: string;
  voiceId?: string;
}): Promise<ArrayBuffer> {
  if (!serverEnv.elevenLabsApiKey) {
    throw new Error("ELEVENLABS_API_KEY is not configured.");
  }

  const voiceId = params.voiceId?.trim() || serverEnv.elevenLabsDefaultVoiceId;
  // Clean markdown syntax for natural conversational speech
  const cleanText = params.text
    .replace(/```[\s\S]*?```/g, " (code block omitted for audio) ")
    .replace(/[#*_`~>]+/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 2200);

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": serverEnv.elevenLabsApiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text: cleanText,
        model_id: serverEnv.elevenLabsModelId,
        voice_settings: {
          stability: 0.48,
          similarity_boost: 0.78,
          style: 0.25,
          use_speaker_boost: true,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`ElevenLabs TTS failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  return await res.arrayBuffer();
}
