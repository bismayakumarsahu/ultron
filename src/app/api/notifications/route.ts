import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import {
  createDeviceNotification,
  listDeviceNotifications,
} from "@/lib/devices/repository";

const NotificationSchema = z.object({
  appName: z.string().max(80).optional(),
  title: z.string().min(1).max(200),
  body: z.string().min(1).max(2000),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export async function GET() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const notifications = await listDeviceNotifications(auth.ownerId, 50);
  return NextResponse.json({ ok: true, notifications });
}

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = NotificationSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }
    const notification = await createDeviceNotification(auth.ownerId, {
      source_device_id: auth.deviceId ?? null,
      app_name: parsed.data.appName ?? null,
      title: parsed.data.title,
      body: parsed.data.body,
      priority: parsed.data.priority ?? "normal",
      metadata: parsed.data.metadata ?? null,
    });
    return NextResponse.json({ ok: true, notification });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to save notification." },
      { status: 500 }
    );
  }
}
