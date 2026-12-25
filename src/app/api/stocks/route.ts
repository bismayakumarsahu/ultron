import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/guard";
import { fetchStockData } from "@/lib/integrations/stocks";
import { generateStockResearchReport } from "@/lib/ai/summarizer";
import { serverEnv } from "@/lib/utils/env";

export async function GET(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const symbol = searchParams.get("symbol") || "NVDA";
  const rangeRaw = searchParams.get("range") || "3mo";
  const range = (["1mo", "3mo", "6mo", "1y"].includes(rangeRaw) ? rangeRaw : "3mo") as
    | "1mo"
    | "3mo"
    | "6mo"
    | "1y";
  const withReport = searchParams.get("report") === "1";

  try {
    const stock = await fetchStockData(symbol, range);
    let report: string | null = null;
    if (withReport) {
      if (!serverEnv.geminiApiKey) {
        report = "Configure `GEMINI_API_KEY` in `.env.local` to generate AI equity research briefs.";
      } else {
        report = await generateStockResearchReport({
          ...stock,
          history: stock.history.slice(-20),
        });
      }
    }
    return NextResponse.json({ ok: true, stock, report });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Stock data lookup failed." },
      { status: 502 }
    );
  }
}
