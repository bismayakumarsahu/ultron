"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";

interface Rule {
  action: string;
  level: 1 | 2 | 3 | 4;
  label: string;
  description: string;
  targetPlatforms: string[];
}

const LEVEL_STYLES: Record<number, { label: string; cls: string }> = {
  1: { label: "LEVEL 1 – SAFE", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  2: { label: "LEVEL 2 – NORMAL", cls: "bg-sky-500/15 text-sky-300 border-sky-400/30" },
  3: { label: "LEVEL 3 – CONFIRM", cls: "bg-orange-500/15 text-orange-300 border-orange-400/35" },
  4: { label: "LEVEL 4 – BLOCKED", cls: "bg-red-500/15 text-red-300 border-red-500/35" },
};

export function SecurityView() {
  const [rules, setRules] = useState<Rule[]>([]);

  useEffect(() => {
    fetch("/api/devices")
      .then((r) => r.json())
      .then((d) => {
        if (d.ok && Array.isArray(d.permissionRules)) setRules(d.permissionRules);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-white tracking-wide flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-orange-400" />
          Security & Permission Matrix
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Enforced fail-closed on server and companion devices. Any unregistered or unsafe command (arbitrary shell,
          hidden camera/mic, credential extraction, disabling security software) is permanently Level 4 Blocked.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {rules.map((r) => {
          const st = LEVEL_STYLES[r.level] ?? LEVEL_STYLES[4];
          return (
            <div
              key={r.action}
              className="rounded-2xl border border-white/10 bg-[#071120]/85 p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-white">{r.label}</div>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-mono ${st.cls}`}>
                  {st.label}
                </span>
              </div>
              <p className="text-xs text-slate-300">{r.description}</p>
              <div className="text-[10px] font-mono text-slate-500">
                Action: {r.action} • Targets: {r.targetPlatforms.join(", ")}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
