import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createSessionToken,
  isAuthConfigured,
  setSessionCookie,
  verifyOwnerPassword,
} from "@/lib/auth/session";
import { serverEnv } from "@/lib/utils/env";

const LoginSchema = z.object({
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    if (!isAuthConfigured()) {
      if (serverEnv.isProduction) {
        return NextResponse.json(
          { ok: false, error: "ULTRON_OWNER_PASSWORD is not configured on the server." },
          { status: 500 }
        );
      }
      const token = await createSessionToken();
      await setSessionCookie(token);
      return NextResponse.json({ ok: true, devMode: true });
    }

    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Passcode is required." }, { status: 400 });
    }

    if (!verifyOwnerPassword(parsed.data.password)) {
      return NextResponse.json({ ok: false, error: "Invalid passcode." }, { status: 401 });
    }

    const token = await createSessionToken();
    await setSessionCookie(token);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Login failed." },
      { status: 500 }
    );
  }
}
