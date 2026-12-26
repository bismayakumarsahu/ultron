"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Laptop,
  Smartphone,
  Plus,
  RefreshCw,
  ShieldAlert,
  Lock,
  Terminal,
  Trash2,
  Bell,
} from "lucide-react";
import type { DeviceCommand, DevicePlatform, DeviceRecord } from "@/lib/db/types";

interface Props {
  onPendingChange: () => void;
}

interface PairingInfo {
  code: string;
  platform: DevicePlatform;
  expires_at: string;
}

export function DevicesView({ onPendingChange }: Props) {
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [commands, setCommands] = useState<DeviceCommand[]>([]);
  const [loading, setLoading] = useState(true);
  const [pairing, setPairing] = useState<PairingInfo | null>(null);
  const [pairPlatform, setPairPlatform] = useState<DevicePlatform>("android");
  const [pairName, setPairName] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/devices");
      const data = await res.json();
      if (data.ok) {
        setDevices(data.devices ?? []);
        setCommands(data.recentCommands ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function initPairing() {
    setMessage("");
    const res = await fetch("/api/devices/pair/init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        platform: pairPlatform,
        deviceName: pairName.trim() || undefined,
        ttlMinutes: 5,
      }),
    });
    const data = await res.json();
    if (data.ok) {
      setPairing(data.pairing);
      setMessage(`Pairing code ready for ${pairPlatform.toUpperCase()} (expires in 5 min).`);
    } else {
      setMessage(data.error || "Could not generate pairing code.");
    }
  }

  async function revoke(device: DeviceRecord) {
    const res = await fetch(`/api/devices/${encodeURIComponent(device.id)}/revoke`, {
      method: "POST",
    });
    const data = await res.json();
    setMessage(data.ok ? `Revoked access for ${device.name}.` : data.error || "Revoke failed.");
    load();
  }

  async function dispatch(
    device: DeviceRecord,
    actionType: string,
    summary: string,
    payload: Record<string, unknown> = {}
  ) {
    const res = await fetch("/api/devices/commands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetDeviceId: device.id,
        actionType,
        summary,
        payload,
      }),
    });
    const data = await res.json();
    if (data.status === "confirmation_required") {
      setMessage(`Level 3 action queued for approval: ${summary}`);
      onPendingChange();
    } else if (data.ok) {
      setMessage(`Dispatched: ${summary}`);
    } else {
      setMessage(data.error || "Command blocked or failed.");
    }
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white tracking-wide">Device Manager & Control Bridge</h2>
          <p className="text-xs text-slate-400 mt-1">
            Pair Android & Windows companions with expiring tokens, remote command queues, and instant revocation.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-black/40 px-3 py-2 text-xs text-sky-200 hover:border-sky-400/50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {message && (
        <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-100">
          {message}
        </div>
      )}

      {/* Pair New Device */}
      <div className="rounded-2xl border border-orange-400/25 bg-[#071120]/90 p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Plus className="h-4 w-4 text-orange-400" />
          Pair New Device
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={pairPlatform}
            onChange={(e) => setPairPlatform(e.target.value as DevicePlatform)}
            className="rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white"
          >
            <option value="android">Android (Realme 12+)</option>
            <option value="windows">Windows Laptop (ASUS TUF A15)</option>
          </select>
          <input
            value={pairName}
            onChange={(e) => setPairName(e.target.value)}
            placeholder="Optional label (e.g. My Realme 12+)"
            className="rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={initPairing}
            className="rounded-xl bg-orange-500/90 hover:bg-orange-500 px-4 py-2 text-xs font-semibold text-white"
          >
            Generate 6-Digit Code
          </button>
        </div>

        {pairing && (
          <div className="rounded-xl border border-orange-400/40 bg-black/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-orange-300 uppercase">One-Time Pairing Code</div>
                <div className="text-3xl font-mono font-bold tracking-[0.35em] text-white mt-1">
                  {pairing.code}
                </div>
              </div>
              <div className="text-right text-xs text-slate-400">
                <div>Platform: <span className="text-sky-300 uppercase">{pairing.platform}</span></div>
                <div>Expires: {new Date(pairing.expires_at).toLocaleTimeString()}</div>
              </div>
            </div>
            {pairing.platform === "windows" ? (
              <div className="rounded-lg bg-black/70 border border-sky-400/20 p-3 text-[11px] font-mono text-sky-200 space-y-2.5">
                <div className="text-slate-400">
                  Windows Laptop Commands (run in PowerShell inside <span className="text-slate-200">d:\ultron</span>):
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] text-orange-300 uppercase">1. Pair Once</div>
                  <div className="flex items-start justify-between gap-2 rounded-md bg-black/60 border border-white/10 p-2">
                    <code className="break-all">
                      node scripts/windows-agent.mjs --pair {pairing.code} --url {typeof window !== "undefined" ? window.location.origin : "https://ultron-nzzq.onrender.com"} --name &quot;{pairName.trim() || "My Windows PC"}&quot;
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        const url = typeof window !== "undefined" ? window.location.origin : "https://ultron-nzzq.onrender.com";
                        navigator.clipboard?.writeText(
                          `node scripts/windows-agent.mjs --pair ${pairing.code} --url ${url} --name "${pairName.trim() || "My Windows PC"}"`
                        );
                        setMessage("Copied pair command to clipboard.");
                      }}
                      className="shrink-0 rounded border border-sky-400/30 px-2 py-0.5 text-[10px] text-sky-300 hover:bg-sky-500/20"
                    >
                      Copy
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] text-orange-300 uppercase">2. Start Agent</div>
                  <div className="flex items-center justify-between gap-2 rounded-md bg-black/60 border border-white/10 p-2">
                    <code className="break-all">node scripts/windows-agent.mjs</code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText("node scripts/windows-agent.mjs");
                        setMessage("Copied start command to clipboard.");
                      }}
                      className="shrink-0 rounded border border-sky-400/30 px-2 py-0.5 text-[10px] text-sky-300 hover:bg-sky-500/20"
                    >
                      Copy
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] text-orange-300 uppercase">3. Auto-Start at Windows Login (Optional)</div>
                  <div className="flex items-center justify-between gap-2 rounded-md bg-black/60 border border-white/10 p-2">
                    <code className="break-all">powershell -ExecutionPolicy Bypass -File scripts/setup-windows-autostart.ps1</code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(
                          "powershell -ExecutionPolicy Bypass -File scripts/setup-windows-autostart.ps1"
                        );
                        setMessage("Copied auto-start command to clipboard.");
                      }}
                      className="shrink-0 rounded border border-sky-400/30 px-2 py-0.5 text-[10px] text-sky-300 hover:bg-sky-500/20"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg bg-black/70 border border-sky-400/20 p-3 text-[11px] font-mono text-sky-200 space-y-1.5">
                <div className="text-orange-300 uppercase text-[10px]">Android Phone Pairing Steps</div>
                <ol className="list-decimal list-inside space-y-1 text-slate-300 font-sans">
                  <li>Open the <strong className="text-white">ULTRON Android app</strong> on your phone.</li>
                  <li>
                    Set Server URL to{" "}
                    <code className="text-sky-300 font-mono">
                      {typeof window !== "undefined" ? window.location.origin : "https://ultron-nzzq.onrender.com"}
                    </code>
                  </li>
                  <li>
                    Enter pairing code <strong className="text-white font-mono">{pairing.code}</strong> and tap{" "}
                    <strong className="text-white">Pair Device</strong>.
                  </li>
                </ol>
                <div className="text-[10px] text-slate-400 pt-1">
                  No laptop bridge or PowerShell commands are needed for Android phones.
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Paired Devices List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {devices.length === 0 && (
          <div className="col-span-full rounded-2xl border border-white/10 bg-black/30 p-6 text-center text-xs text-slate-400">
            No devices paired yet. Generate a 6-digit code above to connect your Realme 12+ or ASUS TUF A15.
          </div>
        )}
        {devices.map((d) => {
          const isOnline = d.status === "online";
          const isRevoked = d.status === "revoked";
          return (
            <div
              key={d.id}
              className="rounded-2xl border border-sky-400/20 bg-[#071120]/85 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  {d.platform === "windows" ? (
                    <Laptop className="h-5 w-5 text-sky-400" />
                  ) : (
                    <Smartphone className="h-5 w-5 text-orange-400" />
                  )}
                  <div>
                    <div className="text-sm font-semibold text-white">{d.name}</div>
                    <div className="text-[11px] font-mono text-slate-400 uppercase">
                      {d.platform} {d.model ? `• ${d.model}` : ""}
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono uppercase ${
                    isRevoked
                      ? "bg-red-500/20 text-red-300 border border-red-500/30"
                      : isOnline
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                        : "bg-slate-500/20 text-slate-300 border border-slate-500/30"
                  }`}
                >
                  {d.status}
                </span>
              </div>

              {d.telemetry && (
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono text-slate-300 bg-black/40 rounded-xl p-2.5">
                  <div>BAT: {d.telemetry.battery_percent ?? "—"}%</div>
                  <div>RAM: {d.telemetry.memory_percent ?? "—"}%</div>
                  <div>NET: {d.telemetry.network_type ?? "—"}</div>
                </div>
              )}

              {!isRevoked && (
                <div className="flex flex-wrap gap-2">
                  {d.platform === "windows" && (
                    <>
                      <button
                        type="button"
                        onClick={() => dispatch(d, "lock_screen", `Lock ${d.name}`)}
                        className="flex items-center gap-1 rounded-lg border border-sky-400/25 bg-black/40 px-2.5 py-1.5 text-[11px] text-sky-200 hover:border-sky-400/50"
                      >
                        <Lock className="h-3 w-3" /> Lock PC
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          dispatch(d, "open_app", `Open VS Code on ${d.name}`, { target: "vscode" })
                        }
                        className="flex items-center gap-1 rounded-lg border border-sky-400/25 bg-black/40 px-2.5 py-1.5 text-[11px] text-sky-200 hover:border-sky-400/50"
                      >
                        <Terminal className="h-3 w-3" /> VS Code
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          dispatch(d, "restart_device", `Restart ${d.name}`)
                        }
                        className="flex items-center gap-1 rounded-lg border border-orange-400/35 bg-orange-500/10 px-2.5 py-1.5 text-[11px] text-orange-200 hover:border-orange-400/60"
                      >
                        <ShieldAlert className="h-3 w-3" /> Restart (Confirm)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          dispatch(d, "shutdown_device", `Shut down ${d.name}`)
                        }
                        className="flex items-center gap-1 rounded-lg border border-red-400/35 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200 hover:border-red-400/60"
                      >
                        <ShieldAlert className="h-3 w-3" /> Shut Down (Confirm)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          dispatch(d, "sleep_device", `Sleep ${d.name}`)
                        }
                        className="flex items-center gap-1 rounded-lg border border-orange-400/30 bg-orange-500/10 px-2.5 py-1.5 text-[11px] text-orange-200 hover:border-orange-400/60"
                      >
                        Sleep (Confirm)
                      </button>
                    </>
                  )}
                  {d.platform === "android" && (
                    <button
                      type="button"
                      onClick={() => dispatch(d, "find_phone_ring", `Ring ${d.name}`)}
                      className="flex items-center gap-1 rounded-lg border border-sky-400/25 bg-black/40 px-2.5 py-1.5 text-[11px] text-sky-200 hover:border-sky-400/50"
                    >
                      <Bell className="h-3 w-3" /> Find Phone
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => revoke(d)}
                    className="ml-auto flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300 hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3 w-3" /> Revoke
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Recent Command Queue */}
      <div className="rounded-2xl border border-white/10 bg-[#071120]/80 p-4 space-y-3">
        <div className="text-xs font-mono uppercase tracking-widest text-slate-400">
          Command Queue & Execution History
        </div>
        {commands.length === 0 ? (
          <div className="text-xs text-slate-500">No remote commands queued yet.</div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {commands.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-black/35 px-3 py-2 text-xs"
              >
                <div>
                  <span className="text-white font-medium">{c.summary}</span>
                  <div className="text-[10px] font-mono text-slate-500">
                    L{c.permission_level} • {c.action_type} • {new Date(c.created_at).toLocaleString()}
                  </div>
                </div>
                <span className="rounded-full border border-sky-400/25 px-2 py-0.5 text-[10px] font-mono uppercase text-sky-300">
                  {c.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
