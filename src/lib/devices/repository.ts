import crypto from "crypto";
import { getSupabaseAdmin } from "@/lib/db/supabase";
import { readLocalDb, writeLocalDb } from "@/lib/db/local-store";
import { serverEnv } from "@/lib/utils/env";
import type {
  CallEvent,
  CommandStatus,
  DeviceCommand,
  DeviceNotification,
  DevicePairingCode,
  DevicePlatform,
  DeviceRecord,
  DeviceTelemetry,
  FileTransferRecord,
  PermissionLevel,
} from "@/lib/db/types";

function useSupabase() {
  if (serverEnv.storageMode !== "supabase") return null;
  return getSupabaseAdmin();
}

const ONLINE_THRESHOLD_MS = 2 * 60 * 1000; // 2 minutes heartbeat window

function computeEffectiveStatus(device: DeviceRecord): DeviceRecord {
  if (device.revoked_at || device.status === "revoked") {
    return { ...device, status: "revoked" };
  }
  const ageMs = Date.now() - new Date(device.last_seen_at).getTime();
  return {
    ...device,
    status: ageMs <= ONLINE_THRESHOLD_MS ? "online" : "offline",
  };
}

/* -------------------------------- DEVICES -------------------------------- */

export async function listDevices(ownerId: string): Promise<DeviceRecord[]> {
  const sb = useSupabase();
  let rows: DeviceRecord[];
  if (!sb) {
    rows = readLocalDb().devices.filter((d) => d.owner_id === ownerId);
  } else {
    const { data, error } = await sb
      .from("devices")
      .select("*")
      .eq("owner_id", ownerId)
      .order("last_seen_at", { ascending: false });
    if (error) throw new Error(`Supabase listDevices failed: ${error.message}`);
    rows = (data ?? []) as DeviceRecord[];
  }
  return rows
    .map(computeEffectiveStatus)
    .sort((a, b) => b.last_seen_at.localeCompare(a.last_seen_at));
}

export async function getDevice(ownerId: string, deviceId: string): Promise<DeviceRecord | null> {
  const sb = useSupabase();
  let row: DeviceRecord | null;
  if (!sb) {
    row =
      readLocalDb().devices.find((d) => d.id === deviceId && d.owner_id === ownerId) ?? null;
  } else {
    const { data, error } = await sb
      .from("devices")
      .select("*")
      .eq("id", deviceId)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (error) throw new Error(`Supabase getDevice failed: ${error.message}`);
    row = (data as DeviceRecord) ?? null;
  }
  return row ? computeEffectiveStatus(row) : null;
}

export async function createDevice(
  ownerId: string,
  input: {
    name: string;
    platform: DevicePlatform;
    model?: string | null;
    capabilities?: string[];
  }
): Promise<DeviceRecord> {
  const now = new Date().toISOString();
  const device: DeviceRecord = {
    id: crypto.randomUUID(),
    owner_id: ownerId,
    name: input.name.trim(),
    platform: input.platform,
    model: input.model?.trim() || null,
    capabilities: input.capabilities ?? [],
    status: "online",
    token_version: 1,
    last_seen_at: now,
    telemetry: null,
    paired_at: now,
    revoked_at: null,
    updated_at: now,
  };
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.devices.unshift(device);
    writeLocalDb(db);
    return device;
  }
  const { data, error } = await sb.from("devices").insert(device).select().single();
  if (error) throw new Error(`Supabase createDevice failed: ${error.message}`);
  return computeEffectiveStatus(data as DeviceRecord);
}

export async function recordDeviceHeartbeat(
  ownerId: string,
  deviceId: string,
  telemetry?: DeviceTelemetry | null
): Promise<DeviceRecord | null> {
  const now = new Date().toISOString();
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const idx = db.devices.findIndex((d) => d.id === deviceId && d.owner_id === ownerId);
    if (idx === -1) return null;
    if (db.devices[idx].revoked_at) return computeEffectiveStatus(db.devices[idx]);
    db.devices[idx] = {
      ...db.devices[idx],
      status: "online",
      last_seen_at: now,
      telemetry: telemetry !== undefined ? telemetry : db.devices[idx].telemetry,
      updated_at: now,
    };
    writeLocalDb(db);
    return computeEffectiveStatus(db.devices[idx]);
  }
  const patch: Record<string, unknown> = {
    status: "online",
    last_seen_at: now,
    updated_at: now,
  };
  if (telemetry !== undefined) patch.telemetry = telemetry;
  const { data, error } = await sb
    .from("devices")
    .update(patch)
    .eq("id", deviceId)
    .eq("owner_id", ownerId)
    .is("revoked_at", null)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Supabase recordDeviceHeartbeat failed: ${error.message}`);
  return data ? computeEffectiveStatus(data as DeviceRecord) : null;
}

export async function revokeDevice(ownerId: string, deviceId: string): Promise<DeviceRecord | null> {
  const now = new Date().toISOString();
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const idx = db.devices.findIndex((d) => d.id === deviceId && d.owner_id === ownerId);
    if (idx === -1) return null;
    db.devices[idx] = {
      ...db.devices[idx],
      status: "revoked",
      token_version: db.devices[idx].token_version + 1,
      revoked_at: now,
      updated_at: now,
    };
    writeLocalDb(db);
    return db.devices[idx];
  }
  const current = await getDevice(ownerId, deviceId);
  if (!current) return null;
  const { data, error } = await sb
    .from("devices")
    .update({
      status: "revoked",
      token_version: current.token_version + 1,
      revoked_at: now,
      updated_at: now,
    })
    .eq("id", deviceId)
    .eq("owner_id", ownerId)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Supabase revokeDevice failed: ${error.message}`);
  return (data as DeviceRecord) ?? null;
}

/* ----------------------------- PAIRING CODES ------------------------------ */

function generatePairingCodeString(): string {
  // Cryptographically random 6-digit numeric code for easy phone entry / QR scan
  return String(crypto.randomInt(100000, 999999));
}

export async function createPairingCode(
  ownerId: string,
  input: { platform: DevicePlatform; deviceName?: string | null; ttlMinutes?: number }
): Promise<DevicePairingCode> {
  const now = Date.now();
  const ttlMs = (input.ttlMinutes ?? 5) * 60 * 1000;
  const record: DevicePairingCode = {
    id: crypto.randomUUID(),
    owner_id: ownerId,
    code: generatePairingCodeString(),
    device_name: input.deviceName?.trim() || null,
    platform: input.platform,
    expires_at: new Date(now + ttlMs).toISOString(),
    used_at: null,
    used_by_device_id: null,
    created_at: new Date(now).toISOString(),
  };

  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.device_pairing_codes.unshift(record);
    writeLocalDb(db);
    return record;
  }
  const { data, error } = await sb.from("device_pairing_codes").insert(record).select().single();
  if (error) throw new Error(`Supabase createPairingCode failed: ${error.message}`);
  return data as DevicePairingCode;
}

export async function consumePairingCode(
  code: string
): Promise<DevicePairingCode | null> {
  const normalized = code.trim();
  const nowIso = new Date().toISOString();
  const sb = useSupabase();

  if (!sb) {
    const db = readLocalDb();
    const record = db.device_pairing_codes.find((c) => c.code === normalized);
    if (!record || record.used_at || record.expires_at < nowIso) return null;
    record.used_at = nowIso;
    writeLocalDb(db);
    return record;
  }

  const { data, error } = await sb
    .from("device_pairing_codes")
    .select("*")
    .eq("code", normalized)
    .is("used_at", null)
    .gt("expires_at", nowIso)
    .maybeSingle();

  if (error || !data) return null;
  const { error: updErr } = await sb
    .from("device_pairing_codes")
    .update({ used_at: nowIso })
    .eq("id", data.id)
    .is("used_at", null);
  if (updErr) return null;
  return data as DevicePairingCode;
}

export async function linkPairingCodeDevice(
  pairingId: string,
  deviceId: string
): Promise<void> {
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const record = db.device_pairing_codes.find((c) => c.id === pairingId);
    if (record) {
      record.used_by_device_id = deviceId;
      writeLocalDb(db);
    }
    return;
  }
  await sb
    .from("device_pairing_codes")
    .update({ used_by_device_id: deviceId })
    .eq("id", pairingId);
}

/* ----------------------------- DEVICE COMMANDS ---------------------------- */

export async function findCommandByIdempotencyKey(
  ownerId: string,
  idempotencyKey: string
): Promise<DeviceCommand | null> {
  const sb = useSupabase();
  if (!sb) {
    return (
      readLocalDb().device_commands.find(
        (c) => c.owner_id === ownerId && c.idempotency_key === idempotencyKey
      ) ?? null
    );
  }
  const { data, error } = await sb
    .from("device_commands")
    .select("*")
    .eq("owner_id", ownerId)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  if (error) return null;
  return (data as DeviceCommand) ?? null;
}

export async function createDeviceCommand(
  ownerId: string,
  input: {
    source_device_id?: string | null;
    target_device_id: string;
    action_type: string;
    permission_level: PermissionLevel;
    summary: string;
    payload: Record<string, unknown>;
    idempotency_key: string;
    status: CommandStatus;
    pending_action_id?: string | null;
    error?: string | null;
    ttlMinutes?: number;
  }
): Promise<DeviceCommand> {
  const now = Date.now();
  const cmd: DeviceCommand = {
    id: crypto.randomUUID(),
    owner_id: ownerId,
    source_device_id: input.source_device_id ?? null,
    target_device_id: input.target_device_id,
    action_type: input.action_type,
    permission_level: input.permission_level,
    summary: input.summary,
    payload: input.payload,
    idempotency_key: input.idempotency_key,
    status: input.status,
    pending_action_id: input.pending_action_id ?? null,
    result: null,
    error: input.error ?? null,
    expires_at: new Date(now + (input.ttlMinutes ?? 10) * 60 * 1000).toISOString(),
    created_at: new Date(now).toISOString(),
    updated_at: new Date(now).toISOString(),
    completed_at: null,
  };

  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.device_commands.unshift(cmd);
    writeLocalDb(db);
    return cmd;
  }
  const { data, error } = await sb.from("device_commands").insert(cmd).select().single();
  if (error) throw new Error(`Supabase createDeviceCommand failed: ${error.message}`);
  return data as DeviceCommand;
}

export async function listQueuedCommandsForDevice(
  ownerId: string,
  targetDeviceId: string
): Promise<DeviceCommand[]> {
  const nowIso = new Date().toISOString();
  const sb = useSupabase();
  let rows: DeviceCommand[];
  if (!sb) {
    rows = readLocalDb().device_commands.filter(
      (c) =>
        c.owner_id === ownerId &&
        c.target_device_id === targetDeviceId &&
        c.status === "queued" &&
        c.expires_at > nowIso
    );
  } else {
    const { data, error } = await sb
      .from("device_commands")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("target_device_id", targetDeviceId)
      .eq("status", "queued")
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: true })
      .limit(20);
    if (error) throw new Error(`Supabase listQueuedCommands failed: ${error.message}`);
    rows = (data ?? []) as DeviceCommand[];
  }
  return rows.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function listDeviceCommands(
  ownerId: string,
  limit = 40
): Promise<DeviceCommand[]> {
  const sb = useSupabase();
  if (!sb) {
    return readLocalDb()
      .device_commands.filter((c) => c.owner_id === ownerId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit);
  }
  const { data, error } = await sb
    .from("device_commands")
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Supabase listDeviceCommands failed: ${error.message}`);
  return (data ?? []) as DeviceCommand[];
}

export async function updateDeviceCommandStatus(
  ownerId: string,
  commandId: string,
  patch: {
    status: CommandStatus;
    result?: Record<string, unknown> | null;
    error?: string | null;
  }
): Promise<DeviceCommand | null> {
  const now = new Date().toISOString();
  const completedAt =
    patch.status === "completed" ||
    patch.status === "failed" ||
    patch.status === "rejected" ||
    patch.status === "blocked"
      ? now
      : null;

  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const idx = db.device_commands.findIndex(
      (c) => c.id === commandId && c.owner_id === ownerId
    );
    if (idx === -1) return null;
    db.device_commands[idx] = {
      ...db.device_commands[idx],
      status: patch.status,
      result: patch.result !== undefined ? patch.result : db.device_commands[idx].result,
      error: patch.error !== undefined ? patch.error : db.device_commands[idx].error,
      updated_at: now,
      completed_at: completedAt ?? db.device_commands[idx].completed_at,
    };
    writeLocalDb(db);
    return db.device_commands[idx];
  }

  const updatePayload: Record<string, unknown> = {
    status: patch.status,
    updated_at: now,
  };
  if (patch.result !== undefined) updatePayload.result = patch.result;
  if (patch.error !== undefined) updatePayload.error = patch.error;
  if (completedAt) updatePayload.completed_at = completedAt;

  const { data, error } = await sb
    .from("device_commands")
    .update(updatePayload)
    .eq("id", commandId)
    .eq("owner_id", ownerId)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Supabase updateDeviceCommandStatus failed: ${error.message}`);
  return (data as DeviceCommand) ?? null;
}

export async function queueCommandByPendingAction(
  ownerId: string,
  pendingActionId: string,
  approved: boolean
): Promise<DeviceCommand | null> {
  const nextStatus: CommandStatus = approved ? "queued" : "rejected";
  const now = new Date().toISOString();
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    const idx = db.device_commands.findIndex(
      (c) => c.owner_id === ownerId && c.pending_action_id === pendingActionId
    );
    if (idx === -1) return null;
    db.device_commands[idx] = {
      ...db.device_commands[idx],
      status: nextStatus,
      updated_at: now,
      completed_at: approved ? null : now,
    };
    writeLocalDb(db);
    return db.device_commands[idx];
  }
  const { data, error } = await sb
    .from("device_commands")
    .update({
      status: nextStatus,
      updated_at: now,
      completed_at: approved ? null : now,
    })
    .eq("owner_id", ownerId)
    .eq("pending_action_id", pendingActionId)
    .select()
    .maybeSingle();
  if (error) return null;
  return (data as DeviceCommand) ?? null;
}

/* ----------------------------- NOTIFICATIONS ------------------------------ */

export async function createDeviceNotification(
  ownerId: string,
  input: {
    source_device_id?: string | null;
    app_name?: string | null;
    title: string;
    body: string;
    priority?: "low" | "normal" | "high" | "urgent";
    metadata?: Record<string, unknown> | null;
  }
): Promise<DeviceNotification> {
  const rec: DeviceNotification = {
    id: crypto.randomUUID(),
    owner_id: ownerId,
    source_device_id: input.source_device_id ?? null,
    app_name: input.app_name ?? null,
    title: input.title.trim(),
    body: input.body.trim(),
    priority: input.priority ?? "normal",
    read: false,
    metadata: input.metadata ?? null,
    created_at: new Date().toISOString(),
  };
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.device_notifications.unshift(rec);
    db.device_notifications = db.device_notifications.slice(0, 200);
    writeLocalDb(db);
    return rec;
  }
  const { data, error } = await sb.from("device_notifications").insert(rec).select().single();
  if (error) throw new Error(`Supabase createDeviceNotification failed: ${error.message}`);
  return data as DeviceNotification;
}

export async function listDeviceNotifications(
  ownerId: string,
  limit = 50
): Promise<DeviceNotification[]> {
  const sb = useSupabase();
  if (!sb) {
    return readLocalDb()
      .device_notifications.filter((n) => n.owner_id === ownerId)
      .slice(0, limit);
  }
  const { data, error } = await sb
    .from("device_notifications")
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Supabase listDeviceNotifications failed: ${error.message}`);
  return (data ?? []) as DeviceNotification[];
}

/* ------------------------------ CALL EVENTS ------------------------------- */

export async function createCallEvent(
  ownerId: string,
  input: Omit<CallEvent, "id" | "owner_id" | "created_at">
): Promise<CallEvent> {
  const rec: CallEvent = {
    ...input,
    id: crypto.randomUUID(),
    owner_id: ownerId,
    created_at: new Date().toISOString(),
  };
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.call_events.unshift(rec);
    db.call_events = db.call_events.slice(0, 200);
    writeLocalDb(db);
    return rec;
  }
  const { data, error } = await sb.from("call_events").insert(rec).select().single();
  if (error) throw new Error(`Supabase createCallEvent failed: ${error.message}`);
  return data as CallEvent;
}

export async function listCallEvents(ownerId: string, limit = 50): Promise<CallEvent[]> {
  const sb = useSupabase();
  if (!sb) {
    return readLocalDb()
      .call_events.filter((e) => e.owner_id === ownerId)
      .slice(0, limit);
  }
  const { data, error } = await sb
    .from("call_events")
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Supabase listCallEvents failed: ${error.message}`);
  return (data ?? []) as CallEvent[];
}

/* ----------------------------- FILE TRANSFERS ----------------------------- */

export async function createFileTransfer(
  ownerId: string,
  input: Omit<FileTransferRecord, "id" | "owner_id" | "created_at" | "expires_at"> & {
    ttlMinutes?: number;
  }
): Promise<FileTransferRecord> {
  const now = Date.now();
  const rec: FileTransferRecord = {
    id: crypto.randomUUID(),
    owner_id: ownerId,
    source_device_id: input.source_device_id,
    target_device_id: input.target_device_id,
    file_name: input.file_name,
    mime_type: input.mime_type,
    size_bytes: input.size_bytes,
    direction: input.direction,
    status: input.status,
    storage_path: input.storage_path,
    expires_at: new Date(now + (input.ttlMinutes ?? 60) * 60 * 1000).toISOString(),
    created_at: new Date(now).toISOString(),
  };
  const sb = useSupabase();
  if (!sb) {
    const db = readLocalDb();
    db.file_transfers.unshift(rec);
    writeLocalDb(db);
    return rec;
  }
  const { data, error } = await sb.from("file_transfers").insert(rec).select().single();
  if (error) throw new Error(`Supabase createFileTransfer failed: ${error.message}`);
  return data as FileTransferRecord;
}

export async function listFileTransfers(
  ownerId: string,
  limit = 40
): Promise<FileTransferRecord[]> {
  const sb = useSupabase();
  if (!sb) {
    return readLocalDb()
      .file_transfers.filter((f) => f.owner_id === ownerId)
      .slice(0, limit);
  }
  const { data, error } = await sb
    .from("file_transfers")
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Supabase listFileTransfers failed: ${error.message}`);
  return (data ?? []) as FileTransferRecord[];
}
