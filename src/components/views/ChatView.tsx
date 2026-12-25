"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Send,
  Volume2,
  Square,
  Plus,
  Trash2,
  Brain,
  Wrench,
  FileText,
  Mic,
} from "lucide-react";
import type { ChatMessage, Conversation, ToolTrace } from "@/lib/db/types";

interface ChatViewProps {
  messages: ChatMessage[];
  conversations: Conversation[];
  activeConversationId: string | null;
  sending: boolean;
  speaking: boolean;
  onSend: (text: string) => void;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  onSummarizeConversation: (id: string) => void;
  onSpeak: (text: string) => void;
  onStopSpeak: () => void;
  onToggleMic: () => void;
}

const TRACE_STYLE: Record<ToolTrace["status"], string> = {
  executed: "bg-emerald-500/10 border-emerald-400/30 text-emerald-300",
  confirmation_required: "bg-orange-500/15 border-orange-400/40 text-orange-300",
  not_configured: "bg-amber-500/10 border-amber-400/30 text-amber-300",
  error: "bg-red-500/10 border-red-400/30 text-red-300",
};

export function ChatView({
  messages,
  conversations,
  activeConversationId,
  sending,
  speaking,
  onSend,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onSummarizeConversation,
  onSpeak,
  onStopSpeak,
  onToggleMic,
}: ChatViewProps) {
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || sending) return;
    onSend(input.trim());
    setInput("");
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-11rem)] min-h-[540px]">
      {/* Conversation History Sidebar */}
      <div className="glass-panel rounded-2xl p-3 lg:col-span-3 flex flex-col max-h-56 lg:max-h-full">
        <button
          type="button"
          onClick={onNewConversation}
          className="btn-ultron w-full rounded-xl py-2 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 mb-3"
        >
          <Plus className="h-3.5 w-3.5" />
          New Neural Thread
        </button>

        <div className="space-y-1.5 overflow-y-auto flex-1 pr-1">
          {conversations.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No saved conversations yet.</p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                className={`group rounded-xl p-2.5 cursor-pointer border transition-colors ${
                  activeConversationId === c.id
                    ? "bg-orange-500/15 border-orange-400/45 text-white"
                    : "bg-black/25 border-white/5 text-slate-300 hover:border-sky-400/30"
                }`}
                onClick={() => onSelectConversation(c.id)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-medium line-clamp-1">{c.title}</div>
                  <button
                    type="button"
                    title="Delete thread"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConversation(c.id);
                    }}
                    className="opacity-50 hover:opacity-100 text-red-300 shrink-0"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                {c.summary && (
                  <p className="text-[10px] text-sky-300/80 mt-1 line-clamp-2">{c.summary}</p>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Message Stream */}
      <div className="glass-panel rounded-2xl lg:col-span-9 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-xs font-mono text-sky-300">
            <Brain className="h-4 w-4 text-orange-400" />
            ULTRON CONVERSATIONAL CORE
          </div>
          <div className="flex items-center gap-2">
            {activeConversationId && (
              <button
                type="button"
                onClick={() => onSummarizeConversation(activeConversationId)}
                className="btn-cyan rounded-lg px-2.5 py-1 text-[11px] flex items-center gap-1"
              >
                <FileText className="h-3 w-3" />
                Summarize
              </button>
            )}
            {speaking && (
              <button
                type="button"
                onClick={onStopSpeak}
                className="rounded-lg bg-red-500/20 border border-red-400/40 px-2.5 py-1 text-[11px] text-red-200 flex items-center gap-1"
              >
                <Square className="h-3 w-3" />
                Stop Voice
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <div className="h-14 w-14 rounded-full bg-orange-500/10 border border-orange-400/35 flex items-center justify-center mb-3">
                <Brain className="h-6 w-6 text-orange-400" />
              </div>
              <h3 className="text-lg font-semibold text-white">Initiate Dialogue</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-md">
                Speak in English or Hindi. Ask ULTRON to remember facts, manage tasks, inspect
                your schedule, summarize Gmail, research stocks, or search YouTube.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm ${
                    msg.role === "user"
                      ? "bg-gradient-to-br from-sky-600/35 to-blue-900/45 border border-sky-400/35 text-white"
                      : "bg-black/45 border border-orange-400/20 text-slate-100"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                      {msg.role === "user" ? "Owner" : "ULTRON"}
                    </span>
                    {msg.role === "assistant" && (
                      <button
                        type="button"
                        onClick={() => onSpeak(msg.content)}
                        title="Play audio response"
                        className="text-sky-300 hover:text-orange-300 transition-colors"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="prose-ultron text-sm">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  </div>

                  {msg.tool_calls && msg.tool_calls.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-white/10 space-y-1.5">
                      <div className="flex items-center gap-1 text-[10px] font-mono uppercase text-slate-400">
                        <Wrench className="h-3 w-3" />
                        Tool Executions
                      </div>
                      {msg.tool_calls.map((trace, i) => (
                        <div
                          key={`${trace.name}-${i}`}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${TRACE_STYLE[trace.status]}`}
                        >
                          <span className="font-mono font-semibold">{trace.name}</span>:{" "}
                          {trace.summary}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-black/45 border border-orange-400/30 px-4 py-3 text-xs font-mono text-orange-300 animate-pulse">
                ULTRON is reasoning & checking tools...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form onSubmit={handleSubmit} className="p-3 border-t border-white/10 flex gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            title="Voice Input"
            className="btn-cyan rounded-xl px-3.5 py-2.5"
          >
            <Mic className="h-4 w-4" />
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type a message or command in English / Hindi..."
            className="hud-input flex-1 rounded-xl px-4 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="btn-ultron rounded-xl px-4 py-2.5 text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
