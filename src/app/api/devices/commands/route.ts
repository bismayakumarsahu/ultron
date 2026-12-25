import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { evaluateCommandPermission } from "@/lib/devices/permissions";
import {
  createDeviceCommand,
  findCommandByIdempotencyKey,
  getDevice,
  listDeviceCommands,
} from "@/lib/devices/repository";
import { createPendingAction, writeAuditLog } from "@/lib/memory/repository";

const EnqueueCommandSchema = z.object({
  targetDeviceId: z.string().min(1),
  actionType: z.string().min(1).max(80),
  summary: z.string().min(1).max(240).optional(),
  payload: z.record(z.unknown()).optional(),
  idempotencyKey: z.string().min(8).max(120).optional(),
});

export async function GET() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const commands = await listDeviceCommands(auth.ownerId, 50);
  return NextResponse.json({ ok: true, commands });
}

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = EnqueueCommandSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }

    const idempotencyKey = parsed.data.idempotencyKey ?? crypto.randomUUID();

    // Prevent duplicate command execution on retries / network drops
    const existing = await findCommandByIdempotencyKey(auth.ownerId, idempotencyKey);
    if (existing) {
      return NextResponse.json({
        ok: true,
        deduplicated: true,
        command: existing,
      });
    }

    const target = await getDevice(auth.ownerId, parsed.data.targetDeviceId);
    if (!target || target.revoked_at) {
      return NextResponse.json(
        { ok: false, error: "Target device not found or access has been revoked." },
        { status: 404 }
      );
    }

    const policy = evaluateCommandPermission(parsed.data.actionType);
    const summary =
      parsed.data.summary?.trim() || `${policy.label} on ${target.name}`;

    // LEVEL 4 — Hard Blocked
    if (!policy.allowed) {
      const blockedCmd = await createDeviceCommand(auth.ownerId, {
        source_device_id: auth.deviceId ?? null,
        target_device_id: target.id,
        action_type: parsed.data.actionType,
        permission_level: 4,
        summary,
        payload: parsed.data.payload ?? {},
        idempotency_key: idempotencyKey,
        status: "blocked",
        error: policy.reason,
      });
      await writeAuditLog(
        auth.ownerId,
        `device_cmd_${parsed.data.actionType}`,
        "blocked",
        policy.reason
      );
      return NextResponse.json(
        { ok: false, error: policy.reason, permissionLevel: 4, command: blockedCmd },
        { status: 403 }
      );
    }

    // LEVEL 3 — Confirmation Required
    if (policy.requiresConfirmation) {
      const pending = await createPendingAction(auth.ownerId, {
        action_type: "device_command",
        summary,
        payload: {
          targetDeviceId: target.id,
          targetDeviceName: target.name,
          actionType: parsed.data.actionType,
          params: parsed.data.payload ?? {},
        },
        risk_level: "high",
      });

      const cmd = await createDeviceCommand(auth.ownerId, {
        source_device_id: auth.deviceId ?? null,
        target_device_id: target.id,
        action_type: parsed.data.actionType,
        permission_level: 3,
        summary,
        payload: parsed.data.payload ?? {},
        idempotency_key: idempotencyKey,
        status: "confirmation_required",
        pending_action_id: pending.id,
      });

      await writeAuditLog(
        auth.ownerId,
        `device_cmd_${parsed.data.actionType}`,
        "confirmation_required",
        `Queued Level 3 command for approval: ${summary}`
      );

      return NextResponse.json({
        ok: true,
        status: "confirmation_required",
        permissionLevel: 3,
        command: cmd,
        pendingAction: pending,
      });
    }

    // LEVEL 1 & 2 — Safe / Normal (queued directly)
    const cmd = await createDeviceCommand(auth.ownerId, {
      source_device_id: auth.deviceId ?? null,
      target_device_id: target.id,
      action_type: parsed.data.actionType,
      permission_level: policy.level,
      summary,
      payload: parsed.data.payload ?? {},
      idempotency_key: idempotencyKey,
      status: "queued",
    });

    await writeAuditLog(
      auth.ownerId,
      `device_cmd_${parsed.data.actionType}`,
      "queued",
      `Dispatched Level ${policy.level} command to ${target.name}: ${summary}`
    );

    return NextResponse.json({
      ok: true,
      status: "queued",
      permissionLevel: policy.level,
      command: cmd,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to enqueue command." },
      { status: 500 }
    );
  }
}
