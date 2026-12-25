"use client";

import { useEffect, useState } from "react";
import { Youtube, Search, ExternalLink, Eye, Users, Film } from "lucide-react";
import type { YouTubeChannelDTO, YouTubeVideoDTO } from "@/lib/integrations/youtube";

export function YouTubeView() {
  const [query, setQuery] = useState("Python full tutorial");
  const [videos, setVideos] = useState<YouTubeVideoDTO[]>([]);
  const [channel, setChannel] = useState<YouTubeChannelDTO | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function searchVideos(q: string) {
    if (!q.trim()) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/google/youtube?mode=search&q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (data.ok) setVideos(data.videos ?? []);
      else setError(data.error || "YouTube API not configured.");
    } catch {
      setError("Failed to contact YouTube API.");
    } finally {
      setLoading(false);
    }
  }

  async function loadChannel() {
    try {
      const res = await fetch("/api/google/youtube?mode=channel");
      const data = await res.json();
      if (data.ok && data.channel) setChannel(data.channel);
    } catch {
      // Optional authorized channel stats
    }
  }

  useEffect(() => {
    loadChannel();
  }, []);

  return (
    <div className="space-y-5">
      {channel && (
        <div className="glass-panel rounded-2xl p-5 flex flex-col sm:flex-row items-center gap-4">
          {channel.thumbnail && (
            <img src={channel.thumbnail} alt={channel.title} className="h-16 w-16 rounded-full border border-orange-400/50" />
          )}
          <div className="flex-1 text-center sm:text-left">
            <div className="text-xs font-mono text-orange-300">AUTHORIZED CHANNEL</div>
            <h3 className="text-lg font-bold text-white">{channel.title}</h3>
          </div>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="rounded-xl bg-black/40 border border-white/10 px-4 py-2">
              <Users className="h-3.5 w-3.5 text-sky-400 mx-auto mb-1" />
              <div className="text-sm font-bold text-white">{Number(channel.subscriberCount).toLocaleString()}</div>
              <div className="text-[10px] text-slate-400">Subscribers</div>
            </div>
            <div className="rounded-xl bg-black/40 border border-white/10 px-4 py-2">
              <Eye className="h-3.5 w-3.5 text-orange-400 mx-auto mb-1" />
              <div className="text-sm font-bold text-white">{Number(channel.viewCount).toLocaleString()}</div>
              <div className="text-[10px] text-slate-400">Total Views</div>
            </div>
            <div className="rounded-xl bg-black/40 border border-white/10 px-4 py-2">
              <Film className="h-3.5 w-3.5 text-emerald-400 mx-auto mb-1" />
              <div className="text-sm font-bold text-white">{Number(channel.videoCount).toLocaleString()}</div>
              <div className="text-[10px] text-slate-400">Videos</div>
            </div>
          </div>
        </div>
      )}

      <div className="glass-panel rounded-2xl p-5">
        <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
          <Youtube className="h-5 w-5 text-orange-400" />
          YouTube Intelligence & Video Search
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            searchVideos(query);
          }}
          className="flex gap-2"
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tutorials, talks, channels..."
            className="hud-input flex-1 rounded-xl px-4 py-2.5 text-sm"
          />
          <button type="submit" disabled={loading} className="btn-ultron rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center gap-1.5">
            <Search className="h-4 w-4" />
            {loading ? "Searching..." : "Search"}
          </button>
        </form>
        {error && (
          <div className="mt-3 rounded-xl bg-amber-500/10 border border-amber-400/30 p-3 text-xs text-amber-200">
            {error}
          </div>
        )}
      </div>

      {videos.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {videos.map((v) => (
            <a
              key={v.id}
              href={v.url}
              target="_blank"
              rel="noreferrer"
              className="glass-panel rounded-2xl overflow-hidden group hover:border-orange-400/50 transition-colors flex flex-col"
            >
              {v.thumbnail && (
                <img src={v.thumbnail} alt={v.title} className="w-full h-40 object-cover" />
              )}
              <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white line-clamp-2 group-hover:text-orange-300">
                    {v.title}
                  </h3>
                  <p className="text-xs text-sky-300 mt-1">{v.channelTitle}</p>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>{v.viewCount ? `${Number(v.viewCount).toLocaleString()} views` : "YouTube"}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
