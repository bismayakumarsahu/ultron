import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { createMemory, listMemories } from "@/lib/memory/repository";
import type { MemoryCategory } from "@/lib/db/types";

const CreateMemorySchema = z.object({
  category: z.enum(["profile", "preference", "project", "fact", "command", "reminder", "note"]),
  title: z.string().min(1).max(160),
  content: z.string().min(1).max(4000),
  tags: z.array(z.string()).optional(),
  importance: z.number().min(1).max(5).optional(),
});

export async function GET(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category") as MemoryCategory | null;
    const search = searchParams.get("search") ?? undefined;
    const memories = await listMemories(auth.ownerId, {
      category: category || undefined,
      search,
    });
    return NextResponse.json({ ok: true, memories });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load memories." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = CreateMemorySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }
    const memory = await createMemory(auth.ownerId, {
      ...parsed.data,
      source: "manual",
    });
    return NextResponse.json({ ok: true, memory }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save memory.";
    return NextResponse.json(
      { ok: false, error: msg },
      { status: msg.startsWith("Blocked for security") ? 400 : 500 }
    );
  }
}
