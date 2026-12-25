import { NextResponse } from "next/server";
import { getActiveStorageMode } from "@/lib/memory/repository";
import { getConnectedGoogleEmail } from "@/lib/integrations/google-oauth";
import { DEFAULT_OWNER_ID } from "@/lib/auth/session";
import { buildIntegrationStatuses } from "@/lib/utils/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const googleEmail = await getConnectedGoogleEmail(DEFAULT_OWNER_ID);
  const integrations = buildIntegrationStatuses(googleEmail);
  return NextResponse.json({
    ok: true,
    service: "ULTRON Personal AI OS",
    timestamp: new Date().toISOString(),
    storageMode: getActiveStorageMode(),
    integrations: integrations.map((i) => ({
      id: i.id,
      configured: i.configured,
      connected: i.connected,
      mode: i.mode,
    })),
  });
}
