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
