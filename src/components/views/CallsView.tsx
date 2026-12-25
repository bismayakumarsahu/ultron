"use client";

import { useCallback, useEffect, useState } from "react";
import { PhoneMissed, AlertTriangle, RefreshCw } from "lucide-react";
import type { CallEvent } from "@/lib/db/types";

export function CallsView() {
  const [events, setEvents] = useState<CallEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/calls");
      const data = await res.json();
      if (data.ok) setEvents(data.events ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white tracking-wide">Phone Assistant & Missed Calls</h2>
          <p className="text-xs text-slate-400 mt-1">
            Consented missed-call logs, voicemail transcripts, and honest Android/carrier call-forwarding setup.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-black/40 px-3 py-2 text-xs text-sky-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Transparent Platform Limitation Notice */}
      <div className="rounded-2xl border border-orange-400/30 bg-orange-500/10 p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-orange-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Android CallScreeningService Limitation & Supported Greeting Setup
        </div>
        <p className="text-xs text-slate-200 leading-relaxed">
          Android does <strong>not</strong> allow <code>CallScreeningService</code> to answer ordinary SIM calls or play
          custom audio greetings into the caller&apos;s ear. ULTRON never secretly records calls.
        </p>
        <div className="rounded-xl bg-black/45 p-3 text-xs text-sky-100 font-mono space-y-1">
          <div className="text-orange-300 font-semibold">Desired Greeting Script:</div>
          <div>
            &quot;Hello, Bismaya is currently busy and cannot answer your call right now. Please leave your message,
            and I will make sure he receives it. Thank you.&quot;
          </div>
          <div className="text-slate-400 pt-2">
            Carrier conditional forwarding codes (India — verify with your operator):
            <br />• Busy: <code>*67*&lt;voicemail-number&gt;#</code>
            <br />• Unanswered: <code>*61*&lt;voicemail-number&gt;#</code>
            <br />• Unreachable: <code>*62*&lt;voicemail-number&gt;#</code>
            <br />• Cancel all: <code>##002#</code>
          </div>
        </div>
      </div>

      {/* Logged Missed Calls */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-slate-400">
          <PhoneMissed className="h-3.5 w-3.5 text-sky-400" />
          Logged Missed Calls & Voicemails
        </div>
        {events.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-black/30 p-6 text-center text-xs text-slate-400">
            No missed-call or voicemail events logged yet. Enable consented logging in the ULTRON Android app.
          </div>
        ) : (
          events.map((ev) => (
            <div
              key={ev.id}
              className="rounded-2xl border border-sky-400/20 bg-[#071120]/85 p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-white">
                  {ev.caller_name || ev.caller_number}
                </div>
                <span className="rounded-full bg-sky-500/15 border border-sky-400/30 px-2.5 py-0.5 text-[10px] font-mono uppercase text-sky-300">
                  {ev.call_type}
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                {ev.caller_number} • {ev.source.replace("_", " ")} • {new Date(ev.created_at).toLocaleString()}
              </div>
              {ev.voicemail_transcript && (
                <p className="text-xs text-slate-200 bg-black/40 rounded-xl p-2.5 mt-2">
                  {ev.voicemail_transcript}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
