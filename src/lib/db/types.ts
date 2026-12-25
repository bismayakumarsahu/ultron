export type MemoryCategory =
  | "profile"
  | "preference"
  | "project"
  | "fact"
  | "command"
  | "reminder"
  | "note";

export type TaskStatus = "pending" | "in_progress" | "completed" | "cancelled";
export type TaskPriority = "low" | "medium" | "high" | "critical";
export type VoiceProvider = "elevenlabs" | "browser" | "auto";
export type SarcasmLevel = "minimal" | "balanced" | "high";
export type ResponseStyle = "concise" | "detailed";
export type AssistantLanguage = "en-IN" | "en-US" | "hi-IN" | "auto";
export type CoreState = "idle" | "listening" | "thinking" | "speaking" | "error";

export interface UserSettings {
  owner_id: string;
  owner_name: string;
  language: AssistantLanguage;
  voice_id: string;
  voice_provider: VoiceProvider;
  auto_speak: boolean;
  wake_phrase_enabled: boolean;
  wake_phrase: string;
  sarcasm_level: SarcasmLevel;
  response_style: ResponseStyle;
  timezone: string;
  laptop_control_enabled: boolean;
  updated_at: string;
}

export interface MemoryItem {
  id: string;
  owner_id: string;
  category: MemoryCategory;
  title: string;
  content: string;
  tags: string[];
  importance: number;
  source: "manual" | "conversation" | "tool";
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  owner_id: string;
  title: string;
  summary: string | null;
  language: string;
  created_at: string;
  updated_at: string;
}

export interface ToolTrace {
  name: string;
  args: Record<string, unknown>;
  status: "executed" | "confirmation_required" | "not_configured" | "error";
  summary: string;
  pendingActionId?: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  owner_id: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  tool_calls?: ToolTrace[] | null;
  memory_ids?: string[] | null;
  created_at: string;
}

export interface TaskItem {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  category: string;
  due_at: string | null;
  reminder_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PendingAction {
  id: string;
  owner_id: string;
  action_type: string;
  summary: string;
  payload: Record<string, unknown>;
  risk_level: "medium" | "high";
  status: "pending" | "approved" | "rejected" | "executed" | "failed";
  result?: Record<string, unknown> | null;
  created_at: string;
  resolved_at?: string | null;
}

export interface AuditLog {
  id: string;
  owner_id: string;
  action_type: string;
  status: string;
  summary: string;
  metadata?: Record<string, unknown> | null;
  created_at: string;
}

export interface OAuthTokenRecord {
  owner_id: string;
  provider: "google";
  account_email: string | null;
  scopes: string | null;
  encrypted_access_token: string;
  encrypted_refresh_token: string | null;
  expiry_date: number | null;
  updated_at: string;
}

export interface MeetingNote {
  id: string;
  owner_id: string;
  event_id: string | null;
  title: string;
  meet_link: string | null;
  scheduled_at: string | null;
  prep_notes: string | null;
  transcript: string | null;
  summary: string | null;
  action_items: string[];
  consent_confirmed: boolean;
  created_at: string;
  updated_at: string;
}

export interface IntegrationStatus {
  id: string;
  label: string;
  configured: boolean;
  connected: boolean;
  mode: string;
  detail: string;
  requiredEnv: string[];
}

export interface ToolExecutionResult<T = unknown> {
  ok: boolean;
  status: "executed" | "confirmation_required" | "not_configured" | "error";
  summary: string;
  data?: T;
  error?: string;
  pendingAction?: PendingAction;
}

/* --------------------- PHASE 9: DESKTOP COMPANION TYPES -------------------- */

export type DesktopPermissionAction =
  | "open_app"
  | "read_file"
  | "modify_file"
  | "delete_file"
  | "terminal_command"
  | "install_software"
  | "send_email"
  | "power_action"
  | "screen_capture";

export type DesktopPermissionPolicy = "allow" | "ask" | "deny";

export type WakeWordEngineState =
  | "unconfigured"
  | "idle"
  | "listening"
  | "paused"
  | "detected"
  | "permission_denied"
  | "device_disconnected"
  | "error";

export type MicOwner = "none" | "native_wake_word" | "browser_stt" | "gemini_recorder";

export interface DesktopRuntimeStatus {
  isDesktopApp: boolean;
  desktopEnabled: boolean;
  autostartEnabled: boolean;
  trayActive: boolean;
  micPermissionGranted: boolean;
  micOwner: MicOwner;
  wakeWordState: WakeWordEngineState;
  wakeWordPhrase: string;
  wakeWordModelConfigured: boolean;
  picovoiceConfigured: boolean;
  backendUrl: string;
  lastError?: string | null;
}

export interface DesktopPermissionRule {
  action: DesktopPermissionAction;
  label: string;
  description: string;
  policy: DesktopPermissionPolicy;
  lockedToAsk: boolean;
}

/* --------------------- PHASE 10: UNIVERSAL INTEGRATION TYPES -------------------- */

export type DevicePlatform = "android" | "windows" | "web";
export type DeviceStatus = "online" | "offline" | "revoked";
export type PermissionLevel = 1 | 2 | 3 | 4;

export type CommandStatus =
  | "queued"
  | "confirmation_required"
  | "dispatched"
  | "executing"
  | "completed"
  | "failed"
  | "rejected"
  | "blocked"
  | "expired";

export interface DeviceTelemetry {
  battery_percent?: number | null;
  charging?: boolean | null;
  network_type?: string | null;
  cpu_percent?: number | null;
  memory_percent?: number | null;
  memory_used_gb?: number | null;
  memory_total_gb?: number | null;
  disk_free_gb?: number | null;
  disk_total_gb?: number | null;
  wifi_ssid?: string | null;
  bluetooth_enabled?: boolean | null;
  os_version?: string | null;
  app_version?: string | null;
  hostname?: string | null;
  uptime_minutes?: number | null;
}

export interface DeviceRecord {
  id: string;
  owner_id: string;
  name: string;
  platform: DevicePlatform;
  model: string | null;
  capabilities: string[];
  status: DeviceStatus;
  token_version: number;
  last_seen_at: string;
  telemetry: DeviceTelemetry | null;
  paired_at: string;
  revoked_at: string | null;
  updated_at: string;
}

export interface DevicePairingCode {
  id: string;
  owner_id: string;
  code: string;
  device_name: string | null;
  platform: DevicePlatform;
  expires_at: string;
  used_at: string | null;
  used_by_device_id: string | null;
  created_at: string;
}

export interface DeviceCommand {
  id: string;
  owner_id: string;
  source_device_id: string | null;
  target_device_id: string;
  action_type: string;
  permission_level: PermissionLevel;
  summary: string;
  payload: Record<string, unknown>;
  idempotency_key: string;
  status: CommandStatus;
  pending_action_id: string | null;
  result: Record<string, unknown> | null;
  error: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface DeviceNotification {
  id: string;
  owner_id: string;
  source_device_id: string | null;
  app_name: string | null;
  title: string;
  body: string;
  priority: "low" | "normal" | "high" | "urgent";
  read: boolean;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface CallEvent {
  id: string;
  owner_id: string;
  device_id: string | null;
  caller_number: string;
  caller_name: string | null;
  call_type: "missed" | "screened" | "voicemail" | "rejected";
  greeting_played: boolean;
  voicemail_transcript: string | null;
  voicemail_audio_url: string | null;
  source: "call_screening" | "carrier_voicemail" | "cloud_webhook" | "manual";
  consent_verified: boolean;
  created_at: string;
}

export interface FileTransferRecord {
  id: string;
  owner_id: string;
  source_device_id: string | null;
  target_device_id: string | null;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  direction: "android_to_windows" | "windows_to_android" | "cloud_upload";
  status: "pending" | "ready" | "downloaded" | "expired" | "failed";
  storage_path: string | null;
  expires_at: string;
  created_at: string;
}
