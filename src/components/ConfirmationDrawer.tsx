"use client";

import { ShieldAlert, Check, X } from "lucide-react";
import type { PendingAction } from "@/lib/db/types";

interface ConfirmationDrawerProps {
  pending: PendingAction[];
  busyId: string | null;
  onDecision: (id: string, decision: "approve" | "reject") => void;
}

export function ConfirmationDrawer({
  pending,
  busyId,
  onDecision,
}: ConfirmationDrawerProps) {
  if (!pending.length) return null;

  return (
    <div className="glass-panel-hot rounded-2xl p-4 mb-5 border border-orange-500/45">
      <div className="flex items-center gap-2 text-orange-300 font-semibold text-sm mb-3">
        <ShieldAlert className="h-4 w-4 text-orange-400" />
        <span>Confirmation Required ({pending.length}) — Human-in-the-Loop Safety Gate</span>
      </div>
      <div className="space-y-2.5">
        {pending.map((item) => (
          <div
            key={item.id}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-black/45 border border-white/10 p-3"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase tracking-widest font-mono px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30">
                  {item.action_type}
                </span>
                <span className="text-sm text-slate-100 font-medium">{item.summary}</span>
              </div>
              {item.payload && (
                <pre className="mt-1.5 text-[11px] text-slate-400 font-mono whitespace-pre-wrap break-words max-h-24 overflow-y-auto">
                  {JSON.stringify(item.payload, null, 2)}
                </pre>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => onDecision(item.id, "reject")}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border border-slate-600/60 bg-slate-800/70 text-slate-200 hover:bg-slate-700/80 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
                Reject
              </button>
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => onDecision(item.id, "approve")}
                className="btn-ultron inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {busyId === item.id ? "Executing..." : "Approve"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
