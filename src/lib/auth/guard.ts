import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionFromCookies, verifyDeviceToken } from "@/lib/auth/session";
import { getDevice } from "@/lib/devices/repository";

export type AuthSuccess = {
  ok: true;
  ownerId: string;
  authBypassed: boolean;
  deviceId?: string;
  authType: "cookie" | "device_bearer";
};
export type AuthFailure = { ok: false; response: NextResponse };

async function tryDeviceBearerAuth(): Promise<AuthSuccess | null> {
  const hdrs = await headers();
  const authHeader = hdrs.get("authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const claims = await verifyDeviceToken(token);
  if (!claims) return null;

  // Verify the device still exists, is not revoked, and token_version matches
  const device = await getDevice(claims.ownerId, claims.deviceId);
  if (!device || device.revoked_at || device.token_version !== claims.tokenVersion) {
    return null;
  }

  return {
    ok: true,
    ownerId: claims.ownerId,
    authBypassed: false,
    deviceId: device.id,
    authType: "device_bearer",
  };
}

/**
 * Authenticates either a web dashboard owner cookie OR a valid, non-revoked
 * device Bearer JWT (used by Android and Windows companion apps).
 */
export async function requireOwner(): Promise<AuthSuccess | AuthFailure> {
  const deviceAuth = await tryDeviceBearerAuth();
  if (deviceAuth) return deviceAuth;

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
  return {
    ok: true,
    ownerId: session.ownerId,
    authBypassed: session.authBypassed,
    authType: "cookie",
  };
}

/**
 * Strictly requires a valid, non-revoked device Bearer JWT. Never bypasses auth.
 */
export async function requireDevice(): Promise<AuthSuccess | AuthFailure> {
  const deviceAuth = await tryDeviceBearerAuth();
  if (!deviceAuth || !deviceAuth.deviceId) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Valid paired device token required." },
        { status: 401 }
      ),
    };
  }
  return deviceAuth;
}
