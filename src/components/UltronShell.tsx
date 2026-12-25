"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Home,
  MessageSquare,
  Mic,
  CheckSquare,
  CalendarDays,
  Youtube,
  Mail,
  Video,
  TrendingUp,
  Database,
  Settings,
  LogOut,
  Menu,
  X,
  Laptop,
  PhoneMissed,
  ShieldCheck,
} from "lucide-react";
import { UltronCore } from "@/components/UltronCore";
import { ConfirmationDrawer } from "@/components/ConfirmationDrawer";
import { HomeCommandCenter } from "@/components/views/HomeCommandCenter";
import { ChatView } from "@/components/views/ChatView";
import { VoiceAssistantView } from "@/components/views/VoiceAssistantView";
import { TasksView } from "@/components/views/TasksView";
import { CalendarView } from "@/components/views/CalendarView";
import { YouTubeView } from "@/components/views/YouTubeView";
import { GmailView } from "@/components/views/GmailView";
import { MeetingView } from "@/components/views/MeetingView";
import { StocksView } from "@/components/views/StocksView";
import { MemoryView } from "@/components/views/MemoryView";
import { SettingsView } from "@/components/views/SettingsView";
import { DevicesView } from "@/components/views/DevicesView";
import { CallsView } from "@/components/views/CallsView";
import { SecurityView } from "@/components/views/SecurityView";
import {
  createSpeechRecognition,
  isSpeechRecognitionSupported,
  parseWakePhrase,
  type SpeechRecognitionLike,
} from "@/lib/voice/speech-recognition";
import { ultronAudio } from "@/lib/voice/audio-player";
import { detectMoodFromText, MOOD_PALETTES, type UltronMood } from "@/lib/utils/mood";
import type {
  AssistantLanguage,
  ChatMessage,
  Conversation,
  CoreState,
  IntegrationStatus,
  PendingAction,
  UserSettings,
} from "@/lib/db/types";

const NAV_ITEMS = [
  { id: "home", label: "Command Center", icon: Home },
  { id: "chat", label: "AI Chat", icon: MessageSquare },
  { id: "voice", label: "Voice Assistant", icon: Mic },
  { id: "tasks", label: "Tasks Manager", icon: CheckSquare },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "youtube", label: "YouTube Manager", icon: Youtube },
  { id: "gmail", label: "Gmail Manager", icon: Mail },
  { id: "meet", label: "Meeting Assistant", icon: Video },
  { id: "stocks", label: "Stock Research", icon: TrendingUp },
  { id: "memory", label: "Long-Term Memory", icon: Database },
  { id: "devices", label: "Device Manager", icon: Laptop },
  { id: "calls", label: "Phone Assistant", icon: PhoneMissed },
  { id: "security", label: "Security & Policy", icon: ShieldCheck },
  { id: "settings", label: "System Settings", icon: Settings },
];

export function UltronShell() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("home");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationStatus[]>([]);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [storageMode, setStorageMode] = useState("local");

  const [coreState, setCoreState] = useState<CoreState>("idle");
  const [textMood, setTextMood] = useState<UltronMood>("default");
  const [audioLevel, setAudioLevel] = useState(0);
  const [listening, setListening] = useState(false);
  const [recording, setRecording] = useState(false);
  const [wakeEnabled, setWakeEnabled] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [lastReply, setLastReply] = useState("");
  const [speechSupported, setSpeechSupported] = useState(false);
  const [voiceError, setVoiceError] = useState("");

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);

  const [pendingActions, setPendingActions] = useState<PendingAction[]>([]);
  const [confirmBusyId, setConfirmBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string>("");

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const micRafRef = useRef<number>(0);
  const micCtxRef = useRef<AudioContext | null>(null);
  const speechNetworkFailedRef = useRef(false);
  const fatalSpeechErrorRef = useRef(false);
  const manualStopRef = useRef(false);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wakeRef = useRef(false);
  const activeConvoRef = useRef<string | null>(null);
  const settingsRef = useRef<UserSettings | null>(null);

  wakeRef.current = wakeEnabled;
  activeConvoRef.current = activeConversationId;
  settingsRef.current = settings;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), 4500);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session");
      const data = await res.json();
      if (!data.authenticated) {
        router.push("/login");
        return;
      }
      setSettings(data.settings);
      setIntegrations(data.integrations ?? []);
      setGoogleEmail(data.googleEmail ?? null);
      setStorageMode(data.storageMode ?? "local");
      setWakeEnabled(Boolean(data.settings?.wake_phrase_enabled));
    } catch {
      // Ignore transient error
    }
  }, [router]);

  const refreshPending = useCallback(async () => {
    try {
      const res = await fetch("/api/actions/pending");
      const data = await res.json();
      if (data.ok) setPendingActions(data.pending ?? []);
    } catch {
      // Non-fatal
    }
  }, []);

  const refreshConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations");
      const data = await res.json();
      if (data.ok) setConversations(data.conversations ?? []);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    setSpeechSupported(isSpeechRecognitionSupported());
    refreshSession();
    refreshPending();
    refreshConversations();

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      if (tab && NAV_ITEMS.some((n) => n.id === tab)) setActiveTab(tab);
      if (params.get("oauth_success")) showToast("Google Workspace connected successfully.");
      if (params.get("oauth_error")) showToast(`Google OAuth error: ${params.get("oauth_error")}`);
    }
  }, [refreshSession, refreshPending, refreshConversations]);

  async function speakText(text: string) {
    setCoreState("speaking");
    await ultronAudio.speak({
      text,
      voiceId: settingsRef.current?.voice_id,
      lang: settingsRef.current?.language,
      provider: settingsRef.current?.voice_provider || "auto",
      onLevel: (lvl) => setAudioLevel(lvl),
      onEnd: () => {
        setAudioLevel(0);
        setCoreState("idle");
      },
    });
  }

  function stopSpeaking() {
    ultronAudio.stop();
    setAudioLevel(0);
    setCoreState("idle");
  }

  const sendMessage = useCallback(
    async (text: string, autoNavigateChat = false, forceSpeak = false) => {
      if (!text.trim()) return;
      if (autoNavigateChat) setActiveTab("chat");

      const tempUserMsg: ChatMessage = {
        id: `temp-${Date.now()}`,
        conversation_id: activeConvoRef.current || "new",
        owner_id: "owner",
        role: "user",
        content: text,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, tempUserMsg]);
      setSending(true);
      setCoreState("thinking");
      setTextMood(detectMoodFromText(text));

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            conversationId: activeConvoRef.current || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "ULTRON encountered a processing error.");
        }

        setActiveConversationId(data.conversationId);
        setLastReply(data.reply);
        setTextMood(detectMoodFromText(data.reply));

        const aiMsg: ChatMessage = {
          id: `ai-${Date.now()}`,
          conversation_id: data.conversationId,
          owner_id: "owner",
          role: "assistant",
          content: data.reply,
          tool_calls: data.toolTraces ?? [],
          created_at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, aiMsg]);

        if (data.pendingActions?.length) {
          refreshPending();
          showToast(`${data.pendingActions.length} action(s) queued for your approval.`);
        }
        refreshConversations();

        if (forceSpeak || settingsRef.current?.auto_speak) {
          await speakText(data.reply);
        } else {
          setCoreState("idle");
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Request failed.";
        showToast(msg);
        setCoreState("error");
        setTimeout(() => setCoreState("idle"), 2500);
      } finally {
        setSending(false);
      }
    },
    [refreshConversations, refreshPending]
  );

  function cleanupMicStream() {
    cancelAnimationFrame(micRafRef.current);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
  }

  function stopListening(sendRecordedAudio = true) {
    manualStopRef.current = true;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (mediaRecRef.current && mediaRecRef.current.state !== "inactive") {
      if (!sendRecordedAudio) {
        mediaChunksRef.current = [];
      }
      mediaRecRef.current.stop();
      setListening(false);
      setRecording(false);
      setAudioLevel(0);
      return;
    }
    cleanupMicStream();
    setListening(false);
    setRecording(false);
    setAudioLevel(0);
    if (recRef.current) {
      try {
        recRef.current.onend = null;
        recRef.current.onerror = null;
        recRef.current.abort();
      } catch {}
      recRef.current = null;
    }
    setCoreState((prev) => (prev === "listening" ? "idle" : prev));
  }

  async function startGeminiRecorder() {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setVoiceError("Microphone recording is not supported in this browser.");
      showToast("Microphone recording is not supported in this browser.");
      return;
    }
    try {
      stopSpeaking();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      mediaChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecRef.current = recorder;

      // Live mic level meter for waveform & core reactivity
      if (typeof window !== "undefined" && "AudioContext" in window) {
        try {
          const ctx = new AudioContext();
          micCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            if (!mediaRecRef.current || mediaRecRef.current.state !== "recording") return;
            analyser.getByteFrequencyData(bins);
            const avg = bins.reduce((a, b) => a + b, 0) / bins.length;
            setAudioLevel(Math.min(1, avg / 95));
            micRafRef.current = requestAnimationFrame(tick);
          };
          recorder.onstart = () => tick();
        } catch {
          // Non-fatal meter error
        }
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) mediaChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const chunks = mediaChunksRef.current;
        mediaChunksRef.current = [];
        mediaRecRef.current = null;
        cleanupMicStream();
        setListening(false);
        setRecording(false);
        setAudioLevel(0);

        if (!chunks.length) {
          setCoreState("idle");
          return;
        }

        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        setCoreState("thinking");
        setLiveTranscript("Transcribing with Gemini...");

        try {
          const form = new FormData();
          form.append("audio", blob, "command.webm");
          form.append("language", settingsRef.current?.language || "auto");
          const res = await fetch("/api/voice/stt", { method: "POST", body: form });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            throw new Error(data.error || "Transcription failed.");
          }
          const text = String(data.transcript || "").trim();
          if (!text) {
            setLiveTranscript("");
            setVoiceError("No clear speech detected. Try again closer to the mic.");
            setCoreState("idle");
            return;
          }
          setVoiceError("");
          setLiveTranscript(text);
          await sendMessage(text, false, true);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Voice transcription failed.";
          setVoiceError(msg);
          showToast(msg);
          setCoreState("idle");
        }
      };

      recorder.start();
      setListening(true);
      setRecording(true);
      setCoreState("listening");
      setLiveTranscript("Recording via Gemini Voice Mode... click Stop & Send Audio when done.");
    } catch {
      cleanupMicStream();
      setVoiceError("Microphone access denied. Allow mic permission in your browser address bar.");
      showToast("Could not access microphone. Check browser permissions.");
      setCoreState("idle");
    }
  }

  function startListening() {
    manualStopRef.current = false;
    fatalSpeechErrorRef.current = false;
    setVoiceError("");

    // Use Gemini audio recorder directly if Web Speech API isn't available or already hit a network block
    if (!isSpeechRecognitionSupported() || speechNetworkFailedRef.current) {
      void startGeminiRecorder();
      return;
    }

    stopSpeaking();
    const rec = createSpeechRecognition(settingsRef.current?.language || "en-IN");
    if (!rec) {
      void startGeminiRecorder();
      return;
    }

    rec.onresult = (event) => {
      let interim = "";
      let finalChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const t = res[0]?.transcript ?? "";
        if (res.isFinal) finalChunk += t;
        else interim += t;
      }

      const display = (finalChunk || interim).trim();
      setLiveTranscript(display);
      setAudioLevel(Math.min(1, 0.35 + (display.length % 10) * 0.06));

      if (finalChunk.trim()) {
        if (wakeRef.current) {
          const parsed = parseWakePhrase(finalChunk, settingsRef.current?.wake_phrase);
          if (parsed.detected && parsed.command) {
            stopListening(false);
            void sendMessage(parsed.command, false, true);
          }
        } else {
          stopListening(false);
          void sendMessage(finalChunk.trim(), false, true);
        }
      }
    };

    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;

      const fatalErrors = new Set(["network", "not-allowed", "service-not-allowed", "audio-capture"]);
      if (fatalErrors.has(e.error)) {
        fatalSpeechErrorRef.current = true;
        if (restartTimerRef.current) {
          clearTimeout(restartTimerRef.current);
          restartTimerRef.current = null;
        }
      }

      if (e.error === "network") {
        speechNetworkFailedRef.current = true;
        try {
          rec.onend = null;
          rec.abort();
        } catch {}
        recRef.current = null;
        setListening(false);
        setAudioLevel(0);
        setCoreState("idle");
        setVoiceError(
          "Browser speech server unreachable (network error). Switched to Gemini Voice Recording mode — click Start Voice Command again to record & transcribe directly!"
        );
        showToast("Switched to Gemini Voice Recording mode (browser STT hit network error).");
        return;
      }

      setVoiceError(`Voice input error: ${e.error}`);
      showToast(`Voice input error: ${e.error}`);
    };

    rec.onend = () => {
      setListening(false);
      setAudioLevel(0);
      setCoreState((prev) => (prev === "listening" ? "idle" : prev));
      // NEVER auto-restart after fatal error or manual stop (prevents infinite flicker/loop)
      if (wakeRef.current && !fatalSpeechErrorRef.current && !manualStopRef.current && !speechNetworkFailedRef.current) {
        restartTimerRef.current = setTimeout(() => {
          if (wakeRef.current && !fatalSpeechErrorRef.current && !manualStopRef.current && !recRef.current) {
            startListening();
          }
        }, 1200);
      } else {
        recRef.current = null;
      }
    };

    try {
      recRef.current = rec;
      rec.start();
      setListening(true);
      setRecording(false);
      setCoreState("listening");
    } catch {
      recRef.current = null;
      void startGeminiRecorder();
    }
  }

  function toggleMic() {
    if (listening || recording) stopListening(true);
    else startListening();
  }

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (recRef.current) {
        try {
          recRef.current.onend = null;
          recRef.current.abort();
        } catch {}
      }
      if (mediaRecRef.current && mediaRecRef.current.state !== "inactive") {
        try {
          mediaRecRef.current.stop();
        } catch {}
      }
      cleanupMicStream();
    };
  }, []);

  async function selectConversation(id: string) {
    setActiveConversationId(id);
    const res = await fetch(`/api/conversations?id=${encodeURIComponent(id)}`);
    const data = await res.json();
    if (data.ok) setMessages(data.messages ?? []);
  }

  async function deleteConversationById(id: string) {
    await fetch(`/api/conversations?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (activeConversationId === id) {
      setActiveConversationId(null);
      setMessages([]);
    }
    refreshConversations();
  }

  async function summarizeConversationById(id: string) {
    showToast("Generating conversation summary...");
    const res = await fetch("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId: id }),
    });
    const data = await res.json();
    if (data.ok) {
      showToast("Conversation summarized.");
      refreshConversations();
    } else {
      showToast(data.error || "Summary failed.");
    }
  }

  async function handleConfirmDecision(id: string, decision: "approve" | "reject") {
    setConfirmBusyId(id);
    try {
      const res = await fetch("/api/actions/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision }),
      });
      const data = await res.json();
      showToast(data.result?.message || data.error || `Action ${decision}d.`);
      refreshPending();
    } finally {
      setConfirmBusyId(null);
    }
  }

  async function handleLanguageChange(lang: AssistantLanguage) {
    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: lang }),
    });
    refreshSession();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const activeMood: UltronMood =
    coreState === "listening"
      ? "listening"
      : coreState === "thinking"
        ? "thinking"
        : coreState === "speaking"
          ? "speaking"
          : coreState === "error"
            ? "alert"
            : textMood;

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-mood", activeMood);
    }
  }, [activeMood]);

  const activeTitle = NAV_ITEMS.find((n) => n.id === activeTab)?.label || "Command Center";

  return (
    <div className="relative z-10 min-h-screen flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-sky-400/15 bg-[#040914]/90 backdrop-blur-xl p-4">
        <div className="flex items-center gap-3 px-2 py-2 mb-5">
          <UltronCore state={coreState} mood={activeMood} size="sm" audioLevel={audioLevel} />
          <div>
            <div className="font-bold tracking-[0.22em] text-white text-lg leading-none">ULTRON</div>
            <div className="text-[10px] font-mono text-sky-300 mt-1">PERSONAL AI OS</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto pr-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition-all ${
                  active
                    ? "bg-gradient-to-r from-orange-500/20 to-sky-500/10 border border-orange-400/40 text-white shadow-[0_0_20px_rgba(249,115,22,0.12)]"
                    : "text-slate-300 hover:bg-white/5 hover:text-white border border-transparent"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-orange-400" : "text-sky-400/75"}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={handleLogout}
          className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/40 py-2 text-xs text-slate-300 hover:text-red-300 hover:border-red-500/30"
        >
          <LogOut className="h-3.5 w-3.5" />
          Lock Session
        </button>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-[#040914] border-r border-sky-400/20 p-4 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <span className="font-bold tracking-[0.22em] text-white">ULTRON</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="text-slate-300">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${
                      active ? "bg-orange-500/20 text-white border border-orange-400/40" : "text-slate-300"
                    }`}
                  >
                    <Icon className="h-4 w-4 text-sky-400" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="flex-1 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-sky-400/15 bg-[#040914]/80 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 border border-white/10 text-slate-200"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-white tracking-wide">{activeTitle}</h1>
              <div className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">
                Core: {coreState} • {storageMode === "supabase" ? "Supabase DB" : "Local Dev DB"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider"
              style={{
                borderColor: MOOD_PALETTES[activeMood].ring,
                color: MOOD_PALETTES[activeMood].bright,
                boxShadow: `0 0 12px ${MOOD_PALETTES[activeMood].glow}`,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: MOOD_PALETTES[activeMood].primary }}
              />
              {MOOD_PALETTES[activeMood].label}
            </span>
            {pendingActions.length > 0 && (
              <span className="rounded-full bg-orange-500/20 border border-orange-400/50 px-2.5 py-1 text-[11px] font-mono text-orange-300">
                {pendingActions.length} Pending
              </span>
            )}
            <button
              type="button"
              onClick={toggleMic}
              className={`rounded-xl px-3 py-2 text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                listening
                  ? "bg-sky-500/25 border-sky-400 text-sky-100"
                  : "bg-black/40 border-sky-400/25 text-sky-200 hover:border-orange-400/50"
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{listening ? "Listening..." : "Speak"}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {toast && (
            <div className="mb-4 rounded-xl bg-sky-500/15 border border-sky-400/40 px-4 py-2.5 text-xs text-sky-100 flex items-center justify-between">
              <span>{toast}</span>
              <button type="button" onClick={() => setToast("")} className="text-sky-300 ml-3">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <ConfirmationDrawer
            pending={pendingActions}
            busyId={confirmBusyId}
            onDecision={handleConfirmDecision}
          />

          {activeTab === "home" && (
            <HomeCommandCenter
              coreState={coreState}
              audioLevel={audioLevel}
              settings={settings}
              integrations={integrations}
              onQuickPrompt={(t) => sendMessage(t, true)}
              onNavigate={(tab) => setActiveTab(tab)}
              onToggleMic={toggleMic}
            />
          )}

          {activeTab === "chat" && (
            <ChatView
              messages={messages}
              conversations={conversations}
              activeConversationId={activeConversationId}
              sending={sending}
              speaking={coreState === "speaking"}
              onSend={(t) => sendMessage(t, false)}
              onSelectConversation={selectConversation}
              onNewConversation={() => {
                setActiveConversationId(null);
                setMessages([]);
              }}
              onDeleteConversation={deleteConversationById}
              onSummarizeConversation={summarizeConversationById}
              onSpeak={speakText}
              onStopSpeak={stopSpeaking}
              onToggleMic={toggleMic}
            />
          )}

          {activeTab === "voice" && (
            <VoiceAssistantView
              coreState={coreState}
              audioLevel={audioLevel}
              listening={listening}
              recording={recording}
              wakeEnabled={wakeEnabled}
              liveTranscript={liveTranscript}
              lastReply={lastReply}
              speechSupported={speechSupported}
              voiceError={voiceError}
              settings={settings}
              onToggleMic={toggleMic}
              onToggleWake={() => {
                const next = !wakeEnabled;
                setWakeEnabled(next);
                if (!next) {
                  stopListening(false);
                } else {
                  fatalSpeechErrorRef.current = false;
                  manualStopRef.current = false;
                }
                fetch("/api/settings", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ wake_phrase_enabled: next }),
                });
              }}
              onStopSpeaking={stopSpeaking}
              onLanguageChange={handleLanguageChange}
              onReplayReply={() => lastReply && speakText(lastReply)}
            />
          )}

          {activeTab === "tasks" && <TasksView />}

          {activeTab === "calendar" && (
            <CalendarView
              onPendingChange={refreshPending}
              onNavigateSettings={() => setActiveTab("settings")}
            />
          )}

          {activeTab === "youtube" && <YouTubeView />}

          {activeTab === "gmail" && (
            <GmailView
              onPendingChange={refreshPending}
              onNavigateSettings={() => setActiveTab("settings")}
            />
          )}

          {activeTab === "meet" && <MeetingView />}

          {activeTab === "stocks" && <StocksView />}

          {activeTab === "memory" && <MemoryView />}

          {activeTab === "devices" && <DevicesView onPendingChange={refreshPending} />}

          {activeTab === "calls" && <CallsView />}

          {activeTab === "security" && <SecurityView />}

          {activeTab === "settings" && (
            <SettingsView
              settings={settings}
              integrations={integrations}
              googleEmail={googleEmail}
              storageMode={storageMode}
              onSettingsUpdated={refreshSession}
            />
          )}
        </main>
      </div>
    </div>
  );
}
