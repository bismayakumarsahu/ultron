"use client";

import type { CoreState } from "@/lib/db/types";

interface VoiceWaveformProps {
  state: CoreState;
  audioLevel: number;
  bars?: number;
}

export function VoiceWaveform({ state, audioLevel, bars = 28 }: VoiceWaveformProps) {
  const active = state === "listening" || state === "speaking" || state === "thinking";
  const barColor =
    state === "listening"
      ? "from-sky-400 to-cyan-200"
      : state === "thinking"
        ? "from-amber-400 to-orange-500"
        : "from-orange-500 to-sky-400";

  return (
    <div className="flex items-center justify-center gap-1 h-12 px-3" aria-hidden="true">
      {Array.from({ length: bars }).map((_, idx) => {
        const centerDist = Math.abs(idx - (bars - 1) / 2) / ((bars - 1) / 2);
        const envelope = Math.max(0.18, 1 - centerDist * 0.72);
        const wave = Math.abs(Math.sin((idx + 1) * 0.65));
        const heightPct = active
          ? Math.min(100, Math.max(14, (22 + audioLevel * 78) * envelope * (0.55 + wave * 0.65)))
          : 12 + envelope * 10;

        return (
          <div
            key={idx}
            className={`w-1 rounded-full bg-gradient-to-t ${barColor} transition-all duration-100`}
            style={{
              height: `${heightPct}%`,
              opacity: active ? 0.92 : 0.35,
            }}
          />
        );
      })}
    </div>
  );
}
