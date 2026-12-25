import crypto from "crypto";
import { getSupabaseAdmin } from "@/lib/db/supabase";
import { getOrCreateLocalSettings, readLocalDb, writeLocalDb } from "@/lib/db/local-store";
import { checkMemoryForSecrets } from "@/lib/memory/sanitizer";
import { serverEnv } from "@/lib/utils/env";
import type {
  AuditLog,
  ChatMessage,
  Conversation,
  MeetingNote,
  MemoryCategory,
  MemoryItem,
  OAuthTokenRecord,
  PendingAction,
  TaskItem,
  TaskPriority,
  TaskStatus,
  UserSettings,
} from "@/lib/db/types";

function useSupabase() {
  if (serverEnv.storageMode !== "supabase") return null;
  return getSupabaseAdmin();
}

export function getActiveStorageMode(): "supabase" | "local" {
  return useSupabase() ? "supabase" : "local";
}

/* -------------------------------- SETTINGS -------------------------------- */

export async function getSettings(ownerId: string): Promise<UserSettings> {
  const sb = useSupabase();
  if (!sb) return getOrCreateLocalSettings(ownerId);

  const { data, error } = await sb
    .from("user_settings")
    .select("*")
    .eq("owner_id", ownerId)
    .maybeSingle();

  if (error) throw new Error(`Supabase getSettings failed: ${error.message}`);
  if (data) return data as UserSettings;

  const defaults: UserSettings = {
    owner_id: ownerId,
    owner_name: serverEnv.ownerName,
    language: "en-IN",
    voice_id: serverEnv.elevenLabsDefaultVoiceId,
    voice_provider: "auto",
    auto_speak: true,
    wake_phrase_enabled: false,
    wake_phrase: "hey ultron",
    sarcasm_level: "balanced",
    response_style: "concise",
    timezone: "Asia/Kolkata",
    laptop_control_enabled: false,
    updated_at: new Date().toISOString(),
  };

  const { data: inserted, error: insErr } = await sb
    .from("user_settings")
    .upsert(defaults)
    .select()
    .single();
  if (insErr) throw new Error(`Supabase createSettings failed: ${insErr.message}`);
  return inserted as UserSettings;
}

export async function updateSettings(
  ownerId: string,
  patch: Partial<Omit<UserSettings, "owner_id" | "updated_at">>
): Promise<UserSettings> {
  const now = new Date().toISOString();
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const current = getOrCreateLocalSettings(ownerId);
    const updated: UserSettings = { ...current, ...patch, owner_id: ownerId, updated_at: now };
    db.settings[ownerId] = updated;
    writeLocalDb(db);
    return updated;
  }

  const current = await getSettings(ownerId);
  const { data, error } = await sb
    .from("user_settings")
    .upsert({ ...current, ...patch, owner_id: ownerId, updated_at: now })
    .select()
    .single();
  if (error) throw new Error(`Supabase updateSettings failed: ${error.message}`);
  return data as UserSettings;
}

/* -------------------------------- MEMORIES -------------------------------- */

export async function listMemories(
  ownerId: string,
  opts?: { category?: MemoryCategory; search?: string }
): Promise<MemoryItem[]> {
  const sb = useSupabase();
  let items: MemoryItem[];
  if (!sb) {
    items = readLocalDb().memories.filter((m) => m.owner_id === ownerId);
    items.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  } else {
    let query = sb
      .from("memories")
      .select("*")
      .eq("owner_id", ownerId)
      .order("updated_at", { ascending: false });
    if (opts?.category) query = query.eq("category", opts.category);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase listMemories failed: ${error.message}`);
    items = (data ?? []) as MemoryItem[];
  }

  if (opts?.category) {
    items = items.filter((m) => m.category === opts.category);
  }
  if (opts?.search?.trim()) {
    const q = opts.search.trim().toLowerCase();
    items = items.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.content.toLowerCase().includes(q) ||
        m.tags.some((t) => t.toLowerCase().includes(q))
    );
  }
  return items;
}

export async function createMemory(
  ownerId: string,
  input: {
    category: MemoryCategory;
    title: string;
    content: string;
    tags?: string[];
    importance?: number;
    source?: "manual" | "conversation" | "tool";
  }
): Promise<MemoryItem> {
  const safety = checkMemoryForSecrets(input.title, input.content);
  if (!safety.safe) {
    throw new Error(safety.reason);
  }

  const now = new Date().toISOString();
  const record: MemoryItem = {
    id: crypto.randomUUID(),
    owner_id: ownerId,
    category: input.category,
    title: input.title.trim(),
    content: input.content.trim(),
    tags: (input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
    importance: Math.min(5, Math.max(1, Math.round(input.importance ?? 3))),
    source: input.source ?? "manual",
    created_at: now,
    updated_at: now,
  };

  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.memories.unshift(record);
    writeLocalDb(db);
    return record;
  }

  const { data, error } = await sb.from("memories").insert(record).select().single();
  if (error) throw new Error(`Supabase createMemory failed: ${error.message}`);
  return data as MemoryItem;
}

export async function updateMemory(
  ownerId: string,
  id: string,
  patch: Partial<Pick<MemoryItem, "category" | "title" | "content" | "tags" | "importance">>
): Promise<MemoryItem | null> {
  const safety = checkMemoryForSecrets(patch.title ?? "", patch.content ?? "");
  if (!safety.safe) {
    throw new Error(safety.reason);
  }
  const now = new Date().toISOString();
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const idx = db.memories.findIndex((m) => m.id === id && m.owner_id === ownerId);
    if (idx === -1) return null;
    db.memories[idx] = { ...db.memories[idx], ...patch, updated_at: now };
    writeLocalDb(db);
    return db.memories[idx];
  }

  const { data, error } = await sb
    .from("memories")
    .update({ ...patch, updated_at: now })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Supabase updateMemory failed: ${error.message}`);
  return (data as MemoryItem) ?? null;
}

export async function deleteMemory(ownerId: string, id: string): Promise<boolean> {
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const before = db.memories.length;
    db.memories = db.memories.filter((m) => !(m.id === id && m.owner_id === ownerId));
    writeLocalDb(db);
    return db.memories.length < before;
  }

  const { error, count } = await sb
    .from("memories")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("owner_id", ownerId);
  if (error) throw new Error(`Supabase deleteMemory failed: ${error.message}`);
  return (count ?? 0) > 0;
}

/* ----------------------------- CONVERSATIONS ------------------------------ */

export async function listConversations(ownerId: string): Promise<Conversation[]> {
  const sb = useSupabase();
  if (!sb) {
    return readLocalDb()
      .conversations.filter((c) => c.owner_id === ownerId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }
  const { data, error } = await sb
    .from("conversations")
    .select("*")
    .eq("owner_id", ownerId)
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Supabase listConversations failed: ${error.message}`);
  return (data ?? []) as Conversation[];
}

export async function createConversation(
  ownerId: string,
  title: string,
  language = "en-IN"
): Promise<Conversation> {
  const now = new Date().toISOString();
  const convo: Conversation = {
    id: crypto.randomUUID(),
    owner_id: ownerId,
    title: title.slice(0, 80) || "New Conversation",
    summary: null,
    language,
    created_at: now,
    updated_at: now,
  };
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.conversations.unshift(convo);
    writeLocalDb(db);
    return convo;
  }
  const { data, error } = await sb.from("conversations").insert(convo).select().single();
  if (error) throw new Error(`Supabase createConversation failed: ${error.message}`);
  return data as Conversation;
}

export async function updateConversation(
  ownerId: string,
  id: string,
  patch: Partial<Pick<Conversation, "title" | "summary">>
): Promise<Conversation | null> {
  const now = new Date().toISOString();
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const idx = db.conversations.findIndex((c) => c.id === id && c.owner_id === ownerId);
    if (idx === -1) return null;
    db.conversations[idx] = { ...db.conversations[idx], ...patch, updated_at: now };
    writeLocalDb(db);
    return db.conversations[idx];
  }
  const { data, error } = await sb
    .from("conversations")
    .update({ ...patch, updated_at: now })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Supabase updateConversation failed: ${error.message}`);
  return (data as Conversation) ?? null;
}

export async function deleteConversation(ownerId: string, id: string): Promise<boolean> {
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const before = db.conversations.length;
    db.conversations = db.conversations.filter((c) => !(c.id === id && c.owner_id === ownerId));
    db.messages = db.messages.filter((m) => m.conversation_id !== id);
    writeLocalDb(db);
    return db.conversations.length < before;
  }
  const { error, count } = await sb
    .from("conversations")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("owner_id", ownerId);
  if (error) throw new Error(`Supabase deleteConversation failed: ${error.message}`);
  return (count ?? 0) > 0;
}

export async function listMessages(ownerId: string, conversationId: string): Promise<ChatMessage[]> {
  const sb = useSupabase();
  if (!sb) {
    return readLocalDb()
      .messages.filter((m) => m.owner_id === ownerId && m.conversation_id === conversationId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }
  const { data, error } = await sb
    .from("messages")
    .select("*")
    .eq("owner_id", ownerId)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Supabase listMessages failed: ${error.message}`);
  return (data ?? []) as ChatMessage[];
}

export async function addMessage(
  ownerId: string,
  input: Omit<ChatMessage, "id" | "owner_id" | "created_at">
): Promise<ChatMessage> {
  const now = new Date().toISOString();
  const msg: ChatMessage = {
    ...input,
    id: crypto.randomUUID(),
    owner_id: ownerId,
    created_at: now,
  };
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.messages.push(msg);
    const cIdx = db.conversations.findIndex((c) => c.id === input.conversation_id);
    if (cIdx !== -1) db.conversations[cIdx].updated_at = now;
    writeLocalDb(db);
    return msg;
  }
  const { data, error } = await sb.from("messages").insert(msg).select().single();
  if (error) throw new Error(`Supabase addMessage failed: ${error.message}`);
  await sb.from("conversations").update({ updated_at: now }).eq("id", input.conversation_id);
  return data as ChatMessage;
}

/* --------------------------------- TASKS ---------------------------------- */

export async function listTasks(ownerId: string, status?: TaskStatus): Promise<TaskItem[]> {
  const sb = useSupabase();
  let items: TaskItem[];
  if (!sb) {
    items = readLocalDb().tasks.filter((t) => t.owner_id === ownerId);
  } else {
    let query = sb.from("tasks").select("*").eq("owner_id", ownerId);
    if (status) query = query.eq("status", status);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase listTasks failed: ${error.message}`);
    items = (data ?? []) as TaskItem[];
  }
  if (status) items = items.filter((t) => t.status === status);
  const rank: Record<TaskPriority, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  return items.sort((a, b) => {
    if (a.status === "completed" && b.status !== "completed") return 1;
    if (a.status !== "completed" && b.status === "completed") return -1;
    if (a.due_at && b.due_at) return a.due_at.localeCompare(b.due_at);
    if (a.due_at) return -1;
    if (b.due_at) return 1;
    return rank[a.priority] - rank[b.priority];
  });
}

export async function createTask(
  ownerId: string,
  input: {
    title: string;
    description?: string | null;
    priority?: TaskPriority;
    category?: string;
    due_at?: string | null;
    reminder_at?: string | null;
  }
): Promise<TaskItem> {
  const now = new Date().toISOString();
  const task: TaskItem = {
    id: crypto.randomUUID(),
    owner_id: ownerId,
    title: input.title.trim(),
    description: input.description?.trim() || null,
    status: "pending",
    priority: input.priority ?? "medium",
    category: input.category?.trim() || "general",
    due_at: input.due_at ?? null,
    reminder_at: input.reminder_at ?? null,
    created_at: now,
    updated_at: now,
  };
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.tasks.unshift(task);
    writeLocalDb(db);
    return task;
  }
  const { data, error } = await sb.from("tasks").insert(task).select().single();
  if (error) throw new Error(`Supabase createTask failed: ${error.message}`);
  return data as TaskItem;
}

export async function updateTask(
  ownerId: string,
  id: string,
  patch: Partial<Pick<TaskItem, "title" | "description" | "status" | "priority" | "category" | "due_at" | "reminder_at">>
): Promise<TaskItem | null> {
  const now = new Date().toISOString();
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const idx = db.tasks.findIndex((t) => t.id === id && t.owner_id === ownerId);
    if (idx === -1) return null;
    db.tasks[idx] = { ...db.tasks[idx], ...patch, updated_at: now };
    writeLocalDb(db);
    return db.tasks[idx];
  }
  const { data, error } = await sb
    .from("tasks")
    .update({ ...patch, updated_at: now })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Supabase updateTask failed: ${error.message}`);
  return (data as TaskItem) ?? null;
}

export async function deleteTask(ownerId: string, id: string): Promise<boolean> {
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const before = db.tasks.length;
    db.tasks = db.tasks.filter((t) => !(t.id === id && t.owner_id === ownerId));
    writeLocalDb(db);
    return db.tasks.length < before;
  }
  const { error, count } = await sb
    .from("tasks")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("owner_id", ownerId);
  if (error) throw new Error(`Supabase deleteTask failed: ${error.message}`);
  return (count ?? 0) > 0;
}

/* ----------------------------- PENDING ACTIONS ---------------------------- */

export async function createPendingAction(
  ownerId: string,
  input: {
    action_type: string;
    summary: string;
    payload: Record<string, unknown>;
    risk_level?: "medium" | "high";
  }
): Promise<PendingAction> {
  const action: PendingAction = {
    id: crypto.randomUUID(),
    owner_id: ownerId,
    action_type: input.action_type,
    summary: input.summary,
    payload: input.payload,
    risk_level: input.risk_level ?? "high",
    status: "pending",
    result: null,
    created_at: new Date().toISOString(),
    resolved_at: null,
  };
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.pending_actions.unshift(action);
    writeLocalDb(db);
    return action;
  }
  const { data, error } = await sb.from("pending_actions").insert(action).select().single();
  if (error) throw new Error(`Supabase createPendingAction failed: ${error.message}`);
  return data as PendingAction;
}

export async function listPendingActions(ownerId: string, onlyPending = true): Promise<PendingAction[]> {
  const sb = useSupabase();
  if (!sb) {
    return readLocalDb()
      .pending_actions.filter((p) => p.owner_id === ownerId && (!onlyPending || p.status === "pending"))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  let query = sb
    .from("pending_actions")
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (onlyPending) query = query.eq("status", "pending");
  const { data, error } = await query;
  if (error) throw new Error(`Supabase listPendingActions failed: ${error.message}`);
  return (data ?? []) as PendingAction[];
}

export async function getPendingAction(ownerId: string, id: string): Promise<PendingAction | null> {
  const sb = useSupabase();
  if (!sb) {
    return readLocalDb().pending_actions.find((p) => p.id === id && p.owner_id === ownerId) ?? null;
  }
  const { data, error } = await sb
    .from("pending_actions")
    .select("*")
    .eq("id", id)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw new Error(`Supabase getPendingAction failed: ${error.message}`);
  return (data as PendingAction) ?? null;
}

export async function resolvePendingAction(
  ownerId: string,
  id: string,
  status: PendingAction["status"],
  result?: Record<string, unknown>
): Promise<PendingAction | null> {
  const now = new Date().toISOString();
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const idx = db.pending_actions.findIndex((p) => p.id === id && p.owner_id === ownerId);
    if (idx === -1) return null;
    db.pending_actions[idx] = {
      ...db.pending_actions[idx],
      status,
      result: result ?? null,
      resolved_at: now,
    };
    writeLocalDb(db);
    return db.pending_actions[idx];
  }
  const { data, error } = await sb
    .from("pending_actions")
    .update({ status, result: result ?? null, resolved_at: now })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Supabase resolvePendingAction failed: ${error.message}`);
  return (data as PendingAction) ?? null;
}

/* ------------------------------- AUDIT LOGS ------------------------------- */

export async function writeAuditLog(
  ownerId: string,
  actionType: string,
  status: string,
  summary: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const log: AuditLog = {
    id: crypto.randomUUID(),
    owner_id: ownerId,
    action_type: actionType,
    status,
    summary,
    metadata: metadata ?? null,
    created_at: new Date().toISOString(),
  };
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.audit_logs.unshift(log);
    db.audit_logs = db.audit_logs.slice(0, 200);
    writeLocalDb(db);
    return;
  }
  await sb.from("audit_logs").insert(log);
}

export async function listAuditLogs(ownerId: string, limit = 25): Promise<AuditLog[]> {
  const sb = useSupabase();
  if (!sb) {
    return readLocalDb()
      .audit_logs.filter((l) => l.owner_id === ownerId)
      .slice(0, limit);
  }
  const { data, error } = await sb
    .from("audit_logs")
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return [];
  return (data ?? []) as AuditLog[];
}

/* ------------------------------ OAUTH TOKENS ------------------------------ */

export async function getOAuthToken(
  ownerId: string,
  provider: "google" = "google"
): Promise<OAuthTokenRecord | null> {
  const sb = useSupabase();
  if (!sb) {
    return (
      readLocalDb().oauth_tokens.find(
        (t) => t.owner_id === ownerId && t.provider === provider
      ) ?? null
    );
  }
  const { data, error } = await sb
    .from("oauth_tokens")
    .select("*")
    .eq("owner_id", ownerId)
    .eq("provider", provider)
    .maybeSingle();
  if (error) throw new Error(`Supabase getOAuthToken failed: ${error.message}`);
  return (data as OAuthTokenRecord) ?? null;
}

export async function saveOAuthToken(record: OAuthTokenRecord): Promise<void> {
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const idx = db.oauth_tokens.findIndex(
      (t) => t.owner_id === record.owner_id && t.provider === record.provider
    );
    if (idx === -1) db.oauth_tokens.push(record);
    else db.oauth_tokens[idx] = record;
    writeLocalDb(db);
    return;
  }
  const { error } = await sb.from("oauth_tokens").upsert(record);
  if (error) throw new Error(`Supabase saveOAuthToken failed: ${error.message}`);
}

export async function deleteOAuthToken(
  ownerId: string,
  provider: "google" = "google"
): Promise<void> {
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.oauth_tokens = db.oauth_tokens.filter(
      (t) => !(t.owner_id === ownerId && t.provider === provider)
    );
    writeLocalDb(db);
    return;
  }
  await sb
    .from("oauth_tokens")
    .delete()
    .eq("owner_id", ownerId)
    .eq("provider", provider);
}

/* ----------------------------- MEETING NOTES ------------------------------ */

export async function listMeetingNotes(ownerId: string): Promise<MeetingNote[]> {
  const sb = useSupabase();
  if (!sb) {
    return readLocalDb()
      .meeting_notes.filter((m) => m.owner_id === ownerId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }
  const { data, error } = await sb
    .from("meeting_notes")
    .select("*")
    .eq("owner_id", ownerId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Supabase listMeetingNotes failed: ${error.message}`);
  return (data ?? []) as MeetingNote[];
}

export async function saveMeetingNote(
  ownerId: string,
  input: Omit<MeetingNote, "id" | "owner_id" | "created_at" | "updated_at"> & { id?: string }
): Promise<MeetingNote> {
  const now = new Date().toISOString();
  const note: MeetingNote = {
    id: input.id ?? crypto.randomUUID(),
    owner_id: ownerId,
    event_id: input.event_id,
    title: input.title,
    meet_link: input.meet_link,
    scheduled_at: input.scheduled_at,
    prep_notes: input.prep_notes,
    transcript: input.transcript,
    summary: input.summary,
    action_items: input.action_items ?? [],
    consent_confirmed: input.consent_confirmed,
    created_at: now,
    updated_at: now,
  };
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const idx = db.meeting_notes.findIndex((m) => m.id === note.id && m.owner_id === ownerId);
    if (idx === -1) db.meeting_notes.unshift(note);
    else db.meeting_notes[idx] = { ...db.meeting_notes[idx], ...note, created_at: db.meeting_notes[idx].created_at };
    writeLocalDb(db);
    return note;
  }
  const { data, error } = await sb.from("meeting_notes").upsert(note).select().single();
  if (error) throw new Error(`Supabase saveMeetingNote failed: ${error.message}`);
  return data as MeetingNote;
}
