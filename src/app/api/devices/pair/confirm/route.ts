import { NextResponse } from "next/server";
import { z } from "zod";
import { createDeviceToken } from "@/lib/auth/session";
import { checkRateLimit, extractClientKey } from "@/lib/auth/rate-limit";
import {
  consumePairingCode,
  createDevice,
  linkPairingCodeDevice,
} from "@/lib/devices/repository";
import { writeAuditLog } from "@/lib/memory/repository";

const PairConfirmSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Pairing code must be 6 digits."),
  name: z.string().min(1).max(80),
  platform: z.enum(["android", "windows", "web"]),
  model: z.string().max(100).optional(),
  capabilities: z.array(z.string().max(60)).max(30).optional(),
});

/**
 * Redeems a single-use 6-digit pairing code and issues an expiring (24h)
 * device-scoped Bearer JWT. Never bypasses verification.
 */
export async function POST(req: Request) {
  try {
    const rate = checkRateLimit(extractClientKey(req, "pair_confirm"), 10, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { ok: false, error: `Too many pairing attempts. Try again in ${rate.retryAfterSeconds}s.` },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const parsed = PairConfirmSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }

    const pairing = await consumePairingCode(parsed.data.code);
    if (!pairing) {
      return NextResponse.json(
        { ok: false, error: "Invalid, expired, or already used pairing code." },
        { status: 401 }
      );
    }

    const device = await createDevice(pairing.owner_id, {
      name: parsed.data.name,
      platform: parsed.data.platform,
      model: parsed.data.model,
      capabilities: parsed.data.capabilities ?? [],
    });

    await linkPairingCodeDevice(pairing.id, device.id);

    const token = await createDeviceToken({
      ownerId: pairing.owner_id,
      deviceId: device.id,
      platform: device.platform,
      tokenVersion: device.token_version,
      expiresIn: "24h",
    });

    await writeAuditLog(
      pairing.owner_id,
      "device_paired",
      "executed",
      `Paired ${device.platform} device: ${device.name}`
    );

    return NextResponse.json({
      ok: true,
      device,
      token,
      expiresInSeconds: 24 * 60 * 60,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Pairing confirmation failed." },
      { status: 500 }
    );
  }
}
