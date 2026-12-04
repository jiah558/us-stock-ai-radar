// Fetch index history for the index detail page.
//
// Usage (PowerShell, from the repo root):
//   $env:HTTPS_PROXY='http://127.0.0.1:7890'; $env:NODE_USE_ENV_PROXY='1'
//   node tools/fetch_index_history.mjs
//
// Writes data/index-history.json:
//   symbols[<symbol>].daily     ~2y of daily closes
//   symbols[<symbol>].intraday  date -> 5-minute bars for the last ~60 days
//
// Run it after adding a new report date so the 1D/6M/1Y tabs stay current.
import fs from 'node:fs';

const OUT = process.argv[2] || 'data/index-history.json';
const SYMS = [
  ['^GSPC', '标普500'],
  ['^IXIC', '纳斯达克'],
  ['^DJI', '道琼斯'],
  ['^SOX', '费城半导体'],
  ['^VIX', 'VIX 恐慌指数'],
  ['^TNX', '10年期美债'],
];

async function yahoo(sym, range, interval) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${sym} HTTP ${res.status}`);
  const json = await res.json();
  const result = json.chart?.result?.[0];
  if (!result) throw new Error(`${sym}: no result`);
  const quote = (result.indicators?.quote || [{}])[0] || {};
  const closes = quote.close || ((result.indicators?.adjclose || [{}])[0] || {}).adjclose;
  if (!closes) throw new Error(`${sym}: no close series`);
  return { result, closes };
}

function etParts(timestamp, offset) {
  const d = new Date((timestamp + offset) * 1000);
  return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16) };
}

const out = { generatedAt: new Date().toISOString(), symbols: {} };
for (const [symbol, name] of SYMS) {
  const dailyRes = await yahoo(symbol, '2y', '1d');
  const dailyOffset = dailyRes.result.meta?.gmtoffset ?? -14400;
  const daily = [];
  for (let i = 0; i < (dailyRes.result.timestamp || []).length; i++) {
    const close = dailyRes.closes[i];
    if (close == null) continue;
    const p = etParts(dailyRes.result.timestamp[i], dailyOffset);
    daily.push([p.date, Math.round(close * 10000) / 10000]);
  }

  const intraRes = await yahoo(symbol, '60d', '5m');
  const intraOffset = intraRes.result.meta?.gmtoffset ?? dailyOffset;
  const intraday = {};
  for (let i = 0; i < (intraRes.result.timestamp || []).length; i++) {
    const close = intraRes.closes[i];
    if (close == null) continue;
    const p = etParts(intraRes.result.timestamp[i], intraOffset);
    if (p.time < '09:30' || p.time > '16:00') continue;
    (intraday[p.date] ||= []).push([`${p.date} ${p.time}`, Math.round(close * 10000) / 10000]);
  }

  out.symbols[symbol] = { name, daily, intraday };
  console.log(`${symbol}: ${daily.length} daily, ${Object.keys(intraday).length} intraday days`);
}

fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`wrote ${OUT} (${fs.statSync(OUT).size} bytes)`);
