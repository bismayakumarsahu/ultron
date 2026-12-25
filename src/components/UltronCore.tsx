"use client";

import type { CoreState } from "@/lib/db/types";
import { MOOD_PALETTES, type UltronMood } from "@/lib/utils/mood";
import { cn } from "@/lib/utils/cn";

interface UltronCoreProps {
  state: CoreState;
  mood?: UltronMood;
  audioLevel?: number; // 0..1
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
  label?: string;
}

const STATE_CONFIG: Record<
  CoreState,
  { color: string; glow: string; ring: string; status: string; speedClass: string }
> = {
  idle: {
    color: "#ef4444",
    glow: "rgba(239,68,68,0.52)",
    ring: "rgba(248,113,113,0.82)",
    status: "STANDBY",
    speedClass: "animate-spin-slow",
  },
  listening: {
    color: "#38bdf8",
    glow: "rgba(56,189,248,0.62)",
    ring: "rgba(56,189,248,0.95)",
    status: "LISTENING",
    speedClass: "animate-spin-fast",
  },
  thinking: {
    color: "#f97316",
    glow: "rgba(249,115,22,0.7)",
    ring: "rgba(251,146,60,0.95)",
    status: "PROCESSING",
    speedClass: "animate-spin-fast",
  },
  speaking: {
    color: "#dc2626",
    glow: "rgba(220,38,38,0.85)",
    ring: "rgba(252,165,165,0.95)",
    status: "SPEAKING",
    speedClass: "animate-spin-slow",
  },
  error: {
    color: "#ff2d2d",
    glow: "rgba(255,45,45,0.72)",
    ring: "rgba(255,92,92,0.95)",
    status: "ALERT",
    speedClass: "animate-spin-slow",
  },
};

export function UltronCore({
  state,
  mood,
  audioLevel = 0,
  size = "md",
  onClick,
  label,
}: UltronCoreProps) {
  const baseCfg = STATE_CONFIG[state];
  const moodPalette = mood ? MOOD_PALETTES[mood] : null;
  const cfg = moodPalette
    ? {
        ...baseCfg,
        color: moodPalette.primary,
        glow: moodPalette.glow,
        ring: moodPalette.ring,
        status: state === "idle" ? moodPalette.label : baseCfg.status,
      }
    : baseCfg;
  const dims =
    size === "sm"
      ? "h-24 w-24"
      : size === "lg"
        ? "h-64 w-64 sm:h-72 sm:w-72"
        : "h-44 w-44 sm:h-52 sm:w-52";

  const dynamicScale = 1 + Math.min(0.22, audioLevel * 0.25);

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <button
        type="button"
        onClick={onClick}
        aria-label={`ULTRON Core status: ${cfg.status}`}
        className={cn(
          "relative flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-transform duration-150",
          dims,
          onClick && "cursor-pointer hover:scale-[1.03]"
        )}
        style={{
          filter: `drop-shadow(0 0 ${size === "sm" ? 16 : 36}px ${cfg.glow})`,
        }}
      >
        {/* Ambient radial energy field */}
        <div
          className="absolute inset-0 rounded-full transition-transform duration-75"
          style={{
            transform: `scale(${dynamicScale})`,
            background: `radial-gradient(circle, ${cfg.glow} 0%, rgba(14,165,233,0.12) 48%, transparent 72%)`,
          }}
        />

        {/* Outer dashed telemetry ring */}
        <svg viewBox="0 0 240 240" className={cn("absolute inset-0 h-full w-full", cfg.speedClass)}>
          <circle
            cx="120"
            cy="120"
            r="108"
            fill="none"
            stroke={cfg.ring}
            strokeWidth="1.8"
            strokeDasharray="18 10 4 10"
            opacity="0.7"
          />
          <circle
            cx="120"
            cy="120"
            r="96"
            fill="none"
            stroke={cfg.color}
            strokeWidth="3"
            strokeDasharray="58 26 12 26"
            opacity="0.9"
          />
        </svg>

        {/* Counter-rotating inner tactical ring */}
        <svg viewBox="0 0 240 240" className="absolute inset-0 h-full w-full animate-spin-reverse">
          <circle
            cx="120"
            cy="120"
            r="78"
            fill="none"
            stroke={cfg.ring}
            strokeWidth="1.6"
            strokeDasharray="8 8"
            opacity="0.75"
          />
          <circle
            cx="120"
            cy="120"
            r="64"
            fill="none"
            stroke={cfg.color}
            strokeWidth="4.5"
            strokeDasharray="42 24"
            opacity="0.95"
          />
        </svg>

        {/* Pulsing Neural Iris */}
        <div
          className={cn(
            "relative flex items-center justify-center rounded-full border border-orange-300/60 transition-transform duration-75",
            size === "sm" ? "h-10 w-10" : size === "lg" ? "h-28 w-28" : "h-20 w-20",
            audioLevel < 0.05 && "animate-pulse-core"
          )}
          style={{
            transform: `scale(${1 + audioLevel * 0.28})`,
            background: `radial-gradient(circle at 40% 35%, #fff7ed 0%, ${cfg.color} 38%, #0c1f3d 78%, #02050b 100%)`,
            boxShadow: `0 0 32px ${cfg.glow}, inset 0 0 18px rgba(255,255,255,0.4)`,
          }}
        >
          <div
            className={cn(
              "rounded-full bg-[#02050b]/80 border border-sky-300/70 flex items-center justify-center",
              size === "sm" ? "h-4 w-4" : size === "lg" ? "h-11 w-11" : "h-8 w-8"
            )}
          >
            <div
              className="rounded-full"
              style={{
                width: "45%",
                height: "45%",
                background: state === "listening" ? "#7dd3fc" : "#fdba74",
                boxShadow: `0 0 14px ${cfg.color}`,
              }}
            />
          </div>
        </div>
      </button>

      {size !== "sm" && (
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-2 font-mono text-[11px] tracking-[0.28em] text-sky-300">
            <span
              className="h-2 w-2 rounded-full animate-pulse"
              style={{ backgroundColor: cfg.color, boxShadow: `0 0 10px ${cfg.color}` }}
            />
            {label || cfg.status}
          </div>
        </div>
      )}
    </div>
  );
}
