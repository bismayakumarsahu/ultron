import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth/session";

export type AuthSuccess = { ok: true; ownerId: string; authBypassed: boolean };
export type AuthFailure = { ok: false; response: NextResponse };

export async function requireOwner(): Promise<AuthSuccess | AuthFailure> {
  const session = await getSessionFromCookies();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Authentication required. Please sign in to ULTRON." },
        { status: 401 }
      ),
    };
  }
  return { ok: true, ownerId: session.ownerId, authBypassed: session.authBypassed };
}
