"use client";

import { useEffect, useState } from "react";
import { Plus, CheckCircle2, Circle, Trash2, Clock } from "lucide-react";
import type { TaskItem, TaskPriority } from "@/lib/db/types";

export function TasksView() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [category, setCategory] = useState("general");
  const [dueAt, setDueAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadTasks() {
    setLoading(true);
    try {
      const res = await fetch("/api/tasks");
      const data = await res.json();
      if (data.ok) setTasks(data.tasks ?? []);
      else setError(data.error || "Could not load tasks.");
    } catch {
      setError("Network error.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTasks();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        description: description.trim() || null,
        priority,
        category,
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
        reminder_at: dueAt ? new Date(dueAt).toISOString() : null,
      }),
    });
    const data = await res.json();
    if (data.ok) {
      setTitle("");
      setDescription("");
      setDueAt("");
      loadTasks();
    } else {
      setError(data.error || "Failed to add task.");
    }
  }

  async function toggleStatus(task: TaskItem) {
    const nextStatus = task.status === "completed" ? "pending" : "completed";
    await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    loadTasks();
  }

  async function removeTask(id: string) {
    await fetch(`/api/tasks/${id}`, { method: "DELETE" });
    loadTasks();
  }

  const priorityColors: Record<TaskPriority, string> = {
    critical: "bg-red-500/20 text-red-300 border-red-400/40",
    high: "bg-orange-500/20 text-orange-300 border-orange-400/40",
    medium: "bg-sky-500/15 text-sky-300 border-sky-400/30",
    low: "bg-slate-700/40 text-slate-300 border-slate-600/40",
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-5">
        <h2 className="text-lg font-bold text-white mb-4">Tasks & Reminders Manager</h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task or reminder title (e.g. Study system design)"
            required
            className="hud-input md:col-span-4 rounded-xl px-3.5 py-2.5 text-sm"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional notes"
            className="hud-input md:col-span-3 rounded-xl px-3.5 py-2.5 text-sm"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="hud-input md:col-span-1 rounded-xl px-2 py-2.5 text-xs"
          >
            <option value="low">Low</option>
            <option value="medium">Med</option>
            <option value="high">High</option>
            <option value="critical">Crit</option>
          </select>
          <input
            type="datetime-local"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            className="hud-input md:col-span-2 rounded-xl px-2.5 py-2.5 text-xs"
          />
          <button
            type="submit"
            className="btn-ultron md:col-span-2 rounded-xl px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Add Task
          </button>
        </form>
        {error && <p className="text-xs text-red-300 mt-2">{error}</p>}
      </div>

      <div className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-sky-300 font-mono">
            ACTIVE & COMPLETED ({tasks.length})
          </h3>
          <div className="flex gap-2">
            {["general", "work", "study", "personal"].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded-full border ${
                  category === cat
                    ? "bg-orange-500/20 border-orange-400/50 text-orange-300"
                    : "border-white/10 text-slate-400"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-slate-400 py-8 text-center">Loading tasks...</p>
        ) : tasks.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">
            No tasks yet. Add one above or ask ULTRON: &ldquo;Remind me to study at 7 PM.&rdquo;
          </p>
        ) : (
          <div className="space-y-2.5">
            {tasks.map((task) => (
              <div
                key={task.id}
                className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 transition-opacity ${
                  task.status === "completed"
                    ? "bg-black/20 border-white/5 opacity-60"
                    : "bg-black/40 border-white/10"
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggleStatus(task)}
                    className="mt-0.5 text-orange-400 hover:text-emerald-300"
                  >
                    {task.status === "completed" ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>
                  <div>
                    <div
                      className={`text-sm font-medium ${
                        task.status === "completed" ? "line-through text-slate-400" : "text-white"
                      }`}
                    >
                      {task.title}
                    </div>
                    {task.description && (
                      <p className="text-xs text-slate-400 mt-0.5">{task.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      <span
                        className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${priorityColors[task.priority]}`}
                      >
                        {task.priority}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">#{task.category}</span>
                      {task.due_at && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-sky-300">
                          <Clock className="h-3 w-3" />
                          {new Date(task.due_at).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeTask(task.id)}
                  className="text-slate-500 hover:text-red-300 p-1"
                  title="Delete task"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
