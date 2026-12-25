import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import {
  getPendingAction,
  resolvePendingAction,
  writeAuditLog,
} from "@/lib/memory/repository";
import { executeApprovedPendingAction } from "@/lib/tools/executor";

const ConfirmSchema = z.object({
  id: z.string().min(1),
  decision: z.enum(["approve", "reject"]),
});

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = ConfirmSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Invalid confirmation request." }, { status: 400 });
    }

    const action = await getPendingAction(auth.ownerId, parsed.data.id);
    if (!action || action.status !== "pending") {
      return NextResponse.json(
        { ok: false, error: "Pending action not found or already resolved." },
        { status: 404 }
      );
    }

    if (parsed.data.decision === "reject") {
      const updated = await resolvePendingAction(auth.ownerId, action.id, "rejected", {
        message: "Cancelled by owner.",
      });
      await writeAuditLog(auth.ownerId, action.action_type, "rejected", `Rejected: ${action.summary}`);
      return NextResponse.json({ ok: true, status: "rejected", action: updated });
    }

    const outcome = await executeApprovedPendingAction(
      auth.ownerId,
      action.action_type,
      action.payload
    );
    const updated = await resolvePendingAction(
      auth.ownerId,
      action.id,
      outcome.ok ? "executed" : "failed",
      outcome.result
    );

    return NextResponse.json({
      ok: outcome.ok,
      status: outcome.ok ? "executed" : "failed",
      action: updated,
      result: outcome.result,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Confirmation execution failed." },
      { status: 500 }
    );
  }
}
