"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Mail, Sparkles, FileEdit, Send, RefreshCw } from "lucide-react";
import type { EmailSummaryDTO } from "@/lib/integrations/gmail";

export function GmailView({
  onPendingChange,
  onNavigateSettings,
}: {
  onPendingChange: () => void;
  onNavigateSettings: () => void;
}) {
  const [emails, setEmails] = useState<EmailSummaryDTO[]>([]);
  const [connected, setConnected] = useState(true);
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(true);
  const [summarizing, setSummarizing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  async function loadInbox() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/google/gmail");
      const data = await res.json();
      setConnected(Boolean(data.connected));
      setEmails(data.emails ?? []);
      if (!data.ok && data.error) setError(data.error);
    } catch {
      setError("Failed to fetch Gmail.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInbox();
  }, []);

  async function handleSummarize() {
    setSummarizing(true);
    setError("");
    try {
      const res = await fetch("/api/google/gmail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "summarize" }),
      });
      const data = await res.json();
      if (data.ok) setSummary(data.summary);
      else setError(data.error || "Could not summarize emails.");
    } finally {
      setSummarizing(false);
    }
  }

  async function handleCompose(action: "draft" | "send") {
    setError("");
    setNotice("");
    const res = await fetch("/api/google/gmail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, to, subject, body }),
    });
    const data = await res.json();
    if (data.ok) {
      setNotice(
        action === "draft"
          ? data.draft?.message || "Saved to Gmail drafts."
          : data.message || "Queued for explicit confirmation."
      );
      if (action === "send") onPendingChange();
      setTo("");
      setSubject("");
      setBody("");
    } else {
      setError(data.error || `Failed to ${action} email.`);
    }
  }

  return (
    <div className="space-y-5">
      {!connected && (
        <div className="glass-panel-hot rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-orange-300">Gmail Not Connected</h3>
            <p className="text-xs text-slate-300 mt-1">{error || "Authorize Google OAuth in System Settings to read, summarize, draft, and send emails."}</p>
          </div>
          <button type="button" onClick={onNavigateSettings} className="btn-ultron rounded-xl px-4 py-2 text-xs font-semibold shrink-0">
            Connect Google Account
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="glass-panel rounded-2xl p-5 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Mail className="h-5 w-5 text-orange-400" />
              Authorized Inbox
            </h2>
            <div className="flex gap-2">
              <button type="button" onClick={handleSummarize} disabled={!connected || summarizing} className="btn-ultron rounded-lg px-3 py-1.5 text-xs font-semibold flex items-center gap-1 disabled:opacity-40">
                <Sparkles className="h-3.5 w-3.5" />
                {summarizing ? "Summarizing..." : "AI Brief"}
              </button>
              <button type="button" onClick={loadInbox} className="btn-cyan rounded-lg px-3 py-1.5 text-xs flex items-center gap-1">
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Sync
              </button>
            </div>
          </div>

          {summary && (
            <div className="rounded-xl bg-orange-500/10 border border-orange-400/35 p-4 prose-ultron text-xs text-slate-100">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{summary}</ReactMarkdown>
            </div>
          )}

          {loading ? (
            <p className="text-xs text-slate-400 py-8 text-center">Loading authorized messages...</p>
          ) : emails.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No messages available.</p>
          ) : (
            <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
              {emails.map((m) => (
                <div key={m.id} className="rounded-xl bg-black/40 border border-white/10 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-semibold text-white">
                      {m.unread && <span className="inline-block h-2 w-2 rounded-full bg-orange-400 mr-2" />}
                      {m.subject}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{m.date.slice(0, 16)}</span>
                  </div>
                  <div className="text-xs text-sky-300 mt-0.5">{m.from}</div>
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">{m.snippet}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5 lg:col-span-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Compose (Draft or Confirm-Gated Send)</h3>
          <input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Recipient email" className="hud-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="hud-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={8} placeholder="Write your message..." className="hud-input w-full rounded-xl px-3.5 py-2.5 text-sm resize-none" />
          <div className="flex gap-2">
            <button type="button" disabled={!connected || !to || !subject || !body} onClick={() => handleCompose("draft")} className="btn-cyan flex-1 rounded-xl py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40">
              <FileEdit className="h-3.5 w-3.5" />
              Save Draft
            </button>
            <button type="button" disabled={!connected || !to || !subject || !body} onClick={() => handleCompose("send")} className="btn-ultron flex-1 rounded-xl py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40">
              <Send className="h-3.5 w-3.5" />
              Queue Send
            </button>
          </div>
          {notice && <p className="text-xs text-emerald-300">{notice}</p>}
          {error && connected && <p className="text-xs text-red-300">{error}</p>}
          <p className="text-[11px] text-slate-400">
            Safety Guarantee: ULTRON never sends an email until you explicitly click Approve in the Confirmation banner.
          </p>
        </div>
      </div>
    </div>
  );
}
