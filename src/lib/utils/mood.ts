export type UltronMood =
  | "default"
  | "calm"
  | "focused"
  | "happy"
  | "sarcastic"
  | "listening"
  | "thinking"
  | "speaking"
  | "alert";

export interface MoodPalette {
  mood: UltronMood;
  label: string;
  primary: string;
  bright: string;
  glow: string;
  ring: string;
  bgTint: string;
}

export const MOOD_PALETTES: Record<UltronMood, MoodPalette> = {
  default: {
    mood: "default",
    label: "ULTRON RED",
    primary: "#ef4444",
    bright: "#fca5a5",
    glow: "rgba(239, 68, 68, 0.55)",
    ring: "rgba(248, 113, 113, 0.85)",
    bgTint: "#22070a",
  },
  listening: {
    mood: "listening",
    label: "LISTENING",
    primary: "#38bdf8",
    bright: "#bae6fd",
    glow: "rgba(56, 189, 248, 0.62)",
    ring: "rgba(56, 189, 248, 0.95)",
    bgTint: "#071b2d",
  },
  thinking: {
    mood: "thinking",
    label: "THINKING",
    primary: "#f97316",
    bright: "#fdba74",
    glow: "rgba(249, 115, 22, 0.68)",
    ring: "rgba(251, 146, 60, 0.95)",
    bgTint: "#241106",
  },
  speaking: {
    mood: "speaking",
    label: "SPEAKING",
    primary: "#dc2626",
    bright: "#fecaca",
    glow: "rgba(220, 38, 38, 0.78)",
    ring: "rgba(248, 113, 113, 0.95)",
    bgTint: "#280608",
  },
  happy: {
    mood: "happy",
    label: "POSITIVE",
    primary: "#10b981",
    bright: "#a7f3d0",
    glow: "rgba(16, 185, 129, 0.58)",
    ring: "rgba(52, 211, 153, 0.9)",
    bgTint: "#052019",
  },
  calm: {
    mood: "calm",
    label: "CALM",
    primary: "#06b6d4",
    bright: "#a5f3fc",
    glow: "rgba(6, 182, 212, 0.55)",
    ring: "rgba(34, 211, 238, 0.85)",
    bgTint: "#061d24",
  },
  focused: {
    mood: "focused",
    label: "FOCUSED",
    primary: "#3b82f6",
    bright: "#bfdbfe",
    glow: "rgba(59, 130, 246, 0.58)",
    ring: "rgba(96, 165, 250, 0.9)",
    bgTint: "#081730",
  },
  sarcastic: {
    mood: "sarcastic",
    label: "WITTY",
    primary: "#a855f7",
    bright: "#e9d5ff",
    glow: "rgba(168, 85, 247, 0.6)",
    ring: "rgba(192, 132, 252, 0.9)",
    bgTint: "#1a0b29",
  },
  alert: {
    mood: "alert",
    label: "ALERT",
    primary: "#ff2d2d",
    bright: "#fecaca",
    glow: "rgba(255, 45, 45, 0.78)",
    ring: "rgba(255, 92, 92, 0.95)",
    bgTint: "#2f0505",
  },
};

const MOOD_PATTERNS: Array<{ mood: UltronMood; regex: RegExp }> = [
  {
    mood: "alert",
    regex: /\b(error|failed|blocked|urgent|warning|danger|critical|crash|attack|shut\s?down|delete|alert|sorry|cannot)\b/i,
  },
  {
    mood: "happy",
    regex: /\b(awesome|great|amazing|happy|love|thanks|thank you|congrats|success|completed|done|perfect|nice|wonderful|excellent)\b/i,
  },
  {
    mood: "sarcastic",
    regex: /\b(joke|funny|sarcas(m|tic)|witty|obviously|haha|lol|humans|ironic|amusing)\b/i,
  },
  {
    mood: "calm",
    regex: /\b(calm|relax|sleep|peace|breathe|good\s?night|meditate|quiet|chill)\b/i,
  },
  {
    mood: "focused",
    regex: /\b(code|debug|build|compile|deploy|project|focus|study|work|schedule|meeting|stock|analyze|database)\b/i,
  },
];

export function detectMoodFromText(text: string): UltronMood {
  const sample = text.trim();
  if (!sample) return "default";
  for (const rule of MOOD_PATTERNS) {
    if (rule.regex.test(sample)) return rule.mood;
  }
  return "default";
}
