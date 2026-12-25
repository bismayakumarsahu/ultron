import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDevice } from "@/lib/auth/guard";
import {
  listQueuedCommandsForDevice,
  recordDeviceHeartbeat,
  updateDeviceCommandStatus,
} from "@/lib/devices/repository";

const HeartbeatSchema = z.object({
  telemetry: z
    .object({
      battery_percent: z.number().min(0).max(100).nullable().optional(),
      charging: z.boolean().nullable().optional(),
      network_type: z.string().max(40).nullable().optional(),
      cpu_percent: z.number().min(0).max(100).nullable().optional(),
      memory_percent: z.number().min(0).max(100).nullable().optional(),
      memory_used_gb: z.number().min(0).nullable().optional(),
      memory_total_gb: z.number().min(0).nullable().optional(),
      disk_free_gb: z.number().min(0).nullable().optional(),
      disk_total_gb: z.number().min(0).nullable().optional(),
      wifi_ssid: z.string().max(80).nullable().optional(),
      bluetooth_enabled: z.boolean().nullable().optional(),
      os_version: z.string().max(80).nullable().optional(),
      app_version: z.string().max(40).nullable().optional(),
      hostname: z.string().max(80).nullable().optional(),
      uptime_minutes: z.number().min(0).nullable().optional(),
    })
    .optional(),
});

export async function POST(req: Request) {
  const auth = await requireDevice();
  if (!auth.ok) return auth.response;
  if (!auth.deviceId) {
    return NextResponse.json({ ok: false, error: "Device ID missing." }, { status: 401 });
  }

  try {
    const parsed = HeartbeatSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }

    const device = await recordDeviceHeartbeat(
      auth.ownerId,
      auth.deviceId,
      parsed.data.telemetry
    );
    if (!device) {
      return NextResponse.json({ ok: false, error: "Device not found or revoked." }, { status: 401 });
    }

    const queued = await listQueuedCommandsForDevice(auth.ownerId, auth.deviceId);
    for (const cmd of queued) {
      await updateDeviceCommandStatus(auth.ownerId, cmd.id, { status: "dispatched" });
    }

    return NextResponse.json({
      ok: true,
      device,
      commands: queued.map((c) => ({ ...c, status: "dispatched" })),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Heartbeat failed." },
      { status: 500 }
    );
  }
}
