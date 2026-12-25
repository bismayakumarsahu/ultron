import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { createTask, listTasks } from "@/lib/memory/repository";
import type { TaskStatus } from "@/lib/db/types";

const CreateTaskSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).nullable().optional(),
  priority: z.enum(["low", "medium", "high", "critical"]).optional(),
  category: z.string().max(60).optional(),
  due_at: z.string().nullable().optional(),
  reminder_at: z.string().nullable().optional(),
});

export async function GET(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") as TaskStatus | null;
    const tasks = await listTasks(auth.ownerId, status || undefined);
    return NextResponse.json({ ok: true, tasks });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load tasks." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = CreateTaskSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }
    const task = await createTask(auth.ownerId, parsed.data);
    return NextResponse.json({ ok: true, task }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to create task." },
      { status: 500 }
    );
  }
}
