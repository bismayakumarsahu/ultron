"use client";

import { useEffect, useState } from "react";
import { Settings, Save, Laptop, Link2, Unlink, ShieldCheck, Activity } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import type { IntegrationStatus, UserSettings } from "@/lib/db/types";

interface VoiceOption {
  id: string;
  name: string;
  accent?: string;
}

export function SettingsView({
  settings,
  integrations,
  googleEmail,
  storageMode,
  onSettingsUpdated,
}: {
  settings: UserSettings | null;
  integrations: IntegrationStatus[];
  googleEmail: string | null;
  storageMode: string;
  onSettingsUpdated: () => void;
}) {
  const [form, setForm] = useState<Partial<UserSettings>>({});
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [laptopStatus, setLaptopStatus] = useState<string>("");

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  useEffect(() => {
    fetch("/api/voice/voices")
      .then((r) => r.json())
      .then((d) => {
        if (d.ok && d.voices) setVoices(d.voices);
      })
      .catch(() => {});
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice("");
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        owner_name: form.owner_name,
        language: form.language,
        voice_id: form.voice_id,
        voice_provider: form.voice_provider,
        auto_speak: form.auto_speak,
        wake_phrase_enabled: form.wake_phrase_enabled,
        wake_phrase: form.wake_phrase,
        sarcasm_level: form.sarcasm_level,
        response_style: form.response_style,
        timezone: form.timezone,
        laptop_control_enabled: form.laptop_control_enabled,
      }),
    });
    setSaving(false);
    if (res.ok) {
      setNotice("Settings saved persistently.");
      onSettingsUpdated();
    } else {
      setNotice("Failed to save settings.");
    }
  }

  async function handleDisconnectGoogle() {
    await fetch("/api/auth/google/disconnect", { method: "POST" });
    onSettingsUpdated();
  }

  async function runLaptopAction(action: string, target?: string) {
    setLaptopStatus("Running allowlisted action...");
    const res = await fetch("/api/actions/laptop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, target }),
    });
    const data = await res.json();
    if (data.data) {
      setLaptopStatus(`${data.message} — ${JSON.stringify(data.data)}`);
    } else {
      setLaptopStatus(data.message || data.error || "Action finished.");
    }
  }

  return (
    <div className="space-y-5">
      {/* Assistant Preferences */}
      <form onSubmit={handleSave} className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Settings className="h-5 w-5 text-orange-400" />
            ULTRON System Configuration
          </h2>
          <span className="text-[11px] font-mono text-sky-300">
            Storage: {storageMode.toUpperCase()}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-[11px] font-mono text-slate-400 uppercase block mb-1">Owner Name</label>
            <input value={form.owner_name || ""} onChange={(e) => setForm({ ...form, owner_name: e.target.value })} className="hud-input w-full rounded-xl px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-[11px] font-mono text-slate-400 uppercase block mb-1">Language</label>
            <select value={form.language || "en-IN"} onChange={(e) => setForm({ ...form, language: e.target.value as UserSettings["language"] })} className="hud-input w-full rounded-xl px-3 py-2 text-sm">
              <option value="en-IN">English (India)</option>
              <option value="en-US">English (US)</option>
              <option value="hi-IN">Hindi (हिन्दी)</option>
              <option value="auto">Auto (English / Hindi)</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-mono text-slate-400 uppercase block mb-1">Timezone</label>
            <input value={form.timezone || "Asia/Kolkata"} onChange={(e) => setForm({ ...form, timezone: e.target.value })} className="hud-input w-full rounded-xl px-3 py-2 text-sm font-mono" />
          </div>
          <div>
            <label className="text-[11px] font-mono text-slate-400 uppercase block mb-1">Voice Selection</label>
            <select value={form.voice_id || ""} onChange={(e) => setForm({ ...form, voice_id: e.target.value })} className="hud-input w-full rounded-xl px-3 py-2 text-sm">
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} {v.accent ? `(${v.accent})` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-mono text-slate-400 uppercase block mb-1">Personality Wit / Sarcasm</label>
            <select value={form.sarcasm_level || "balanced"} onChange={(e) => setForm({ ...form, sarcasm_level: e.target.value as UserSettings["sarcasm_level"] })} className="hud-input w-full rounded-xl px-3 py-2 text-sm">
              <option value="minimal">Minimal (Executive)</option>
              <option value="balanced">Balanced (Ultron Classic)</option>
              <option value="high">High (Razor Sharp)</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-mono text-slate-400 uppercase block mb-1">Response Style</label>
            <select value={form.response_style || "concise"} onChange={(e) => setForm({ ...form, response_style: e.target.value as UserSettings["response_style"] })} className="hud-input w-full rounded-xl px-3 py-2 text-sm">
              <option value="concise">Concise (Voice-first)</option>
              <option value="detailed">Detailed (Analytical)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="flex items-center gap-2 text-xs text-slate-200">
            <input type="checkbox" checked={Boolean(form.auto_speak)} onChange={(e) => setForm({ ...form, auto_speak: e.target.checked })} className="accent-orange-500" />
            Auto-play voice responses
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-200">
            <input type="checkbox" checked={Boolean(form.wake_phrase_enabled)} onChange={(e) => setForm({ ...form, wake_phrase_enabled: e.target.checked })} className="accent-orange-500" />
            Enable wake phrase (&ldquo;Hey Ultron&rdquo;)
          </label>
        </div>

        <div className="flex items-center gap-3">
          <button type="submit" disabled={saving} className="btn-ultron rounded-xl px-5 py-2.5 text-xs font-semibold flex items-center gap-1.5">
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save Configuration"}
          </button>
          {notice && <span className="text-xs text-emerald-300">{notice}</span>}
        </div>
      </form>

      {/* Google OAuth 2.0 Connection */}
      <div className="glass-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Link2 className="h-4 w-4 text-sky-400" />
            Google Workspace OAuth 2.0 (Calendar, Gmail, Meet, YouTube)
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            {googleEmail
              ? `Authorized account: ${googleEmail} (tokens encrypted with AES-256-GCM)`
              : "Connect your Google account after adding GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local."}
          </p>
        </div>
        {googleEmail ? (
          <button type="button" onClick={handleDisconnectGoogle} className="rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-2 text-xs font-semibold text-red-200 flex items-center gap-1.5 shrink-0">
            <Unlink className="h-3.5 w-3.5" />
            Disconnect
          </button>
        ) : (
          <a href="/api/auth/google" className="btn-ultron rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-1.5 shrink-0">
            <Link2 className="h-3.5 w-3.5" />
            Connect Google Account
          </a>
        )}
      </div>

      {/* Integration Diagnostics */}
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Activity className="h-4 w-4 text-orange-400" />
          Live Integration Diagnostics
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {integrations.map((item) => (
            <div key={item.id} className="rounded-xl bg-black/40 border border-white/10 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">{item.label}</span>
                <StatusBadge ok={item.connected} label={item.connected ? "ONLINE" : "SETUP NEEDED"} />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">{item.detail}</p>
              {!item.connected && item.requiredEnv.length > 0 && (
                <div className="mt-1.5 text-[10px] font-mono text-sky-300">
                  Env: {item.requiredEnv.join(", ")}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Allowlisted Laptop Controls */}
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Laptop className="h-4 w-4 text-sky-400" />
            Approved Laptop Controls (Allowlist Only)
          </h3>
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" /> No Arbitrary Shell Execution
          </span>
        </div>
        <p className="text-xs text-slate-400">
          Requires <code className="text-sky-300">ENABLE_LOCAL_LAPTOP_BRIDGE=true</code> when running locally on Windows.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => runLaptopAction("system_status")} className="btn-cyan rounded-lg px-3 py-1.5 text-xs">System Status</button>
          <button type="button" onClick={() => runLaptopAction("open_app", "notepad")} className="btn-cyan rounded-lg px-3 py-1.5 text-xs">Open Notepad</button>
          <button type="button" onClick={() => runLaptopAction("open_app", "calculator")} className="btn-cyan rounded-lg px-3 py-1.5 text-xs">Open Calculator</button>
          <button type="button" onClick={() => runLaptopAction("open_app", "vscode")} className="btn-cyan rounded-lg px-3 py-1.5 text-xs">Open VS Code</button>
        </div>
        {laptopStatus && (
          <pre className="rounded-xl bg-black/50 border border-white/10 p-3 text-[11px] font-mono text-sky-200 whitespace-pre-wrap break-words">
            {laptopStatus}
          </pre>
        )}
      </div>
    </div>
  );
}
