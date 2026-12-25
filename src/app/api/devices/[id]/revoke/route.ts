import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/guard";
import { revokeDevice } from "@/lib/devices/repository";
import { writeAuditLog } from "@/lib/memory/repository";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const revoked = await revokeDevice(auth.ownerId, id);
    if (!revoked) {
      return NextResponse.json({ ok: false, error: "Device not found." }, { status: 404 });
    }
    await writeAuditLog(
      auth.ownerId,
      "device_revoked",
      "executed",
      `Revoked access for device: ${revoked.name}`
    );
    return NextResponse.json({ ok: true, device: revoked });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to revoke device." },
      { status: 500 }
    );
  }
}
