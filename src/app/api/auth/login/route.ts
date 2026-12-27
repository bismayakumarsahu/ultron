import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createSessionToken,
  isAuthConfigured,
  setSessionCookie,
  verifyOwnerPassword,
} from "@/lib/auth/session";
import { checkRateLimit, extractClientKey } from "@/lib/auth/rate-limit";
import { serverEnv } from "@/lib/utils/env";

const LoginSchema = z.object({
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const rate = checkRateLimit(extractClientKey(req, "login"), 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { ok: false, error: `Too many login attempts. Try again in ${rate.retryAfterSeconds}s.` },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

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
