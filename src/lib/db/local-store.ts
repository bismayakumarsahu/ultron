import fs from "fs";
import path from "path";
import type {
  AuditLog,
  CallEvent,
  ChatMessage,
  Conversation,
  DeviceCommand,
  DeviceNotification,
  DevicePairingCode,
  DeviceRecord,
  FileTransferRecord,
  MeetingNote,
  MemoryItem,
  OAuthTokenRecord,
  PendingAction,
  TaskItem,
  UserSettings,
} from "@/lib/db/types";
import { serverEnv } from "@/lib/utils/env";

export interface LocalDatabase {
  settings: Record<string, UserSettings>;
  memories: MemoryItem[];
  conversations: Conversation[];
  messages: ChatMessage[];
  tasks: TaskItem[];
  pending_actions: PendingAction[];
  audit_logs: AuditLog[];
  oauth_tokens: OAuthTokenRecord[];
  meeting_notes: MeetingNote[];
  devices: DeviceRecord[];
  device_pairing_codes: DevicePairingCode[];
  device_commands: DeviceCommand[];
  device_notifications: DeviceNotification[];
  call_events: CallEvent[];
  file_transfers: FileTransferRecord[];
}

function getStorePath(): string {
  return path.join(process.cwd(), "data", "local-store.json");
}

function defaultSettings(ownerId: string): UserSettings {
  return {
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
}

function createEmptyDb(): LocalDatabase {
  return {
    settings: { owner: defaultSettings("owner") },
    memories: [],
    conversations: [],
    messages: [],
    tasks: [],
    pending_actions: [],
    audit_logs: [],
    oauth_tokens: [],
    meeting_notes: [],
    devices: [],
    device_pairing_codes: [],
    device_commands: [],
    device_notifications: [],
    call_events: [],
    file_transfers: [],
  };
}

let inMemoryFallback: LocalDatabase | null = null;

export function readLocalDb(): LocalDatabase {
  const filePath = getStorePath();
  try {
    if (!fs.existsSync(filePath)) {
      const empty = createEmptyDb();
      writeLocalDb(empty);
      return empty;
    }
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
    return {
      settings: parsed.settings ?? { owner: defaultSettings("owner") },
      memories: parsed.memories ?? [],
      conversations: parsed.conversations ?? [],
      messages: parsed.messages ?? [],
      tasks: parsed.tasks ?? [],
      pending_actions: parsed.pending_actions ?? [],
      audit_logs: parsed.audit_logs ?? [],
      oauth_tokens: parsed.oauth_tokens ?? [],
      meeting_notes: parsed.meeting_notes ?? [],
      devices: parsed.devices ?? [],
      device_pairing_codes: parsed.device_pairing_codes ?? [],
      device_commands: parsed.device_commands ?? [],
      device_notifications: parsed.device_notifications ?? [],
      call_events: parsed.call_events ?? [],
      file_transfers: parsed.file_transfers ?? [],
    };
  } catch {
    if (!inMemoryFallback) {
      inMemoryFallback = createEmptyDb();
    }
    return inMemoryFallback;
  }
}

export function writeLocalDb(db: LocalDatabase): void {
  const filePath = getStorePath();
  inMemoryFallback = db;
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch {
    // On read-only serverless filesystems, keep in-memory only and flag local mode warning
  }
}

export function getOrCreateLocalSettings(ownerId: string): UserSettings {
  const db = readLocalDb();
  if (!db.settings[ownerId]) {
    db.settings[ownerId] = defaultSettings(ownerId);
    writeLocalDb(db);
  }
  return db.settings[ownerId];
}
