import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/guard";
import { getMyYouTubeChannel, searchYouTubeVideos } from "@/lib/integrations/youtube";

export async function GET(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") || "search";
  const query = searchParams.get("q") || "";

  try {
    if (mode === "channel") {
      const channel = await getMyYouTubeChannel(auth.ownerId);
      return NextResponse.json({ ok: true, channel });
    }
    if (!query.trim()) {
      return NextResponse.json({ ok: true, videos: [] });
    }
    const videos = await searchYouTubeVideos(auth.ownerId, query.trim(), 12);
    return NextResponse.json({ ok: true, videos });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "YouTube API error.";
    const notConfigured =
      msg.toLowerCase().includes("not configured") || msg.toLowerCase().includes("not connected");
    return NextResponse.json(
      { ok: false, configured: !notConfigured, error: msg, videos: [], channel: null },
      { status: notConfigured ? 200 : 500 }
    );
  }
}
