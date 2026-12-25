import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { createPairingCode } from "@/lib/devices/repository";
import { writeAuditLog } from "@/lib/memory/repository";

const PairInitSchema = z.object({
  platform: z.enum(["android", "windows", "web"]),
  deviceName: z.string().min(1).max(80).optional(),
  ttlMinutes: z.number().int().min(1).max(15).optional(),
});

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = PairInitSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }

    const pairing = await createPairingCode(auth.ownerId, {
      platform: parsed.data.platform,
      deviceName: parsed.data.deviceName,
      ttlMinutes: parsed.data.ttlMinutes ?? 5,
    });

    await writeAuditLog(
      auth.ownerId,
      "device_pair_init",
      "executed",
      `Generated pairing code for ${parsed.data.platform} device`
    );

    return NextResponse.json({
      ok: true,
      pairing: {
        id: pairing.id,
        code: pairing.code,
        platform: pairing.platform,
        device_name: pairing.device_name,
        expires_at: pairing.expires_at,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to generate pairing code." },
      { status: 500 }
    );
  }
}
