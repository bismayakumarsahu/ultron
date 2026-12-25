import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { deleteMemory, updateMemory } from "@/lib/memory/repository";

const UpdateMemorySchema = z.object({
  category: z.enum(["profile", "preference", "project", "fact", "command", "reminder", "note"]).optional(),
  title: z.string().min(1).max(160).optional(),
  content: z.string().min(1).max(4000).optional(),
  tags: z.array(z.string()).optional(),
  importance: z.number().min(1).max(5).optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const parsed = UpdateMemorySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }
    const updated = await updateMemory(auth.ownerId, id, parsed.data);
    if (!updated) {
      return NextResponse.json({ ok: false, error: "Memory not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, memory: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Update failed.";
    return NextResponse.json(
      { ok: false, error: msg },
      { status: msg.startsWith("Blocked for security") ? 400 : 500 }
    );
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const ok = await deleteMemory(auth.ownerId, id);
  if (!ok) {
    return NextResponse.json({ ok: false, error: "Memory not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
