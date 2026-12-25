import { google } from "googleapis";
import { decryptSecret, encryptSecret } from "@/lib/auth/crypto";
import {
  deleteOAuthToken,
  getOAuthToken,
  saveOAuthToken,
} from "@/lib/memory/repository";
import { isGoogleOAuthConfigured, serverEnv } from "@/lib/utils/env";

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/youtube.readonly",
];

export function createOAuth2Client() {
  return new google.auth.OAuth2(
    serverEnv.googleClientId,
    serverEnv.googleClientSecret,
    serverEnv.googleRedirectUri
  );
}

export function buildGoogleAuthUrl(state: string): string {
  if (!isGoogleOAuthConfigured()) {
    throw new Error(
      "Google OAuth is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local."
    );
  }
  const client = createOAuth2Client();
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: GOOGLE_SCOPES,
    state,
    include_granted_scopes: true,
  });
}

export async function exchangeAndStoreGoogleCode(
  ownerId: string,
  code: string
): Promise<{ email: string | null }> {
  const client = createOAuth2Client();
  const { tokens } = await client.getToken(code);
  if (!tokens.access_token) {
    throw new Error("Google did not return an access token.");
  }
  client.setCredentials(tokens);

  let email: string | null = null;
  try {
    const oauth2 = google.oauth2({ version: "v2", auth: client });
    const me = await oauth2.userinfo.get();
    email = me.data.email ?? null;
  } catch {
    email = null;
  }

  await saveOAuthToken({
    owner_id: ownerId,
    provider: "google",
    account_email: email,
    scopes: tokens.scope ?? GOOGLE_SCOPES.join(" "),
    encrypted_access_token: encryptSecret(tokens.access_token),
    encrypted_refresh_token: tokens.refresh_token
      ? encryptSecret(tokens.refresh_token)
      : null,
    expiry_date: tokens.expiry_date ?? null,
    updated_at: new Date().toISOString(),
  });

  return { email };
}

export async function getAuthorizedGoogleClient(ownerId: string) {
  if (!isGoogleOAuthConfigured()) {
    throw new Error("Google OAuth is not configured on the server.");
  }
  const stored = await getOAuthToken(ownerId, "google");
  if (!stored) {
    throw new Error("Google account is not connected yet. Authorize it in Settings.");
  }

  const client = createOAuth2Client();
  client.setCredentials({
    access_token: decryptSecret(stored.encrypted_access_token),
    refresh_token: stored.encrypted_refresh_token
      ? decryptSecret(stored.encrypted_refresh_token)
      : undefined,
    expiry_date: stored.expiry_date ?? undefined,
  });

  client.on("tokens", async (nextTokens) => {
    try {
      await saveOAuthToken({
        ...stored,
        encrypted_access_token: nextTokens.access_token
          ? encryptSecret(nextTokens.access_token)
          : stored.encrypted_access_token,
        encrypted_refresh_token: nextTokens.refresh_token
          ? encryptSecret(nextTokens.refresh_token)
          : stored.encrypted_refresh_token,
        expiry_date: nextTokens.expiry_date ?? stored.expiry_date,
        updated_at: new Date().toISOString(),
      });
    } catch {
      // Non-fatal background refresh persistence error
    }
  });

  return { client, email: stored.account_email };
}

export async function getConnectedGoogleEmail(ownerId: string): Promise<string | null> {
  try {
    const token = await getOAuthToken(ownerId, "google");
    return token?.account_email ?? (token ? "Connected" : null);
  } catch {
    return null;
  }
}

export async function disconnectGoogleAccount(ownerId: string): Promise<void> {
  const stored = await getOAuthToken(ownerId, "google");
  if (stored && isGoogleOAuthConfigured()) {
    try {
      const client = createOAuth2Client();
      await client.revokeToken(decryptSecret(stored.encrypted_access_token));
    } catch {
      // Token may already be expired/revoked
    }
  }
  await deleteOAuthToken(ownerId, "google");
}
