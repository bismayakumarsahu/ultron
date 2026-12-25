"use client";

import { Mic, MicOff, Square, Radio, Languages, Volume2 } from "lucide-react";
import { UltronCore } from "@/components/UltronCore";
import { VoiceWaveform } from "@/components/VoiceWaveform";
import type { AssistantLanguage, CoreState, UserSettings } from "@/lib/db/types";

interface VoiceAssistantViewProps {
  coreState: CoreState;
  audioLevel: number;
  listening: boolean;
  recording: boolean;
  wakeEnabled: boolean;
  liveTranscript: string;
  lastReply: string;
  speechSupported: boolean;
  voiceError: string;
  settings: UserSettings | null;
  onToggleMic: () => void;
  onToggleWake: () => void;
  onStopSpeaking: () => void;
  onLanguageChange: (lang: AssistantLanguage) => void;
  onReplayReply: () => void;
}

export function VoiceAssistantView({
  coreState,
  audioLevel,
  listening,
  recording,
  wakeEnabled,
  liveTranscript,
  lastReply,
  speechSupported,
  voiceError,
  settings,
  onToggleMic,
  onToggleWake,
  onStopSpeaking,
  onLanguageChange,
  onReplayReply,
}: VoiceAssistantViewProps) {
  return (
    <div className="glass-panel rounded-3xl p-6 sm:p-10 flex flex-col items-center text-center min-h-[70vh] justify-center relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(249,115,22,0.09),transparent_55%)] pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center max-w-2xl w-full">
        <div className="flex flex-wrap items-center justify-center gap-2 mb-6">
          <button
            type="button"
            onClick={onToggleWake}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-mono border transition-colors ${
              wakeEnabled
                ? "bg-sky-500/20 border-sky-400 text-sky-200"
                : "bg-black/40 border-white/15 text-slate-300"
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${wakeEnabled ? "animate-pulse text-sky-300" : ""}`} />
            Wake Phrase: &ldquo;Hey Ultron&rdquo; ({wakeEnabled ? "ON" : "OFF"})
          </button>

          <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 bg-black/40 border border-white/15">
            <Languages className="h-3.5 w-3.5 text-orange-400" />
            <select
              value={settings?.language || "en-IN"}
              onChange={(e) => onLanguageChange(e.target.value as AssistantLanguage)}
              className="bg-transparent text-xs text-slate-200 outline-none cursor-pointer"
            >
              <option value="en-IN" className="bg-slate-950">English (India)</option>
              <option value="en-US" className="bg-slate-950">English (US)</option>
              <option value="hi-IN" className="bg-slate-950">Hindi (हिन्दी)</option>
              <option value="auto" className="bg-slate-950">Auto (English / Hindi)</option>
            </select>
          </div>
        </div>

        <UltronCore
          state={coreState}
          audioLevel={audioLevel}
          size="lg"
          onClick={onToggleMic}
        />

        <div className="w-full max-w-md mt-4">
          <VoiceWaveform state={coreState} audioLevel={audioLevel} bars={36} />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
          <button
            type="button"
            onClick={onToggleMic}
            className={
              listening
                ? "rounded-2xl px-6 py-3 bg-sky-500/25 border border-sky-400 text-sky-100 font-semibold text-sm flex items-center gap-2"
                : "btn-ultron rounded-2xl px-6 py-3 font-semibold text-sm flex items-center gap-2"
            }
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {listening
              ? recording
                ? "Stop & Send Audio"
                : "Stop Listening"
              : "Start Voice Command"}
          </button>

          {coreState === "speaking" && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="rounded-2xl px-5 py-3 bg-red-500/20 border border-red-400/50 text-red-200 text-sm font-medium flex items-center gap-2"
            >
              <Square className="h-4 w-4" />
              Interrupt Speech
            </button>
          )}

          {lastReply && coreState !== "speaking" && (
            <button
              type="button"
              onClick={onReplayReply}
              className="btn-cyan rounded-2xl px-5 py-3 text-sm font-medium flex items-center gap-2"
            >
              <Volume2 className="h-4 w-4" />
              Replay Reply
            </button>
          )}
        </div>

        {voiceError && (
          <p className="mt-4 text-xs text-orange-200 bg-orange-500/15 border border-orange-400/40 rounded-xl px-4 py-2 max-w-xl">
            {voiceError}
          </p>
        )}

        {!speechSupported && !voiceError && (
          <p className="mt-4 text-xs text-sky-200 bg-sky-500/10 border border-sky-400/30 rounded-xl px-4 py-2">
            Using Gemini microphone recording mode (works in all modern browsers). Click Start, speak, then click Stop &amp; Send Audio.
          </p>
        )}

        <div className="w-full mt-8 grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
          <div className="rounded-2xl bg-black/45 border border-sky-400/20 p-4">
            <div className="text-[10px] font-mono uppercase tracking-widest text-sky-300 mb-1.5">
              Live Transcript
            </div>
            <p className="text-sm text-slate-200 min-h-[3.5rem]">
              {liveTranscript || (listening ? "Listening..." : 'Say "Hey Ultron, what is on my schedule today?"')}
            </p>
          </div>
          <div className="rounded-2xl bg-black/45 border border-orange-400/20 p-4">
            <div className="text-[10px] font-mono uppercase tracking-widest text-orange-300 mb-1.5">
              Latest ULTRON Response
            </div>
            <p className="text-sm text-slate-200 min-h-[3.5rem] line-clamp-5">
              {lastReply || "Awaiting your directive."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
