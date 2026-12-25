"use client";

import { useEffect, useState } from "react";
import { Database, Plus, Search, Trash2, ShieldCheck, Edit3, Save, X } from "lucide-react";
import type { MemoryCategory, MemoryItem } from "@/lib/db/types";

const CATEGORIES: MemoryCategory[] = [
  "profile",
  "preference",
  "project",
  "fact",
  "command",
  "reminder",
  "note",
];

export function MemoryView() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<MemoryCategory>("preference");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [importance, setImportance] = useState(3);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");

  async function loadMemories(q = search) {
    const res = await fetch(`/api/memory${q ? `?search=${encodeURIComponent(q)}` : ""}`);
    const data = await res.json();
    if (data.ok) setMemories(data.memories ?? []);
  }

  useEffect(() => {
    loadMemories("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, title, content, importance }),
    });
    const data = await res.json();
    if (data.ok) {
      setTitle("");
      setContent("");
      loadMemories();
    } else {
      setError(data.error || "Could not save memory.");
    }
  }

  async function handleSaveEdit(id: string) {
    setError("");
    const res = await fetch(`/api/memory/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: editContent }),
    });
    const data = await res.json();
    if (data.ok) {
      setEditingId(null);
      loadMemories();
    } else {
      setError(data.error || "Could not update memory.");
    }
  }

  async function handleDelete(id: string) {
    await fetch(`/api/memory/${id}`, { method: "DELETE" });
    loadMemories();
  }

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Database className="h-5 w-5 text-sky-400" />
            Long-Term Neural Memory Vault
          </h2>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-400/30 rounded-full px-3 py-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            Secret Filter Active (Blocks Keys & Passwords)
          </span>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <select value={category} onChange={(e) => setCategory(e.target.value as MemoryCategory)} className="hud-input md:col-span-2 rounded-xl px-3 py-2.5 text-xs uppercase font-mono">
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Memory title (e.g. Preferred language)" required className="hud-input md:col-span-3 rounded-xl px-3.5 py-2.5 text-sm" />
          <input value={content} onChange={(e) => setContent(e.target.value)} placeholder="Detail ULTRON should remember..." required className="hud-input md:col-span-4 rounded-xl px-3.5 py-2.5 text-sm" />
          <select value={importance} onChange={(e) => setImportance(Number(e.target.value))} className="hud-input md:col-span-1 rounded-xl px-2 py-2.5 text-xs font-mono">
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>★{n}</option>
            ))}
          </select>
          <button type="submit" className="btn-ultron md:col-span-2 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5">
            <Plus className="h-4 w-4" />
            Store
          </button>
        </form>
        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-400/35 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}
      </div>

      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved memories..."
            className="hud-input flex-1 rounded-xl px-3.5 py-2 text-sm"
          />
          <button type="button" onClick={() => loadMemories(search)} className="btn-cyan rounded-xl px-4 py-2 text-xs flex items-center gap-1.5">
            <Search className="h-3.5 w-3.5" />
            Search
          </button>
        </div>

        {memories.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">
            No memories stored yet. Store preferences, ongoing projects, or ask ULTRON to remember something.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {memories.map((m) => (
              <div key={m.id} className="rounded-xl bg-black/40 border border-white/10 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/25 mr-2">
                      {m.category}
                    </span>
                    <span className="text-[10px] font-mono text-orange-300">{"★".repeat(m.importance)}</span>
                    <h4 className="text-sm font-semibold text-white mt-1">{m.title}</h4>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(m.id);
                        setEditContent(m.content);
                      }}
                      className="p-1 text-slate-400 hover:text-sky-300"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => handleDelete(m.id)} className="p-1 text-slate-400 hover:text-red-300">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {editingId === m.id ? (
                  <div className="flex gap-2">
                    <input value={editContent} onChange={(e) => setEditContent(e.target.value)} className="hud-input flex-1 rounded-lg px-2.5 py-1.5 text-xs" />
                    <button type="button" onClick={() => handleSaveEdit(m.id)} className="btn-ultron rounded-lg px-2.5 py-1 text-xs"><Save className="h-3.5 w-3.5" /></button>
                    <button type="button" onClick={() => setEditingId(null)} className="btn-cyan rounded-lg px-2 py-1 text-xs"><X className="h-3.5 w-3.5" /></button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-300 leading-relaxed">{m.content}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
