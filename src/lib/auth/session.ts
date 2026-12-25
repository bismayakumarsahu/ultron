import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { serverEnv } from "@/lib/utils/env";
import { timingSafeEqualString } from "@/lib/auth/crypto";

export const SESSION_COOKIE_NAME = "ultron_session";
export const DEFAULT_OWNER_ID = "owner";

function getJwtSecret(): Uint8Array {
  const raw =
    serverEnv.sessionSecret ||
    crypto
      .createHash("sha256")
      .update(`ultron-session-${serverEnv.ownerPassword || "dev-only"}`)
      .digest("hex");
  return new TextEncoder().encode(raw);
}

export function isAuthConfigured(): boolean {
  return Boolean(serverEnv.ownerPassword);
}

export function verifyOwnerPassword(input: string): boolean {
  if (!serverEnv.ownerPassword) return false;
  return timingSafeEqualString(input.trim(), serverEnv.ownerPassword);
}

export async function createSessionToken(ownerId = DEFAULT_OWNER_ID): Promise<string> {
  return new SignJWT({ sub: ownerId, role: "owner" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function createDeviceToken(params: {
  ownerId: string;
  deviceId: string;
  platform: "android" | "windows" | "web";
  tokenVersion: number;
  expiresIn?: string;
}): Promise<string> {
  return new SignJWT({
    sub: params.ownerId,
    role: "device",
    device_id: params.deviceId,
    platform: params.platform,
    tv: params.tokenVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(params.expiresIn ?? "24h")
    .sign(getJwtSecret());
}

export async function verifyDeviceToken(token: string): Promise<{
  ownerId: string;
  deviceId: string;
  platform: "android" | "windows" | "web";
  tokenVersion: number;
} | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.sub !== "string" ||
      payload.role !== "device" ||
      typeof payload.device_id !== "string" ||
      typeof payload.tv !== "number"
    ) {
      return null;
    }
    const platform =
      payload.platform === "android" || payload.platform === "windows" || payload.platform === "web"
        ? payload.platform
        : "android";
    return {
      ownerId: payload.sub,
      deviceId: payload.device_id,
      platform,
      tokenVersion: payload.tv,
    };
  } catch {
    return null;
  }
}

export async function verifySessionToken(token: string): Promise<{ ownerId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (typeof payload.sub !== "string" || payload.role !== "owner") return null;
    return { ownerId: payload.sub };
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: serverEnv.isProduction && serverEnv.appUrl.startsWith("https://"),
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSessionFromCookies(): Promise<{ ownerId: string; authBypassed: boolean } | null> {
  // On local dev with no password set yet, allow single-owner onboarding while flagging in UI
  if (!isAuthConfigured() && !serverEnv.isProduction) {
    return { ownerId: DEFAULT_OWNER_ID, authBypassed: true };
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const verified = await verifySessionToken(token);
  if (!verified) return null;
  return { ownerId: verified.ownerId, authBypassed: false };
}
