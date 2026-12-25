import { serverEnv } from "@/lib/utils/env";

export interface StockPoint {
  date: string;
  close: number;
  volume?: number;
}

export interface StockResearchData {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  high52Week?: number;
  low52Week?: number;
  marketCap?: number;
  peRatio?: string;
  sector?: string;
  history: StockPoint[];
  source: string;
  disclaimer: string;
}

export async function fetchStockData(
  rawSymbol: string,
  range: "1mo" | "3mo" | "6mo" | "1y" = "3mo"
): Promise<StockResearchData> {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!/^[A-Z0-9.^=-]{1,15}$/.test(symbol)) {
    throw new Error("Invalid ticker symbol. Example: AAPL, MSFT, NVDA, TSLA, RELIANCE.NS, TCS.NS");
  }

  const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?range=${range}&interval=1d`;

  const res = await fetch(chartUrl, {
    headers: { "User-Agent": "Mozilla/5.0 UltronAssistant/1.0" },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Market data request failed (${res.status}) for ${symbol}.`);
  }

  const json = (await res.json()) as {
    chart?: {
      result?: Array<{
        meta?: {
          symbol?: string;
          longName?: string;
          shortName?: string;
          exchangeName?: string;
          currency?: string;
          regularMarketPrice?: number;
          chartPreviousClose?: number;
          previousClose?: number;
          fiftyTwoWeekHigh?: number;
          fiftyTwoWeekLow?: number;
        };
        timestamp?: number[];
        indicators?: {
          quote?: Array<{ close?: Array<number | null>; volume?: Array<number | null> }>;
        };
      }>;
      error?: { description?: string };
    };
  };

  const result = json.chart?.result?.[0];
  if (!result || !result.meta) {
    const errMsg = json.chart?.error?.description ?? `No data found for ticker '${symbol}'.`;
    throw new Error(errMsg);
  }

  const meta = result.meta;
  const price = Number(meta.regularMarketPrice ?? 0);
  const previousClose = Number(meta.previousClose ?? meta.chartPreviousClose ?? price);
  const change = Number((price - previousClose).toFixed(2));
  const changePercent =
    previousClose > 0 ? Number(((change / previousClose) * 100).toFixed(2)) : 0;

  const timestamps = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const volumes = result.indicators?.quote?.[0]?.volume ?? [];

  const history: StockPoint[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const c = closes[i];
    if (typeof c === "number" && Number.isFinite(c)) {
      history.push({
        date: new Date(timestamps[i] * 1000).toISOString().slice(0, 10),
        close: Number(c.toFixed(2)),
        volume: volumes[i] ?? undefined,
      });
    }
  }

  let peRatio: string | undefined;
  let marketCap: number | undefined;
  let sector: string | undefined;
  let source = "Yahoo Finance (live market feed)";

  if (serverEnv.alphaVantageApiKey) {
    try {
      const avUrl = `https://www.alphavantage.co/query?function=OVERVIEW&symbol=${encodeURIComponent(
        symbol
      )}&apikey=${encodeURIComponent(serverEnv.alphaVantageApiKey)}`;
      const avRes = await fetch(avUrl, { cache: "no-store" });
      if (avRes.ok) {
        const av = (await avRes.json()) as Record<string, string>;
        if (av.PERatio && av.PERatio !== "None") peRatio = av.PERatio;
        if (av.MarketCapitalization && av.MarketCapitalization !== "None") {
          marketCap = Number(av.MarketCapitalization);
        }
        if (av.Sector) sector = av.Sector;
        source = "Yahoo Finance + Alpha Vantage Fundamentals";
      }
    } catch {
      // Optional enrichment failed; keep primary live quote
    }
  }

  return {
    symbol: meta.symbol ?? symbol,
    name: meta.longName ?? meta.shortName ?? symbol,
    exchange: meta.exchangeName ?? "Market",
    currency: meta.currency ?? "USD",
    price,
    previousClose,
    change,
    changePercent,
    high52Week: meta.fiftyTwoWeekHigh,
    low52Week: meta.fiftyTwoWeekLow,
    marketCap,
    peRatio,
    sector,
    history,
    source,
    disclaimer:
      "Informational research only — not financial advice. ULTRON never executes trades.",
  };
}
