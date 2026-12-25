import type { MemoryItem } from "@/lib/db/types";

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "have", "what", "when",
  "where", "which", "your", "about", "into", "will", "would", "could", "should",
  "ultron", "hey", "please", "tell", "give", "make", "show", "today", "tomorrow",
  "mere", "mera", "meri", "kya", "hai", "hain", "ko", "ka", "ki", "se", "me", "par",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

/**
 * Ranks memories by semantic token overlap, category relevance, importance,
 * and recency so ULTRON recalls the most useful context within token budgets.
 */
export function retrieveRelevantMemories(
  memories: MemoryItem[],
  query: string,
  limit = 8
): MemoryItem[] {
  if (!memories.length) return [];
  const queryTokens = new Set(tokenize(query));
  const now = Date.now();

  const scored = memories.map((memory) => {
    let score = memory.importance * 1.4;

    // Profile & preferences always get a gentle boost
    if (memory.category === "profile") score += 2.8;
    if (memory.category === "preference") score += 1.9;
    if (memory.category === "project") score += 1.0;

    if (queryTokens.size > 0) {
      const titleTokens = tokenize(memory.title);
      const bodyTokens = tokenize(`${memory.content} ${memory.tags.join(" ")}`);
      for (const t of titleTokens) {
        if (queryTokens.has(t)) score += 4.5;
      }
      for (const t of bodyTokens) {
        if (queryTokens.has(t)) score += 2.0;
      }
      const lowerQuery = query.toLowerCase();
      if (lowerQuery.includes(memory.title.toLowerCase()) && memory.title.length >= 3) {
        score += 6;
      }
    }

    // Recency bonus (decays over 30 days)
    const ageDays = Math.max(0, (now - new Date(memory.updated_at).getTime()) / 86_400_000);
    score += Math.max(0, 1.5 - ageDays / 20);

    return { memory, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.memory);
}
