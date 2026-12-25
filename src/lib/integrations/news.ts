import { serverEnv } from "@/lib/utils/env";

export interface NewsArticle {
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  snippet: string;
}

function decodeXml(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function parseRssItems(xml: string, source: string, limit = 6): NewsArticle[] {
  const items: NewsArticle[] = [];
  const matches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const match of matches) {
    const block = match[1];
    const title = decodeXml(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "");
    const link = decodeXml(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? "");
    const pubDate = decodeXml(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? "");
    const desc = decodeXml(block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] ?? "");
    if (title && link) {
      items.push({
        title,
        url: link,
        source,
        publishedAt: pubDate || new Date().toISOString(),
        snippet: desc.slice(0, 220),
      });
    }
    if (items.length >= limit) break;
  }
  return items;
}

export async function searchWebAndNews(query?: string, limit = 10): Promise<{
  provider: string;
  articles: NewsArticle[];
}> {
  const q = query?.trim();

  if (q && serverEnv.tavilyApiKey) {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: serverEnv.tavilyApiKey,
        query: q,
        search_depth: "basic",
        max_results: Math.min(limit, 8),
      }),
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as {
        results?: Array<{ title: string; url: string; content: string; published_date?: string }>;
      };
      return {
        provider: "Tavily Live Web Search",
        articles: (data.results ?? []).map((r) => ({
          title: r.title,
          url: r.url,
          source: new URL(r.url).hostname.replace(/^www\./, ""),
          publishedAt: r.published_date ?? "",
          snippet: r.content.slice(0, 260),
        })),
      };
    }
  }

  // Real live RSS feeds (works with zero API keys!)
  const feeds = [
    { name: "Hacker News", url: "https://news.ycombinator.com/rss" },
    { name: "TechCrunch", url: "https://techcrunch.com/feed/" },
    { name: "The Verge", url: "https://www.theverge.com/rss/index.xml" },
  ];

  const results = await Promise.allSettled(
    feeds.map(async (feed) => {
      const res = await fetch(feed.url, {
        headers: { "User-Agent": "UltronAssistant/1.0" },
        cache: "no-store",
      });
      if (!res.ok) return [];
      const xml = await res.text();
      return parseRssItems(xml, feed.name, 8);
    })
  );

  let articles: NewsArticle[] = [];
  for (const r of results) {
    if (r.status === "fulfilled") articles.push(...r.value);
  }

  if (q) {
    const terms = q.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
    const filtered = articles.filter((a) =>
      terms.some(
        (t) => a.title.toLowerCase().includes(t) || a.snippet.toLowerCase().includes(t)
      )
    );
    if (filtered.length > 0) articles = filtered;
  }

  return {
    provider: serverEnv.tavilyApiKey ? "Live Tech RSS" : "Live Tech RSS (Hacker News, TechCrunch, The Verge)",
    articles: articles.slice(0, limit),
  };
}
