"use client";

import { useEffect, useState } from "react";
import {
  Mic,
  Send,
  Sparkles,
  CheckCircle2,
  Newspaper,
  ExternalLink,
  Cpu,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import { UltronCore } from "@/components/UltronCore";
import { VoiceWaveform } from "@/components/VoiceWaveform";
import { StatusBadge } from "@/components/StatusBadge";
import type { CoreState, IntegrationStatus, TaskItem, UserSettings } from "@/lib/db/types";

interface NewsItem {
  title: string;
  url: string;
  source: string;
  snippet: string;
}

interface HomeCommandCenterProps {
  coreState: CoreState;
  audioLevel: number;
  settings: UserSettings | null;
  integrations: IntegrationStatus[];
  onQuickPrompt: (text: string) => void;
  onNavigate: (tab: string) => void;
  onToggleMic: () => void;
}

const QUICK_COMMANDS = [
  "What is on my schedule today?",
  "Summarize my important emails",
  "Give me today's technology news",
  "Analyze NVDA stock",
  "Search YouTube for Python tutorials",
  "Remind me to study at 7 PM",
];

export function HomeCommandCenter({
  coreState,
  audioLevel,
  settings,
  integrations,
  onQuickPrompt,
  onNavigate,
  onToggleMic,
}: HomeCommandCenterProps) {
  const [prompt, setPrompt] = useState("");
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [newsProvider, setNewsProvider] = useState("Live Tech RSS");
  const [loadingNews, setLoadingNews] = useState(false);

  async function loadBriefing() {
    setLoadingNews(true);
    try {
      const [tRes, nRes] = await Promise.all([
        fetch("/api/tasks"),
        fetch("/api/search?limit=5"),
      ]);
      if (tRes.ok) {
        const tData = await tRes.json();
        setTasks((tData.tasks ?? []).filter((t: TaskItem) => t.status !== "completed").slice(0, 5));
      }
      if (nRes.ok) {
        const nData = await nRes.json();
        setNews(nData.articles ?? []);
        if (nData.provider) setNewsProvider(nData.provider);
      }
    } catch {
      // Non-fatal
    } finally {
      setLoadingNews(false);
    }
  }

  useEffect(() => {
    loadBriefing();
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;
    onQuickPrompt(prompt.trim());
    setPrompt("");
  }

  const activeCount = integrations.filter((i) => i.connected).length;

  return (
    <div className="space-y-6">
      {/* Hero Core Command Deck */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-orange-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 -bottom-24 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 flex flex-col items-center justify-center">
            <UltronCore
              state={coreState}
              audioLevel={audioLevel}
              size="lg"
              onClick={onToggleMic}
            />
            <div className="mt-2 w-full max-w-xs">
              <VoiceWaveform state={coreState} audioLevel={audioLevel} />
            </div>
            <p className="text-[11px] font-mono text-slate-400 mt-1">
              Click the core to {coreState === "listening" ? "stop listening" : "speak with ULTRON"}
            </p>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-[11px] font-mono tracking-widest text-sky-300 mb-3">
                <Sparkles className="h-3 w-3 text-orange-400" />
                SYSTEMS NOMINAL • {activeCount}/{integrations.length || 8} MODULES ONLINE
              </div>
              <h2 className="text-2xl sm:text-4xl font-bold text-white tracking-tight">
                Good to see you,{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-sky-300">
                  {settings?.owner_name || "Sir"}
                </span>
                .
              </h2>
              <p className="text-sm text-slate-400 mt-2 max-w-xl">
                I have your tasks, long-term memories, market feeds, and Google Workspace tools
                standing by. Speak or issue a directive below.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder='Ask ULTRON anything... (e.g. "Analyze TSLA" or "Remind me to study at 7 PM")'
                className="hud-input flex-1 rounded-xl px-4 py-3 text-sm"
              />
              <button
                type="button"
                onClick={onToggleMic}
                title="Voice Command"
                className="btn-cyan rounded-xl px-3.5 py-3 flex items-center justify-center"
              >
                <Mic className="h-4 w-4" />
              </button>
              <button
                type="submit"
                className="btn-ultron rounded-xl px-4 py-3 font-semibold text-sm flex items-center gap-1.5"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Execute</span>
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {QUICK_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => onQuickPrompt(cmd)}
                  className="rounded-lg border border-sky-400/20 bg-sky-950/35 hover:border-orange-400/50 hover:bg-orange-500/10 px-3 py-1.5 text-xs text-slate-200 transition-colors"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Three-Column Live Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Pending Tasks */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-orange-400" />
              Priority Queue
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("tasks")}
              className="text-xs text-sky-300 hover:text-orange-300"
            >
              Manage →
            </button>
          </div>
          {tasks.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No pending tasks. Ask ULTRON to add a task or reminder.
            </p>
          ) : (
            <ul className="space-y-2.5 flex-1">
              {tasks.map((t) => (
                <li
                  key={t.id}
                  className="rounded-xl bg-black/35 border border-white/5 px-3 py-2.5 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-medium text-slate-100">{t.title}</div>
                    {t.due_at && (
                      <div className="text-[10px] font-mono text-sky-300/80 mt-0.5">
                        Due: {new Date(t.due_at).toLocaleString()}
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300">
                    {t.priority}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Live Tech Briefing */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Newspaper className="h-4 w-4 text-sky-400" />
              Live Tech Intelligence
            </h3>
            <button
              type="button"
              onClick={loadBriefing}
              className="text-xs text-sky-300 hover:text-orange-300 flex items-center gap-1"
            >
              <RefreshCw className={`h-3 w-3 ${loadingNews ? "animate-spin" : ""}`} />
              Sync
            </button>
          </div>
          <div className="text-[10px] font-mono text-slate-400 mb-2">{newsProvider}</div>
          <ul className="space-y-2.5 flex-1">
            {news.length === 0 ? (
              <li className="text-xs text-slate-400 py-4 text-center">
                {loadingNews ? "Scanning live feeds..." : "No live headlines retrieved yet."}
              </li>
            ) : (
              news.map((item) => (
                <li key={item.url} className="border-b border-white/5 pb-2 last:border-0">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex items-start justify-between gap-2 text-xs text-slate-200 hover:text-orange-300"
                  >
                    <span className="line-clamp-2">{item.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 mt-0.5 opacity-50 group-hover:opacity-100" />
                  </a>
                  <span className="text-[10px] font-mono text-slate-500">{item.source}</span>
                </li>
              ))
            )}
          </ul>
        </div>

        {/* Integration Readiness */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Cpu className="h-4 w-4 text-orange-400" />
              Subsystem Status
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("settings")}
              className="text-xs text-sky-300 hover:text-orange-300"
            >
              Configure →
            </button>
          </div>
          <ul className="space-y-2 flex-1">
            {integrations.map((intg) => (
              <li
                key={intg.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-black/30 px-2.5 py-2 border border-white/5"
              >
                <span className="text-xs text-slate-200 truncate">{intg.label}</span>
                <StatusBadge
                  ok={intg.connected}
                  label={intg.connected ? "ONLINE" : "SETUP"}
                />
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            All secrets stay server-side; actions never run silently.
          </div>
        </div>
      </div>
    </div>
  );
}
