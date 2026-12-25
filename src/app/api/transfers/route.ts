import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { createFileTransfer, listFileTransfers } from "@/lib/devices/repository";

const TransferSchema = z.object({
  targetDeviceId: z.string().nullable().optional(),
  fileName: z.string().min(1).max(200),
  mimeType: z.string().max(120).optional(),
  sizeBytes: z.number().int().min(0).max(500 * 1024 * 1024),
  direction: z.enum(["android_to_windows", "windows_to_android", "cloud_upload"]),
  storagePath: z.string().max(500).nullable().optional(),
});

export async function GET() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const transfers = await listFileTransfers(auth.ownerId, 40);
  return NextResponse.json({ ok: true, transfers });
}

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = TransferSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }

    const transfer = await createFileTransfer(auth.ownerId, {
      source_device_id: auth.deviceId ?? null,
      target_device_id: parsed.data.targetDeviceId ?? null,
      file_name: parsed.data.fileName,
      mime_type: parsed.data.mimeType ?? "application/octet-stream",
      size_bytes: parsed.data.sizeBytes,
      direction: parsed.data.direction,
      status: "pending",
      storage_path: parsed.data.storagePath ?? null,
      ttlMinutes: 60,
    });

    return NextResponse.json({ ok: true, transfer });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to create transfer." },
      { status: 500 }
    );
  }
}
