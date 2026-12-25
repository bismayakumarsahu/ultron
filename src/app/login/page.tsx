"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, ArrowRight } from "lucide-react";
import { UltronCore } from "@/components/UltronCore";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Access denied.");
      } else {
        router.push("/");
        router.refresh();
      }
    } catch {
      setError("Network error while verifying credentials.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative z-10 min-h-screen flex items-center justify-center p-4">
      <div className="glass-panel w-full max-w-md rounded-3xl p-8 text-center">
        <div className="flex justify-center mb-4">
          <UltronCore state={loading ? "thinking" : error ? "error" : "idle"} size="md" label="IDENTITY REQUIRED" />
        </div>
        <h1 className="text-3xl font-bold tracking-[0.22em] text-white">ULTRON</h1>
        <p className="text-sm text-slate-400 mt-1 mb-6">
          Personal AI Operating System — Authorized Access Only
        </p>

        <form onSubmit={handleSubmit} className="space-y-4 text-left">
          <div>
            <label className="block text-xs font-mono uppercase tracking-widest text-sky-300 mb-1.5">
              Owner Passcode
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter ULTRON_OWNER_PASSWORD"
                required
                className="hud-input w-full rounded-xl pl-10 pr-4 py-3 text-sm"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/35 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-ultron w-full rounded-xl py-3 font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? "Verifying..." : "Unlock Command Center"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </main>
  );
}
