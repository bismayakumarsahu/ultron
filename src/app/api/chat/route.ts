import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { runUltronBrain } from "@/lib/ai/brain";

const ChatSchema = z.object({
  message: z.string().min(1).max(8000),
  conversationId: z.string().uuid().optional(),
});

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = ChatSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Please provide a valid message." },
        { status: 400 }
      );
    }

    const result = await runUltronBrain({
      ownerId: auth.ownerId,
      message: parsed.data.message.trim(),
      conversationId: parsed.data.conversationId,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "AI Brain encountered an error." },
      { status: 500 }
    );
  }
}
