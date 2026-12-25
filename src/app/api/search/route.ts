import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/guard";
import { searchWebAndNews } from "@/lib/integrations/news";

export async function GET(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || undefined;
  const limit = Math.min(20, Math.max(1, Number(searchParams.get("limit") ?? 10)));

  try {
    const result = await searchWebAndNews(q, limit);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "News lookup failed." },
      { status: 502 }
    );
  }
}
