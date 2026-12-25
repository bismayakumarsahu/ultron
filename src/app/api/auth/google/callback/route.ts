import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/guard";
import { exchangeAndStoreGoogleCode } from "@/lib/integrations/google-oauth";
import { writeAuditLog } from "@/lib/memory/repository";
import { serverEnv } from "@/lib/utils/env";

export async function GET(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  if (error) {
    return NextResponse.redirect(
      `${serverEnv.appUrl}/?tab=settings&oauth_error=${encodeURIComponent(error)}`
    );
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("ultron_google_oauth_state")?.value;
  cookieStore.delete("ultron_google_oauth_state");

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(
      `${serverEnv.appUrl}/?tab=settings&oauth_error=${encodeURIComponent("Invalid OAuth state. Please try connecting again.")}`
    );
  }

  try {
    const { email } = await exchangeAndStoreGoogleCode(auth.ownerId, code);
    await writeAuditLog(
      auth.ownerId,
      "google_oauth_connect",
      "executed",
      `Connected Google account ${email ?? "(authorized)"}`
    );
    return NextResponse.redirect(`${serverEnv.appUrl}/?tab=settings&oauth_success=1`);
  } catch (err) {
    const msg = encodeURIComponent(err instanceof Error ? err.message : "OAuth exchange failed.");
    return NextResponse.redirect(`${serverEnv.appUrl}/?tab=settings&oauth_error=${msg}`);
  }
}
