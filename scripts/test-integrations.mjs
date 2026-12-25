/**
 * Independent integration verification script.
 * Tests live external feeds (Yahoo Finance & Tech RSS) and local ULTRON health endpoint.
 * Usage: node scripts/test-integrations.mjs
 */

async function checkYahooStock() {
  const url = "https://query1.finance.yahoo.com/v8/finance/chart/NVDA?range=1mo&interval=1d";
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 UltronAssistant/1.0" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const price = data?.chart?.result?.[0]?.meta?.regularMarketPrice;
  if (typeof price !== "number") throw new Error("No market price returned");
  return `NVDA live price: $${price}`;
}

async function checkTechRss() {
  const res = await fetch("https://news.ycombinator.com/rss", {
    headers: { "User-Agent": "UltronAssistant/1.0" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const count = (xml.match(/<item>/gi) || []).length;
  if (count === 0) throw new Error("No RSS items parsed");
  return `Hacker News RSS live items: ${count}`;
}

async function checkLocalHealth() {
  const res = await fetch("http://localhost:3000/api/health");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return `Storage=${data.storageMode}, configured=${data.integrations.filter((i) => i.configured).length}/${data.integrations.length}`;
}

async function run() {
  const checks = [
    ["Yahoo Finance Market Feed", checkYahooStock],
    ["Live Tech RSS Feed", checkTechRss],
    ["Local ULTRON /api/health (if running)", checkLocalHealth],
  ];

  for (const [name, fn] of checks) {
    try {
      const detail = await fn();
      console.log(`✓ ${name}: ${detail}`);
    } catch (err) {
      console.log(`✗ ${name}: ${err.message}`);
    }
  }
}

run();
