import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { createPendingAction, writeAuditLog } from "@/lib/memory/repository";
import {
  executeAllowlistedLaptopAction,
  getLaptopActionCatalog,
} from "@/lib/tools/laptop-allowlist";

const LaptopActionSchema = z.object({
  action: z.enum(["system_status", "open_app", "open_url", "lock_screen"]),
  target: z.string().max(500).optional(),
});

export async function GET() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  return NextResponse.json({ ok: true, catalog: getLaptopActionCatalog() });
}

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = LaptopActionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Invalid laptop action." }, { status: 400 });
    }

    if (parsed.data.action === "lock_screen") {
      const pending = await createPendingAction(auth.ownerId, {
        action_type: "laptop_lock_screen",
        summary: "Lock Windows workstation",
        payload: { action: "lock_screen" },
        risk_level: "high",
      });
      return NextResponse.json({
        ok: true,
        status: "confirmation_required",
        pendingAction: pending,
      });
    }

    const res = await executeAllowlistedLaptopAction(parsed.data.action, parsed.data.target);
    await writeAuditLog(
      auth.ownerId,
      `laptop_${parsed.data.action}`,
      res.ok ? "executed" : "blocked",
      res.message
    );
    return NextResponse.json({ ok: res.ok, message: res.message, data: res.data }, { status: res.ok ? 200 : 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Laptop action error." },
      { status: 500 }
    );
  }
}
