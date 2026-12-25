"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  TrendingUp,
  TrendingDown,
  Search,
  Sparkles,
  ShieldAlert,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import type { StockResearchData } from "@/lib/integrations/stocks";

const PRESETS = ["NVDA", "AAPL", "MSFT", "TSLA", "RELIANCE.NS", "TCS.NS"];

export function StocksView() {
  const [symbol, setSymbol] = useState("NVDA");
  const [range, setRange] = useState<"1mo" | "3mo" | "6mo" | "1y">("3mo");
  const [stock, setStock] = useState<StockResearchData | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  async function fetchQuote(sym: string, r = range, withReport = false) {
    if (withReport) setGenerating(true);
    else setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/stocks?symbol=${encodeURIComponent(sym)}&range=${r}${withReport ? "&report=1" : ""}`
      );
      const data = await res.json();
      if (data.ok) {
        setStock(data.stock);
        if (withReport && data.report) setReport(data.report);
      } else {
        setError(data.error || "Could not load stock quote.");
      }
    } catch {
      setError("Network error contacting market data feed.");
    } finally {
      setLoading(false);
      setGenerating(false);
    }
  }

  useEffect(() => {
    fetchQuote("NVDA", "3mo", false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const positive = (stock?.change ?? 0) >= 0;

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-orange-400" />
            Stock Research & Market Intelligence
          </h2>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-full px-3 py-1">
            <ShieldAlert className="h-3.5 w-3.5" />
            Research Only — Never Executes Trades
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setReport(null);
            fetchQuote(symbol, range, false);
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            placeholder="Ticker (e.g. AAPL, NVDA, RELIANCE.NS)"
            className="hud-input flex-1 min-w-[180px] rounded-xl px-4 py-2.5 text-sm font-mono uppercase"
          />
          <select
            value={range}
            onChange={(e) => {
              const r = e.target.value as "1mo" | "3mo" | "6mo" | "1y";
              setRange(r);
              fetchQuote(symbol, r, false);
            }}
            className="hud-input rounded-xl px-3 py-2.5 text-xs font-mono"
          >
            <option value="1mo">1M</option>
            <option value="3mo">3M</option>
            <option value="6mo">6M</option>
            <option value="1y">1Y</option>
          </select>
          <button type="submit" disabled={loading} className="btn-cyan rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5">
            <Search className="h-3.5 w-3.5" />
            {loading ? "Loading..." : "Analyze"}
          </button>
          <button
            type="button"
            disabled={generating || !stock}
            onClick={() => fetchQuote(stock?.symbol || symbol, range, true)}
            className="btn-ultron rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {generating ? "Writing Report..." : "AI Research Brief"}
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setSymbol(p);
                setReport(null);
                fetchQuote(p, range, false);
              }}
              className="text-[11px] font-mono rounded-lg border border-sky-400/20 bg-sky-950/40 hover:border-orange-400/50 px-2.5 py-1 text-slate-200"
            >
              {p}
            </button>
          ))}
        </div>
        {error && <p className="text-xs text-red-300">{error}</p>}
      </div>

      {stock && (
        <div className="glass-panel rounded-2xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div className="text-xs font-mono text-sky-300">{stock.exchange} • {stock.source}</div>
              <h3 className="text-2xl font-bold text-white">{stock.name} ({stock.symbol})</h3>
            </div>
            <div className="text-left sm:text-right">
              <div className="text-3xl font-bold font-mono text-white">
                {stock.price.toLocaleString()} <span className="text-sm text-slate-400">{stock.currency}</span>
              </div>
              <div className={`inline-flex items-center gap-1 text-sm font-mono ${positive ? "text-emerald-400" : "text-red-400"}`}>
                {positive ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                {positive ? "+" : ""}{stock.change} ({positive ? "+" : ""}{stock.changePercent}%)
              </div>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stock.history}>
                <defs>
                  <linearGradient id="stockFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={positive ? "#38bdf8" : "#f97316"} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={positive ? "#38bdf8" : "#f97316"} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="date" tick={{ fill: "#94a3b8", fontSize: 10 }} minTickGap={24} />
                <YAxis domain={["auto", "auto"]} tick={{ fill: "#94a3b8", fontSize: 10 }} width={56} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#06101f",
                    borderColor: "rgba(56,189,248,0.35)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="close"
                  stroke={positive ? "#38bdf8" : "#f97316"}
                  strokeWidth={2}
                  fill="url(#stockFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-black/40 border border-white/10 p-3">
              <div className="text-[10px] font-mono text-slate-400">PREV CLOSE</div>
              <div className="text-sm font-bold text-white mt-0.5">{stock.previousClose.toLocaleString()}</div>
            </div>
            <div className="rounded-xl bg-black/40 border border-white/10 p-3">
              <div className="text-[10px] font-mono text-slate-400">52W HIGH</div>
              <div className="text-sm font-bold text-emerald-300 mt-0.5">{stock.high52Week?.toLocaleString() ?? "—"}</div>
            </div>
            <div className="rounded-xl bg-black/40 border border-white/10 p-3">
              <div className="text-[10px] font-mono text-slate-400">52W LOW</div>
              <div className="text-sm font-bold text-orange-300 mt-0.5">{stock.low52Week?.toLocaleString() ?? "—"}</div>
            </div>
            <div className="rounded-xl bg-black/40 border border-white/10 p-3">
              <div className="text-[10px] font-mono text-slate-400">P/E RATIO</div>
              <div className="text-sm font-bold text-sky-300 mt-0.5">{stock.peRatio ?? "—"}</div>
            </div>
          </div>

          {report && (
            <div className="rounded-2xl bg-black/45 border border-orange-400/35 p-5 prose-ultron text-sm text-slate-100">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{report}</ReactMarkdown>
            </div>
          )}

          <p className="text-[11px] text-slate-400">{stock.disclaimer}</p>
        </div>
      )}
    </div>
  );
}
