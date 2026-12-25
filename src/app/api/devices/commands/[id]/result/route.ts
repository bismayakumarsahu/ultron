import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDevice } from "@/lib/auth/guard";
import { updateDeviceCommandStatus } from "@/lib/devices/repository";
import { writeAuditLog } from "@/lib/memory/repository";

const ResultSchema = z.object({
  status: z.enum(["executing", "completed", "failed"]),
  result: z.record(z.unknown()).nullable().optional(),
  error: z.string().max(2000).nullable().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireDevice();
  if (!auth.ok) return auth.response;
  if (!auth.deviceId) {
    return NextResponse.json({ ok: false, error: "Device ID missing." }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const parsed = ResultSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }

    const updated = await updateDeviceCommandStatus(auth.ownerId, id, {
      status: parsed.data.status,
      result: parsed.data.result ?? null,
      error: parsed.data.error ?? null,
    });
    if (!updated) {
      return NextResponse.json({ ok: false, error: "Command not found." }, { status: 404 });
    }

    if (parsed.data.status === "completed" || parsed.data.status === "failed") {
      await writeAuditLog(
        auth.ownerId,
        `device_cmd_${updated.action_type}`,
        parsed.data.status,
        parsed.data.error || `Completed: ${updated.summary}`
      );
    }

    return NextResponse.json({ ok: true, command: updated });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to report result." },
      { status: 500 }
    );
  }
}
