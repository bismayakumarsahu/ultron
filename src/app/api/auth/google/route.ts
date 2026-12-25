import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/guard";
import { buildGoogleAuthUrl } from "@/lib/integrations/google-oauth";
import { serverEnv } from "@/lib/utils/env";

export async function GET() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const state = crypto.randomBytes(24).toString("hex");
    const cookieStore = await cookies();
    cookieStore.set("ultron_google_oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure: serverEnv.isProduction && serverEnv.appUrl.startsWith("https://"),
      path: "/",
      maxAge: 600,
    });
    const url = buildGoogleAuthUrl(state);
    return NextResponse.redirect(url);
  } catch (err) {
    const msg = encodeURIComponent(err instanceof Error ? err.message : "OAuth error");
    return NextResponse.redirect(`${serverEnv.appUrl}/?tab=settings&oauth_error=${msg}`);
  }
}
