import { NextResponse } from "next/server";
import { getSessionFromCookies, isAuthConfigured } from "@/lib/auth/session";
import { getActiveStorageMode, getSettings } from "@/lib/memory/repository";
import { getConnectedGoogleEmail } from "@/lib/integrations/google-oauth";
import { buildIntegrationStatuses } from "@/lib/utils/env";

export async function GET() {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({
        ok: true,
        authenticated: false,
        authConfigured: isAuthConfigured(),
      });
    }

    const [settings, googleEmail] = await Promise.all([
      getSettings(session.ownerId),
      getConnectedGoogleEmail(session.ownerId),
    ]);

    return NextResponse.json({
      ok: true,
      authenticated: true,
      authConfigured: isAuthConfigured(),
      authBypassed: session.authBypassed,
      storageMode: getActiveStorageMode(),
      googleEmail,
      settings,
      integrations: buildIntegrationStatuses(googleEmail),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Session check failed." },
      { status: 500 }
    );
  }
}
