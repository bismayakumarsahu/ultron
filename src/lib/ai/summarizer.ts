import { generateWithFallback } from "@/lib/ai/gemini";
import { serverEnv } from "@/lib/utils/env";
import type { ChatMessage } from "@/lib/db/types";

export async function summarizeConversation(messages: ChatMessage[]): Promise<string> {
  if (!messages.length) return "Empty conversation.";
  const transcript = messages
    .slice(-40)
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join("\n");

  const res = await generateWithFallback({
    model: serverEnv.geminiModel,
    contents: `Summarize the following conversation between the owner and ULTRON in 3-5 crisp bullet points capturing decisions, tasks, preferences, and open questions:\n\n${transcript}`,
  });

  return res.text?.trim() || "Unable to produce summary.";
}

export async function summarizeEmailsWithGemini(
  emails: Array<{ from: string; subject: string; snippet: string; date: string; unread: boolean }>
): Promise<string> {
  if (!emails.length) return "Inbox is currently empty.";
  const formatted = emails
    .map(
      (e, i) =>
        `${i + 1}. [${e.unread ? "UNREAD" : "READ"}] From: ${e.from} | Subject: ${e.subject} | Date: ${e.date}\n   Preview: ${e.snippet}`
    )
    .join("\n");

  const res = await generateWithFallback({
    model: serverEnv.geminiModel,
    contents: `Act as ULTRON. Prioritize and summarize these emails for your owner in a crisp executive brief. Highlight urgent items, items needing replies, and safe noise to ignore:\n\n${formatted}`,
  });
  return res.text?.trim() || "Unable to summarize emails.";
}

export async function summarizeMeetingTranscript(params: {
  title: string;
  transcript: string;
  prepNotes?: string | null;
}): Promise<{ summary: string; actionItems: string[] }> {
  const res = await generateWithFallback({
    model: serverEnv.geminiModel,
    contents: `Summarize the following meeting cleanly and return strict JSON with keys "summary" (string) and "actionItems" (array of short strings).\nMeeting Title: ${params.title}\nPrep Notes: ${params.prepNotes || "None"}\nTranscript/Notes:\n${params.transcript}`,
    config: { responseMimeType: "application/json" },
  });
  const text = res.text?.trim() || "{}";
  try {
    const parsed = JSON.parse(text) as { summary?: string; actionItems?: string[] };
    return {
      summary: parsed.summary || "Summary generated.",
      actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems.map(String) : [],
    };
  } catch {
    return { summary: text, actionItems: [] };
  }
}

export async function generateStockResearchReport(stockJson: Record<string, unknown>): Promise<string> {
  const res = await generateWithFallback({
    model: serverEnv.geminiModel,
    contents: `Act as ULTRON, a razor-sharp equity research analyst. Write a concise, well-structured research brief in Markdown based ONLY on the live market data below. Do NOT invent unprovided numbers, do NOT give personalized buy/sell advice, and include a 1-line research-only disclaimer.\n\nData:\n${JSON.stringify(stockJson, null, 2)}`,
  });
  return res.text?.trim() || "Unable to generate stock report.";
}
