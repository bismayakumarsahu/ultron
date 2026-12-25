import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/guard";
import { listElevenLabsVoices } from "@/lib/voice/elevenlabs";

export async function GET() {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const data = await listElevenLabsVoices();
  return NextResponse.json({ ok: true, ...data });
}
