import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import {
  getActiveStorageMode,
  getSettings,
  updateSettings,
  writeAuditLog,
} from "@/lib/memory/repository";
import { getConnectedGoogleEmail } from "@/lib/integrations/google-oauth";
import { buildIntegrationStatuses } from "@/lib/utils/env";

const SettingsPatchSchema = z.object({
  owner_name: z.string().min(1).max(60).optional(),
  language: z.enum(["en-IN", "en-US", "hi-IN", "auto"]).optional(),
  voice_id: z.string().min(1).max(100).optional(),
  voice_provider: z.enum(["elevenlabs", "browser", "auto"]).optional(),
  auto_speak: z.boolean().optional(),
  wake_phrase_enabled: z.boolean().optional(),
  wake_phrase: z.string().min(2).max(40).optional(),
  sarcasm_level: z.enum(["minimal", "balanced", "high"]).optional(),
  response_style: z.enum(["concise", "detailed"]).optional(),
  timezone: z.string().min(1).max(80).optional(),
  laptop_control_enabled: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const [settings, googleEmail] = await Promise.all([
    getSettings(auth.ownerId),
    getConnectedGoogleEmail(auth.ownerId),
  ]);

  return NextResponse.json({
    ok: true,
    settings,
    storageMode: getActiveStorageMode(),
    googleEmail,
    integrations: buildIntegrationStatuses(googleEmail),
  });
}

export async function PATCH(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = SettingsPatchSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }
    const updated = await updateSettings(auth.ownerId, parsed.data);
    await writeAuditLog(auth.ownerId, "update_settings", "executed", "Updated ULTRON preferences");
    return NextResponse.json({ ok: true, settings: updated });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to save settings." },
      { status: 500 }
    );
  }
}
