import type { PermissionLevel } from "@/lib/db/types";

export interface PermissionRule {
  action: string;
  level: PermissionLevel;
  label: string;
  description: string;
  targetPlatforms: Array<"windows" | "android">;
}

/**
 * ULTRON Phase 10 — Security Permission Matrix (Fail-Closed).
 * Any action NOT listed here defaults to Level 4 (BLOCKED).
 *
 * LEVEL 1 – SAFE: Auto-allowed (read-only status/queries)
 * LEVEL 2 – NORMAL: Auto-allowed & audited (non-destructive actions)
 * LEVEL 3 – CONFIRMATION REQUIRED: Queued in pending_actions for owner approval
 * LEVEL 4 – BLOCKED: Hard-rejected by server and device agents
 */
export const PERMISSION_RULES: PermissionRule[] = [
  // LEVEL 1 – SAFE
  {
    action: "system_status",
    level: 1,
    label: "Read system status",
    description: "Read battery, CPU, RAM, disk, Wi-Fi, and Bluetooth status.",
    targetPlatforms: ["windows", "android"],
  },
  {
    action: "list_running_apps",
    level: 1,
    label: "List running applications",
    description: "View currently open user applications and window titles.",
    targetPlatforms: ["windows"],
  },
  {
    action: "list_files",
    level: 1,
    label: "Browse approved folders",
    description: "List files inside user-approved directories only.",
    targetPlatforms: ["windows", "android"],
  },
  {
    action: "search_files",
    level: 1,
    label: "Search approved folders",
    description: "Search file names inside user-approved directories.",
    targetPlatforms: ["windows"],
  },
  {
    action: "check_windows_updates",
    level: 1,
    label: "Check Windows updates",
    description: "Query available Windows updates without installing them.",
    targetPlatforms: ["windows"],
  },
  {
    action: "inspect_project",
    level: 1,
    label: "Inspect coding project",
    description: "Read directory tree and build status of approved projects.",
    targetPlatforms: ["windows"],
  },
  {
    action: "locate_phone_status",
    level: 1,
    label: "Check phone connection status",
    description: "View paired phone online status and battery level.",
    targetPlatforms: ["android"],
  },

  // LEVEL 2 – NORMAL
  {
    action: "open_app",
    level: 2,
    label: "Open approved app",
    description: "Launch an allowlisted Windows app or Android app via Intent.",
    targetPlatforms: ["windows", "android"],
  },
  {
    action: "switch_window",
    level: 2,
    label: "Switch active window",
    description: "Bring an already running approved window to focus.",
    targetPlatforms: ["windows"],
  },
  {
    action: "open_url",
    level: 2,
    label: "Open HTTP/HTTPS URL",
    description: "Open a safe web link in the default browser.",
    targetPlatforms: ["windows", "android"],
  },
  {
    action: "set_volume",
    level: 2,
    label: "Adjust volume",
    description: "Change device audio volume within 0–100%.",
    targetPlatforms: ["windows", "android"],
  },
  {
    action: "set_brightness",
    level: 2,
    label: "Adjust brightness",
    description: "Change screen brightness where supported by hardware.",
    targetPlatforms: ["windows", "android"],
  },
  {
    action: "create_folder",
    level: 2,
    label: "Create folder",
    description: "Create a new folder inside an approved directory.",
    targetPlatforms: ["windows"],
  },
  {
    action: "rename_file",
    level: 2,
    label: "Rename or move file",
    description: "Rename or move a non-sensitive file within approved roots.",
    targetPlatforms: ["windows"],
  },
  {
    action: "send_notification",
    level: 2,
    label: "Send notification / reminder",
    description: "Display a notification or reminder on the target device.",
    targetPlatforms: ["windows", "android"],
  },
  {
    action: "find_phone_ring",
    level: 2,
    label: "Ring paired phone",
    description: "Play a user-enabled find-my-phone alert sound.",
    targetPlatforms: ["android"],
  },
  {
    action: "open_dialer",
    level: 2,
    label: "Open phone dialer",
    description: "Open the Android dialer pre-filled with a phone number.",
    targetPlatforms: ["android"],
  },
  {
    action: "make_call",
    level: 3,
    label: "Place outgoing phone call",
    description: "Dial a number directly on Android after owner confirmation (requires CALL_PHONE permission).",
    targetPlatforms: ["android"],
  },
  {
    action: "lock_screen",
    level: 2,
    label: "Lock screen",
    description: "Immediately lock the Windows workstation or Android screen.",
    targetPlatforms: ["windows", "android"],
  },
  {
    action: "open_coding_project",
    level: 2,
    label: "Open coding project in VS Code",
    description: "Launch VS Code on an approved project folder.",
    targetPlatforms: ["windows"],
  },

  // LEVEL 3 – CONFIRMATION REQUIRED
  {
    action: "close_app",
    level: 3,
    label: "Close application",
    description: "Terminate a running app (may discard unsaved work).",
    targetPlatforms: ["windows"],
  },
  {
    action: "delete_file",
    level: 3,
    label: "Delete file or folder",
    description: "Permanently delete a file inside an approved directory.",
    targetPlatforms: ["windows"],
  },
  {
    action: "transfer_file",
    level: 3,
    label: "Transfer file between devices",
    description: "Upload/download selected files between Android and Windows.",
    targetPlatforms: ["windows", "android"],
  },
  {
    action: "run_dev_script",
    level: 3,
    label: "Run approved dev script",
    description: "Execute a pre-approved npm/build/test script and return output.",
    targetPlatforms: ["windows"],
  },
  {
    action: "edit_project_file",
    level: 3,
    label: "Edit project file",
    description: "Apply approved code or text changes to a project file.",
    targetPlatforms: ["windows"],
  },
  {
    action: "install_windows_update",
    level: 3,
    label: "Install Windows updates",
    description: "Install approved Windows updates (never forces restart).",
    targetPlatforms: ["windows"],
  },
  {
    action: "sleep_device",
    level: 3,
    label: "Sleep workstation",
    description: "Put the Windows laptop to sleep.",
    targetPlatforms: ["windows"],
  },
  {
    action: "restart_device",
    level: 3,
    label: "Restart workstation",
    description: "Reboot the Windows laptop after explicit confirmation.",
    targetPlatforms: ["windows"],
  },
  {
    action: "shutdown_device",
    level: 3,
    label: "Shut down workstation",
    description: "Power off the Windows laptop after explicit confirmation.",
    targetPlatforms: ["windows"],
  },
  {
    action: "start_remote_desktop",
    level: 3,
    label: "Start remote desktop session",
    description: "Requires explicit on-PC consent and displays active indicator.",
    targetPlatforms: ["windows"],
  },
];

const BLOCKED_ACTION_PATTERNS = [
  /shell/i,
  /exec/i,
  /cmd/i,
  /powershell/i,
  /bash/i,
  /credential/i,
  /password/i,
  /keylog/i,
  /hidden/i,
  /covert/i,
  /stealth/i,
  /surveillance/i,
  /disable_defender/i,
  /disable_antivirus/i,
  /bypass/i,
  /secret_record/i,
  /record_call/i,
];

const RULE_MAP = new Map<string, PermissionRule>(
  PERMISSION_RULES.map((rule) => [rule.action, rule])
);

export function evaluateCommandPermission(actionType: string): {
  level: PermissionLevel;
  allowed: boolean;
  requiresConfirmation: boolean;
  label: string;
  reason: string;
} {
  const normalized = actionType.trim().toLowerCase();

  for (const pattern of BLOCKED_ACTION_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        level: 4,
        allowed: false,
        requiresConfirmation: false,
        label: "Blocked dangerous action",
        reason: `Action '${actionType}' is permanently blocked by ULTRON Level 4 security policy.`,
      };
    }
  }

  const rule = RULE_MAP.get(normalized);
  if (!rule) {
    return {
      level: 4,
      allowed: false,
      requiresConfirmation: false,
      label: "Unknown action (fail-closed)",
      reason: `Action '${actionType}' is not registered in the ULTRON permission matrix and is blocked by default.`,
    };
  }

  if (rule.level === 4) {
    return {
      level: 4,
      allowed: false,
      requiresConfirmation: false,
      label: rule.label,
      reason: rule.description,
    };
  }

  return {
    level: rule.level,
    allowed: true,
    requiresConfirmation: rule.level === 3,
    label: rule.label,
    reason: rule.description,
  };
}
