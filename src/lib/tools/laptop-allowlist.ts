import { execFile, spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { promisify } from "util";
import { serverEnv } from "@/lib/utils/env";

const execFileAsync = promisify(execFile);

export type AllowedLaptopAction =
  | "system_status"
  | "open_app"
  | "open_url"
  | "lock_screen";

/**
 * STRICT allowlist of Windows executables that ULTRON is allowed to launch
 * ONLY when ENABLE_LOCAL_LAPTOP_BRIDGE=true. Arbitrary shell execution is forbidden.
 */
interface AllowedAppSpec {
  label: string;
  exe: string;
  fallbackPaths?: () => string[];
  args?: string[];
  detached?: boolean;
}

function getVsCodeCandidates(): string[] {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  return [
    path.join(localAppData, "Programs", "Microsoft VS Code", "Code.exe"),
    "C:\\Program Files\\Microsoft VS Code\\Code.exe",
    "C:\\Program Files (x86)\\Microsoft VS Code\\Code.exe",
    path.join(localAppData, "Programs", "Microsoft VS Code Insiders", "Code - Insiders.exe"),
  ];
}

export const ALLOWED_APPS: Record<string, AllowedAppSpec> = {
  notepad: { label: "Notepad", exe: "notepad.exe", detached: true },
  calculator: { label: "Calculator", exe: "calc.exe", detached: true },
  vscode: {
    label: "Visual Studio Code",
    exe: "Code.exe",
    fallbackPaths: getVsCodeCandidates,
    detached: true,
  },
  explorer: { label: "File Explorer", exe: "explorer.exe", detached: true },
  settings: {
    label: "Windows Settings",
    exe: "rundll32.exe",
    args: ["url.dll,FileProtocolHandler", "ms-settings:"],
    detached: true,
  },
};

const ALLOWED_URL_PROTOCOLS = new Set(["https:", "http:"]);

export function getLaptopActionCatalog() {
  return {
    bridgeEnabled: serverEnv.enableLaptopBridge,
    platform: os.platform(),
    allowedApps: Object.entries(ALLOWED_APPS).map(([id, item]) => ({
      id,
      label: item.label,
    })),
    actions: [
      { id: "system_status", label: "Read CPU, RAM & Uptime", requiresConfirmation: false },
      { id: "open_app", label: "Launch allowlisted Windows app", requiresConfirmation: false },
      { id: "open_url", label: "Open HTTP/HTTPS URL in browser", requiresConfirmation: false },
      { id: "lock_screen", label: "Lock Windows workstation", requiresConfirmation: true },
    ],
  };
}

export function getSafeSystemStatus() {
  const totalMemGb = os.totalmem() / 1024 ** 3;
  const freeMemGb = os.freemem() / 1024 ** 3;
  const usedMemGb = totalMemGb - freeMemGb;
  return {
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.release()}`,
    cpuCount: os.cpus().length,
    cpuModel: os.cpus()[0]?.model ?? "Unknown",
    memoryUsedGb: Number(usedMemGb.toFixed(2)),
    memoryTotalGb: Number(totalMemGb.toFixed(2)),
    memoryPercent: Math.round((usedMemGb / totalMemGb) * 100),
    uptimeMinutes: Math.round(os.uptime() / 60),
  };
}

function resolveExecutable(spec: AllowedAppSpec): string {
  if (spec.fallbackPaths) {
    for (const candidate of spec.fallbackPaths()) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  }
  return spec.exe;
}

export async function executeAllowlistedLaptopAction(
  action: AllowedLaptopAction,
  target?: string
): Promise<{ ok: boolean; message: string; data?: unknown }> {
  if (!serverEnv.enableLaptopBridge) {
    return {
      ok: false,
      message:
        "Laptop control bridge is disabled. Set ENABLE_LOCAL_LAPTOP_BRIDGE=true in .env.local (local Windows only) to allow strictly allowlisted actions.",
    };
  }

  if (action === "system_status") {
    return {
      ok: true,
      message: "Retrieved local workstation status.",
      data: getSafeSystemStatus(),
    };
  }

  if (os.platform() !== "win32") {
    return {
      ok: false,
      message: `Action '${action}' is supported only when running locally on Windows (detected: ${os.platform()}).`,
    };
  }

  if (action === "open_app") {
    const key = (target ?? "").toLowerCase().trim();
    const spec = ALLOWED_APPS[key];
    if (!spec) {
      return {
        ok: false,
        message: `Blocked: '${target}' is not in the laptop allowlist. Allowed apps: ${Object.keys(ALLOWED_APPS).join(", ")}.`,
      };
    }
    try {
      const resolvedExe = resolveExecutable(spec);
      if (spec.detached) {
        const child = spawn(resolvedExe, spec.args ?? [], {
          detached: true,
          stdio: "ignore",
          windowsHide: false,
        });
        await new Promise<void>((resolve, reject) => {
          child.once("spawn", () => {
            child.unref();
            resolve();
          });
          child.once("error", reject);
        });
      } else {
        await execFileAsync(resolvedExe, spec.args ?? [], { windowsHide: false });
      }
      return { ok: true, message: `Launched allowlisted app: ${spec.label}.` };
    } catch (err) {
      return {
        ok: false,
        message: `Failed to launch ${spec.label}: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (action === "open_url") {
    try {
      const parsed = new URL(target ?? "");
      if (!ALLOWED_URL_PROTOCOLS.has(parsed.protocol)) {
        return { ok: false, message: "Blocked: only http:// and https:// URLs are permitted." };
      }
      await execFileAsync("rundll32.exe", ["url.dll,FileProtocolHandler", parsed.toString()]);
      return { ok: true, message: `Opened URL in default browser: ${parsed.toString()}` };
    } catch {
      return { ok: false, message: "Invalid URL provided." };
    }
  }

  if (action === "lock_screen") {
    await execFileAsync("rundll32.exe", ["user32.dll,LockWorkStation"]);
    return { ok: true, message: "Workstation locked." };
  }

  return { ok: false, message: "Unsupported laptop action." };
}
