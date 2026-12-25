import { google } from "googleapis";
import { getAuthorizedGoogleClient } from "@/lib/integrations/google-oauth";
import { serverEnv } from "@/lib/utils/env";

export interface YouTubeVideoDTO {
  id: string;
  title: string;
  channelTitle: string;
  publishedAt: string;
  description: string;
  thumbnail: string | null;
  url: string;
  viewCount?: string;
  likeCount?: string;
}

export interface YouTubeChannelDTO {
  id: string;
  title: string;
  description: string;
  subscriberCount: string;
  videoCount: string;
  viewCount: string;
  thumbnail: string | null;
}

async function getYouTubeClient(ownerId: string, requireOAuth = false) {
  try {
    const { client } = await getAuthorizedGoogleClient(ownerId);
    return google.youtube({ version: "v3", auth: client });
  } catch (err) {
    if (requireOAuth) throw err;
    if (serverEnv.youtubeApiKey) {
      return google.youtube({ version: "v3", auth: serverEnv.youtubeApiKey });
    }
    throw new Error(
      "YouTube integration not configured. Connect Google OAuth in Settings or add YOUTUBE_API_KEY in .env.local."
    );
  }
}

export async function searchYouTubeVideos(
  ownerId: string,
  query: string,
  maxResults = 10
): Promise<YouTubeVideoDTO[]> {
  const youtube = await getYouTubeClient(ownerId, false);
  const res = await youtube.search.list({
    part: ["snippet"],
    q: query,
    type: ["video"],
    maxResults: Math.min(20, Math.max(1, maxResults)),
  });

  const videoIds = (res.data.items ?? [])
    .map((item) => item.id?.videoId)
    .filter(Boolean) as string[];

  const statsMap = new Map<string, { viewCount?: string; likeCount?: string }>();
  if (videoIds.length > 0) {
    try {
      const statsRes = await youtube.videos.list({
        part: ["statistics"],
        id: videoIds,
      });
      for (const v of statsRes.data.items ?? []) {
        if (v.id) {
          statsMap.set(v.id, {
            viewCount: v.statistics?.viewCount ?? undefined,
            likeCount: v.statistics?.likeCount ?? undefined,
          });
        }
      }
    } catch {
      // Non-fatal
    }
  }

  return (res.data.items ?? [])
    .map((item) => {
      const id = item.id?.videoId;
      if (!id) return null;
      const stats = statsMap.get(id);
      return {
        id,
        title: item.snippet?.title ?? "Untitled Video",
        channelTitle: item.snippet?.channelTitle ?? "",
        publishedAt: item.snippet?.publishedAt ?? "",
        description: item.snippet?.description ?? "",
        thumbnail:
          item.snippet?.thumbnails?.medium?.url ??
          item.snippet?.thumbnails?.default?.url ??
          null,
        url: `https://www.youtube.com/watch?v=${id}`,
        viewCount: stats?.viewCount,
        likeCount: stats?.likeCount,
      } satisfies YouTubeVideoDTO;
    })
    .filter(Boolean) as YouTubeVideoDTO[];
}

export async function getMyYouTubeChannel(ownerId: string): Promise<YouTubeChannelDTO | null> {
  const youtube = await getYouTubeClient(ownerId, true);
  const res = await youtube.channels.list({
    part: ["snippet", "statistics"],
    mine: true,
  });
  const ch = res.data.items?.[0];
  if (!ch || !ch.id) return null;
  return {
    id: ch.id,
    title: ch.snippet?.title ?? "My Channel",
    description: ch.snippet?.description ?? "",
    subscriberCount: ch.statistics?.subscriberCount ?? "0",
    videoCount: ch.statistics?.videoCount ?? "0",
    viewCount: ch.statistics?.viewCount ?? "0",
    thumbnail: ch.snippet?.thumbnails?.medium?.url ?? null,
  };
}
