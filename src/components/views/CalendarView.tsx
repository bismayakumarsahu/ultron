"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Video, Plus, Trash2, RefreshCw } from "lucide-react";
import type { CalendarEventDTO } from "@/lib/integrations/calendar";

export function CalendarView({
  onPendingChange,
  onNavigateSettings,
}: {
  onPendingChange: () => void;
  onNavigateSettings: () => void;
}) {
  const [events, setEvents] = useState<CalendarEventDTO[]>([]);
  const [connected, setConnected] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [attendee, setAttendee] = useState("");
  const [addMeet, setAddMeet] = useState(true);

  async function loadEvents() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/google/calendar?days=14");
      const data = await res.json();
      setConnected(Boolean(data.connected));
      setEvents(data.events ?? []);
      if (!data.ok && data.error) setError(data.error);
    } catch {
      setError("Failed to fetch Google Calendar.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvents();
  }, []);

  async function handleQueueEvent(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    const res = await fetch("/api/google/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        start_iso: new Date(start).toISOString(),
        end_iso: new Date(end).toISOString(),
        attendees: attendee.trim() ? [attendee.trim()] : undefined,
        add_meet_link: addMeet,
      }),
    });
    const data = await res.json();
    if (data.ok) {
      setTitle("");
      setStart("");
      setEnd("");
      setAttendee("");
      setNotice(data.message || "Queued for owner confirmation.");
      onPendingChange();
    } else {
      setError(data.error || "Could not queue calendar event.");
    }
  }

  async function handleQueueDelete(ev: CalendarEventDTO) {
    await fetch(`/api/google/calendar?id=${encodeURIComponent(ev.id)}&title=${encodeURIComponent(ev.title)}`, {
      method: "DELETE",
    });
    setNotice(`Queued deletion of "${ev.title}" for confirmation above.`);
    onPendingChange();
  }

  return (
    <div className="space-y-5">
      {!connected && (
        <div className="glass-panel-hot rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-orange-300">Google Calendar Not Connected</h3>
            <p className="text-xs text-slate-300 mt-1">{error || "Authorize Google OAuth 2.0 in System Settings to view and schedule real events."}</p>
          </div>
          <button type="button" onClick={onNavigateSettings} className="btn-ultron rounded-xl px-4 py-2 text-xs font-semibold shrink-0">
            Connect Google Account
          </button>
        </div>
      )}

      <div className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-orange-400" />
            Schedule Event (Confirmation-Gated)
          </h2>
          <button type="button" onClick={loadEvents} className="btn-cyan rounded-lg px-3 py-1.5 text-xs flex items-center gap-1">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
        <form onSubmit={handleQueueEvent} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Meeting title" required className="hud-input md:col-span-3 rounded-xl px-3.5 py-2.5 text-sm" />
          <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required className="hud-input md:col-span-3 rounded-xl px-2.5 py-2.5 text-xs" />
          <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required className="hud-input md:col-span-3 rounded-xl px-2.5 py-2.5 text-xs" />
          <input type="email" value={attendee} onChange={(e) => setAttendee(e.target.value)} placeholder="Attendee email (optional)" className="hud-input md:col-span-3 rounded-xl px-3 py-2.5 text-xs" />
          <label className="md:col-span-9 flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={addMeet} onChange={(e) => setAddMeet(e.target.checked)} className="accent-orange-500" />
            Automatically attach a Google Meet video link
          </label>
          <button type="submit" disabled={!connected} className="btn-ultron md:col-span-3 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40">
            <Plus className="h-4 w-4" />
            Queue Event
          </button>
        </form>
        {notice && <p className="text-xs text-emerald-300 mt-2">{notice}</p>}
      </div>

      <div className="glass-panel rounded-2xl p-5">
        <h3 className="text-sm font-mono text-sky-300 mb-3">UPCOMING EVENTS — NEXT 14 DAYS</h3>
        {loading ? (
          <p className="text-xs text-slate-400 py-8 text-center">Querying Google Calendar...</p>
        ) : events.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">
            {connected ? "No upcoming events in the next 14 days." : "Connect Google Workspace to sync events."}
          </p>
        ) : (
          <div className="space-y-3">
            {events.map((ev) => (
              <div key={ev.id} className="rounded-xl bg-black/40 border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">{ev.title}</div>
                  <div className="text-xs font-mono text-sky-300 mt-0.5">
                    {new Date(ev.start).toLocaleString()} — {new Date(ev.end).toLocaleTimeString()}
                  </div>
                  {ev.description && <p className="text-xs text-slate-400 mt-1 line-clamp-2">{ev.description}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {ev.meetLink && (
                    <a href={ev.meetLink} target="_blank" rel="noreferrer" className="btn-cyan rounded-lg px-3 py-1.5 text-xs flex items-center gap-1.5">
                      <Video className="h-3.5 w-3.5" />
                      Join Meet
                    </a>
                  )}
                  <button type="button" onClick={() => handleQueueDelete(ev)} className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/20">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
