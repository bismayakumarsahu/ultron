/**
 * ULTRON Phase 10 — Real Windows Companion Agent (Node.js)
 *
 * Works immediately with your installed Node.js (no Rust/cargo required).
 * Connects outbound to ULTRON Cloud / Local Server over HTTPS/HTTP:
 *   1. Pairs securely with a 6-digit one-time code from Device Manager.
 *   2. Sends real Windows telemetry (RAM, CPU, battery, hostname, uptime).
 *   3. Polls queued commands and executes ONLY allowlisted Level 1–3 actions.
 *   4. Permanently blocks Level 4 actions (never runs arbitrary shell commands).
 *
 * Usage:
 *   Pair once:   node scripts/windows-agent.mjs --pair 123456 --url http://localhost:3000 --name "ASUS TUF A15"
 *   Start agent: node scripts/windows-agent.mjs
 */

import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const CONFIG_PATH = path.join(process.cwd(), "data", "windows-agent.json");
const POLL_INTERVAL_MS = 4000;

const ALLOWED_APPS = {
  notepad: { exe: "notepad.exe", args: [] },
  calculator: { exe: "calc.exe", args: [] },
  explorer: { exe: "explorer.exe", args: [] },
  settings: { exe: "rundll32.exe", args: ["url.dll,FileProtocolHandler", "ms-settings:"] },
  chrome: { exe: "cmd.exe", args: ["/c", "start", "", "chrome"] },
  edge: { exe: "cmd.exe", args: ["/c", "start", "", "msedge"] },
  vscode: {
    exe: resolveVsCodeExe(),
    args: [],
  },
};

function resolveVsCodeExe() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  const candidates = [
    path.join(localAppData, "Programs", "Microsoft VS Code", "Code.exe"),
    "C:\\Program Files\\Microsoft VS Code\\Code.exe",
    "C:\\Program Files (x86)\\Microsoft VS Code\\Code.exe",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return "Code.exe";
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return null;
  return process.argv[idx + 1];
}

function saveConfig(cfg) {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), "utf8");
}

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) return null;
  return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
}

async function getBatteryPercent() {
  if (os.platform() !== "win32") return null;
  try {
    const { stdout } = await execFileAsync("powershell.exe", [
      "-NoProfile",
      "-Command",
      "(Get-CimInstance -ClassName Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1).EstimatedChargeRemaining",
    ], { timeout: 5000 });
    const n = Number(stdout.trim());
    return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n) : null;
  } catch {
    return null;
  }
}

async function readTelemetry() {
  const totalGb = os.totalmem() / 1024 ** 3;
  const freeGb = os.freemem() / 1024 ** 3;
  const usedGb = totalGb - freeGb;
  const battery = await getBatteryPercent();

  return {
    hostname: os.hostname(),
    os_version: `${os.platform()} ${os.release()}`,
    memory_used_gb: Number(usedGb.toFixed(2)),
    memory_total_gb: Number(totalGb.toFixed(2)),
    memory_percent: Math.round((usedGb / totalGb) * 100),
    battery_percent: battery,
    uptime_minutes: Math.round(os.uptime() / 60),
    app_version: "1.0.0-node-agent",
  };
}

function launchDetached(exe, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, {
      detached: true,
      stdio: "ignore",
      windowsHide: false,
    });
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
    child.once("error", reject);
  });
}

async function executeCommand(cmd) {
  const action = String(cmd.action_type || "").toLowerCase();
  const payload = cmd.payload || {};

  if (os.platform() !== "win32" && action !== "system_status") {
    return { ok: false, error: `Windows action '${action}' is only supported on Windows.` };
  }

  switch (action) {
    case "system_status": {
      const telemetry = await readTelemetry();
      return { ok: true, result: telemetry };
    }

    case "open_app": {
      const target = String(payload.target || "").toLowerCase().trim();
      const spec = ALLOWED_APPS[target];
      if (!spec) {
        return {
          ok: false,
          error: `Blocked: '${target}' is not allowlisted. Allowed: ${Object.keys(ALLOWED_APPS).join(", ")}`,
        };
      }
      await launchDetached(spec.exe, spec.args);
      return { ok: true, result: { message: `Launched ${target}.` } };
    }

    case "open_url": {
      const rawUrl = String(payload.url || payload.target || "");
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { ok: false, error: "Blocked: only http/https URLs allowed." };
      }
      await execFileAsync("rundll32.exe", ["url.dll,FileProtocolHandler", parsed.toString()]);
      return { ok: true, result: { message: `Opened ${parsed.toString()}` } };
    }

    case "lock_screen": {
      await execFileAsync("rundll32.exe", ["user32.dll,LockWorkStation"]);
      return { ok: true, result: { message: "Workstation locked." } };
    }

    case "sleep_device": {
      await execFileAsync("rundll32.exe", ["powrprof.dll,SetSuspendState", "0,1,0"]);
      return { ok: true, result: { message: "Sleep command sent." } };
    }

    case "restart_device": {
      await execFileAsync("shutdown.exe", ["/r", "/t", "5", "/c", "ULTRON approved restart"]);
      return { ok: true, result: { message: "Workstation restarting in 5 seconds." } };
    }

    case "shutdown_device": {
      await execFileAsync("shutdown.exe", ["/s", "/t", "5", "/c", "ULTRON approved shutdown"]);
      return { ok: true, result: { message: "Workstation shutting down in 5 seconds." } };
    }

    default:
      return {
        ok: false,
        error: `Blocked: action '${action}' is not implemented/allowed on the Windows agent.`,
      };
  }
}

async function reportResult(cfg, commandId, status, result, error) {
  await fetch(`${cfg.serverUrl}/api/devices/commands/${encodeURIComponent(commandId)}/result`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.token}`,
    },
    body: JSON.stringify({
      status,
      result: result ?? null,
      error: error ?? null,
    }),
  });
}

async function pair(code, serverUrl, name) {
  const cleanUrl = serverUrl.replace(/\/+$/, "");
  const res = await fetch(`${cleanUrl}/api/devices/pair/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code: code.trim(),
      name: name || os.hostname(),
      platform: "windows",
      model: `${os.platform()} ${os.release()}`,
      capabilities: [
        "system_status",
        "open_app",
        "open_url",
        "lock_screen",
        "sleep_device",
        "restart_device",
        "shutdown_device",
      ],
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Pairing failed (${res.status})`);
  }
  const cfg = {
    serverUrl: cleanUrl,
    deviceId: data.device.id,
    deviceName: data.device.name,
    token: data.token,
  };
  saveConfig(cfg);
  console.log(`Paired successfully as '${cfg.deviceName}' (ID: ${cfg.deviceId}).`);
  return cfg;
}

async function main() {
  const pairCode = getArg("--pair");
  const urlArg = getArg("--url") || "http://localhost:3000";
  const nameArg = getArg("--name") || "ASUS TUF A15";

  let cfg = loadConfig();
  if (pairCode) {
    cfg = await pair(pairCode, urlArg, nameArg);
  }

  if (!cfg || !cfg.token) {
    console.error(
      "Not paired yet.\n" +
        "1. Open ULTRON Device Manager -> Generate 6-Digit Code (Windows).\n" +
        "2. Run: node scripts/windows-agent.mjs --pair <6-DIGIT-CODE> --url http://localhost:3000"
    );
    process.exit(1);
  }

  console.log(`ULTRON Windows Agent online as '${cfg.deviceName}' -> ${cfg.serverUrl}`);
  console.log("Press Ctrl+C to stop.\n");

  const tick = async () => {
    try {
      const telemetry = await readTelemetry();
      const res = await fetch(`${cfg.serverUrl}/api/devices/heartbeat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.token}`,
        },
        body: JSON.stringify({ telemetry }),
      });

      if (res.status === 401) {
        console.error("Device token expired or revoked. Re-pair with --pair <CODE>.");
        process.exit(1);
      }

      const data = await res.json();
      const commands = Array.isArray(data.commands) ? data.commands : [];
      for (const cmd of commands) {
        console.log(`[CMD] L${cmd.permission_level} ${cmd.action_type}: ${cmd.summary}`);
        await reportResult(cfg, cmd.id, "executing", null, null);
        try {
          const outcome = await executeCommand(cmd);
          if (outcome.ok) {
            await reportResult(cfg, cmd.id, "completed", outcome.result, null);
            console.log(`  -> completed`);
          } else {
            await reportResult(cfg, cmd.id, "failed", null, outcome.error);
            console.log(`  -> failed: ${outcome.error}`);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          await reportResult(cfg, cmd.id, "failed", null, msg);
          console.log(`  -> error: ${msg}`);
        }
      }
    } catch (err) {
      console.warn(`[HEARTBEAT] retrying: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  await tick();
  setInterval(tick, POLL_INTERVAL_MS);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
