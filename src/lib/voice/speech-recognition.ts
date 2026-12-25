"use client";

export interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence: number };
  }>;
  resultIndex: number;
}

export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function createSpeechRecognition(lang = "en-IN"): SpeechRecognitionLike | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, new () => SpeechRecognitionLike>;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = lang === "auto" ? "en-IN" : lang;
  return rec;
}

export function parseWakePhrase(
  transcript: string,
  wakePhrase = "hey ultron"
): { detected: boolean; command: string } {
  const normalized = transcript.toLowerCase().trim();
  const wake = wakePhrase.toLowerCase().trim() || "hey ultron";
  const aliases = [wake, "ultron", "हे अल्ट्रॉन", "अल्ट्रॉन"];

  for (const alias of aliases) {
    const idx = normalized.indexOf(alias);
    if (idx !== -1) {
      const command = transcript
        .slice(idx + alias.length)
        .replace(/^[,.:!?\s-]+/, "")
        .trim();
      return { detected: true, command };
    }
  }
  return { detected: false, command: "" };
}
