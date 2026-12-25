import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import {
  deleteConversation,
  listConversations,
  listMessages,
  updateConversation,
} from "@/lib/memory/repository";
import { summarizeConversation } from "@/lib/ai/summarizer";

export async function GET(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (id) {
      const messages = await listMessages(auth.ownerId, id);
      return NextResponse.json({ ok: true, messages });
    }
    const conversations = await listConversations(auth.ownerId);
    return NextResponse.json({ ok: true, conversations });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load conversations." },
      { status: 500 }
    );
  }
}

const SummarizeSchema = z.object({
  conversationId: z.string().min(1),
});

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = SummarizeSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Invalid conversationId." }, { status: 400 });
    }
    const messages = await listMessages(auth.ownerId, parsed.data.conversationId);
    const summary = await summarizeConversation(messages);
    await updateConversation(auth.ownerId, parsed.data.conversationId, { summary });
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Summarization failed." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ ok: false, error: "Conversation id required." }, { status: 400 });
  }
  const ok = await deleteConversation(auth.ownerId, id);
  return NextResponse.json({ ok });
}
