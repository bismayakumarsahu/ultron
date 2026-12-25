import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/guard";
import { disconnectGoogleAccount } from "@/lib/integrations/google-oauth";
import { writeAuditLog } from "@/lib/memory/repository";

export async function POST() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    await disconnectGoogleAccount(auth.ownerId);
    await writeAuditLog(auth.ownerId, "google_oauth_disconnect", "executed", "Disconnected Google account");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Disconnect failed." },
      { status: 500 }
    );
  }
}
