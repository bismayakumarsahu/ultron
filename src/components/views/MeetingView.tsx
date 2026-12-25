"use client";

import { useEffect, useState } from "react";
import { Video, Sparkles, ExternalLink, ShieldCheck } from "lucide-react";
import type { MeetingNote } from "@/lib/db/types";

interface MeetEvent {
  id: string;
  title: string;
  start: string;
  meetLink: string | null;
  description: string | null;
}

export function MeetingView() {
  const [events, setEvents] = useState<MeetEvent[]>([]);
  const [notes, setNotes] = useState<MeetingNote[]>([]);
  const [title, setTitle] = useState("");
  const [meetLink, setMeetLink] = useState("");
  const [prepNotes, setPrepNotes] = useState("");
  const [transcript, setTranscript] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadMeetings() {
    const res = await fetch("/api/google/meet");
    const data = await res.json();
    if (data.ok) {
      setEvents(data.upcomingMeetEvents ?? []);
      setNotes(data.notes ?? []);
    }
  }

  useEffect(() => {
    loadMeetings();
  }, []);

  async function saveAndSummarize(summarize: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/google/meet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          meet_link: meetLink || null,
          prep_notes: prepNotes || null,
          transcript: transcript || null,
          consent_confirmed: consent,
          summarize,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setNotice(summarize ? "Meeting note saved & summarized." : "Meeting note saved.");
        setTitle("");
        setMeetLink("");
        setPrepNotes("");
        setTranscript("");
        loadMeetings();
      } else {
        setError(data.error || "Could not save note.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-5">
        <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-3">
          <Video className="h-5 w-5 text-sky-400" />
          Upcoming Google Meet Links
        </h2>
        {events.length === 0 ? (
          <p className="text-xs text-slate-400">
            No upcoming Google Calendar events with Meet links detected (connect Google OAuth in Settings to auto-sync).
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {events.map((ev) => (
              <div key={ev.id} className="rounded-xl bg-black/40 border border-white/10 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">{ev.title}</div>
                  <div className="text-xs font-mono text-sky-300">{new Date(ev.start).toLocaleString()}</div>
                </div>
                {ev.meetLink && (
                  <a href={ev.meetLink} target="_blank" rel="noreferrer" className="btn-cyan rounded-lg px-3 py-1.5 text-xs flex items-center gap-1">
                    Join <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">Prepare Notes & Summarize Consented Transcript</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Meeting title" className="hud-input rounded-xl px-3.5 py-2.5 text-sm" />
          <input value={meetLink} onChange={(e) => setMeetLink(e.target.value)} placeholder="Google Meet link (optional)" className="hud-input rounded-xl px-3.5 py-2.5 text-sm" />
        </div>
        <textarea value={prepNotes} onChange={(e) => setPrepNotes(e.target.value)} rows={3} placeholder="Agenda / preparation notes..." className="hud-input w-full rounded-xl px-3.5 py-2.5 text-sm resize-none" />
        <textarea value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={5} placeholder="Paste meeting transcript (only with participant consent)..." className="hud-input w-full rounded-xl px-3.5 py-2.5 text-sm resize-none" />
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="accent-orange-500" />
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          I confirm I have appropriate access and participant consent for any transcript stored here.
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!title || busy} onClick={() => saveAndSummarize(false)} className="btn-cyan rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-40">
            Save Notes
          </button>
          <button type="button" disabled={!title || busy} onClick={() => saveAndSummarize(true)} className="btn-ultron rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40">
            <Sparkles className="h-3.5 w-3.5" />
            {busy ? "Analyzing..." : "Save & AI Summarize"}
          </button>
        </div>
        {error && <p className="text-xs text-red-300">{error}</p>}
        {notice && <p className="text-xs text-emerald-300">{notice}</p>}
      </div>

      {notes.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {notes.map((n) => (
            <div key={n.id} className="glass-panel rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-white">{n.title}</h4>
                <span className="text-[10px] font-mono text-slate-400">{new Date(n.updated_at).toLocaleDateString()}</span>
              </div>
              {n.summary && <p className="text-xs text-slate-200 leading-relaxed">{n.summary}</p>}
              {n.action_items?.length > 0 && (
                <ul className="list-disc list-inside text-xs text-sky-300 space-y-0.5">
                  {n.action_items.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
