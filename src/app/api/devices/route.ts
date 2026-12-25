import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/guard";
import { listDeviceCommands, listDevices } from "@/lib/devices/repository";
import { PERMISSION_RULES } from "@/lib/devices/permissions";

export async function GET() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const [devices, recentCommands] = await Promise.all([
      listDevices(auth.ownerId),
      listDeviceCommands(auth.ownerId, 30),
    ]);
    return NextResponse.json({
      ok: true,
      devices,
      recentCommands,
      permissionRules: PERMISSION_RULES,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load devices." },
      { status: 500 }
    );
  }
}
