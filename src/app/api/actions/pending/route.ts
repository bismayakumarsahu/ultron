import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/guard";
import { listAuditLogs, listPendingActions } from "@/lib/memory/repository";

export async function GET() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const [pending, auditLogs] = await Promise.all([
      listPendingActions(auth.ownerId, true),
      listAuditLogs(auth.ownerId, 20),
    ]);
    return NextResponse.json({ ok: true, pending, auditLogs });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to fetch pending actions." },
      { status: 500 }
    );
  }
}
