/**
 * TRINITY MARKETS — 24/7 Live Institutional Telemetry Aggregator
 *
 * Fetches real-time / official data from public financial APIs with zero API keys required:
 *   - Alternative.me Fear & Greed Index (Market Sentiment)
 *   - CoinGecko Global & Derivatives Exchanges (Crypto Market Cap, Derivatives Open Interest)
 *   - Yahoo Finance Chart API (Live ETF prices, 24h change, dollar volume, VIX, US10Y, US3M, USD/INR)
 *   - NSE India Official API (FII/FPI & DII Cash Market Net Flows)
 *   - FRED CSV Official Series (Fed Target Range, Core PCE, US Real GDP, US M2, ECB DFR, Euro HICP, India 10Y)
 *   - Reserve Bank of India & Bank of England Official Pages (RBI Repo Rate, BoE Bank Rate)
 *   - World Bank API (Official Real GDP Growth)
 *
 * Preserves last-known-good values per metric if a single upstream source temporarily times out,
 * and persists the snapshot to `data/live-telemetry.json`.
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { detectMarketAnomalies, writeMarketAnomalies } from './anomalyWatcher.js';
import { TOP_100_STOCKS } from '../js/top100Stocks.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
export const TELEMETRY_FILE = path.join(DATA_DIR, 'live-telemetry.json');
const TMP_TELEMETRY_FILE = path.join(os.tmpdir(), 'trinity-live-telemetry.json');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

async function fetchJson(url, timeoutMs = 8000, extraHeaders = {}) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': UA, 'Accept': 'application/json,text/plain,*/*', ...extraHeaders }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchText(url, timeoutMs = 8000, extraHeaders = {}) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': UA, ...extraHeaders }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

function fmtUsdCompact(num) {
  if (!Number.isFinite(num)) return '--';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(2)}`;
}

function fmtSignedUsdCompact(num) {
  if (!Number.isFinite(num)) return '--';
  return (num >= 0 ? '+' : '') + fmtUsdCompact(num);
}

function fmtInrCrore(num) {
  if (!Number.isFinite(num)) return '--';
  const sign = num > 0 ? '+' : num < 0 ? '-' : '';
  return `${sign}₹${Math.abs(num).toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr`;
}

function parseFredCsv(csv) {
  const rows = [];
  for (const line of csv.trim().split('\n').slice(1)) {
    const [date, valStr] = line.split(',');
    const val = parseFloat(valStr);
    if (date && Number.isFinite(val)) {
      rows.push({ date: date.trim(), value: val });
    }
  }
  return rows;
}

function computeYoYFromIndex(rows) {
  if (!rows || rows.length < 13) return null;
  const latest = rows[rows.length - 1];
  const prevYear = rows[rows.length - 13];
  if (!latest || !prevYear || prevYear.value === 0) return null;
  const yoy = ((latest.value - prevYear.value) / prevYear.value) * 100;
  return { yoy: Number(yoy.toFixed(2)), date: latest.date };
}

const US_BENCHMARK_SYMBOLS = [
  'AAPL', 'GOOGL', 'MSFT', 'NVDA', 'AMZN', 'SPCX', 'ANT', 'META', 'AVGO', 'TSM', 'TSLA', 'LLY', 'BRK-B', 'MU', 'AMD', 'JPM', 'XOM', 'CVX'
];

const INDIA_BSE30_DEFS = [
  { symbol: 'RELIANCE', yahoo: 'RELIANCE.NS', name: 'Reliance Industries', sector: 'Energy & Jio' },
  { symbol: 'HDFCBANK', yahoo: 'HDFCBANK.NS', name: 'HDFC Bank Ltd', sector: 'Private Banking' },
  { symbol: 'ICICIBANK', yahoo: 'ICICIBANK.NS', name: 'ICICI Bank Ltd', sector: 'Private Banking' },
  { symbol: 'INFY', yahoo: 'INFY.NS', name: 'Infosys Ltd', sector: 'IT Services' },
  { symbol: 'TCS', yahoo: 'TCS.NS', name: 'Tata Consultancy', sector: 'IT Services' },
  { symbol: 'BHARTIARTL', yahoo: 'BHARTIARTL.NS', name: 'Bharti Airtel Ltd', sector: 'Telecom' },
  { symbol: 'SBIN', yahoo: 'SBIN.NS', name: 'State Bank of India', sector: 'PSU Banking' },
  { symbol: 'LT', yahoo: 'LT.NS', name: 'Larsen & Toubro', sector: 'Infrastructure' },
  { symbol: 'ITC', yahoo: 'ITC.NS', name: 'ITC Limited', sector: 'FMCG' },
  { symbol: 'AXISBANK', yahoo: 'AXISBANK.NS', name: 'Axis Bank Ltd', sector: 'Private Banking' },
  { symbol: 'KOTAKBANK', yahoo: 'KOTAKBANK.NS', name: 'Kotak Mahindra Bank', sector: 'Private Banking' },
  { symbol: 'BAJFINANCE', yahoo: 'BAJFINANCE.NS', name: 'Bajaj Finance Ltd', sector: 'NBFC / Financials' },
  { symbol: 'M&M', yahoo: 'M&M.NS', name: 'Mahindra & Mahindra', sector: 'Automobiles' },
  { symbol: 'SUNPHARMA', yahoo: 'SUNPHARMA.NS', name: 'Sun Pharma', sector: 'Pharmaceuticals' },
  { symbol: 'MARUTI', yahoo: 'MARUTI.NS', name: 'Maruti Suzuki India', sector: 'Automobiles' },
  { symbol: 'HCLTECH', yahoo: 'HCLTECH.NS', name: 'HCL Technologies', sector: 'IT Services' },
  { symbol: 'TITAN', yahoo: 'TITAN.NS', name: 'Titan Company Ltd', sector: 'Consumer / Retail' },
  { symbol: 'NTPC', yahoo: 'NTPC.NS', name: 'NTPC Limited', sector: 'Power & Utilities' },
  { symbol: 'HINDUNILVR', yahoo: 'HINDUNILVR.NS', name: 'Hindustan Unilever', sector: 'FMCG' },
  { symbol: 'ULTRACEMCO', yahoo: 'ULTRACEMCO.NS', name: 'UltraTech Cement', sector: 'Cement & Materials' },
  { symbol: 'TATASTEEL', yahoo: 'TATASTEEL.NS', name: 'Tata Steel Ltd', sector: 'Metals & Mining' },
  { symbol: 'POWERGRID', yahoo: 'POWERGRID.NS', name: 'Power Grid Corp', sector: 'Power Transmission' },
  { symbol: 'ADANIPORTS', yahoo: 'ADANIPORTS.NS', name: 'Adani Ports & SEZ', sector: 'Ports & Logistics' },
  { symbol: 'BAJAJFINSV', yahoo: 'BAJAJFINSV.NS', name: 'Bajaj Finserv Ltd', sector: 'Financial Services' },
  { symbol: 'ASIANPAINT', yahoo: 'ASIANPAINT.NS', name: 'Asian Paints Ltd', sector: 'Paints & Coatings' },
  { symbol: 'TECHM', yahoo: 'TECHM.NS', name: 'Tech Mahindra Ltd', sector: 'IT Services' },
  { symbol: 'NESTLEIND', yahoo: 'NESTLEIND.NS', name: 'Nestle India Ltd', sector: 'FMCG' },
  { symbol: 'JSWSTEEL', yahoo: 'JSWSTEEL.NS', name: 'JSW Steel Ltd', sector: 'Metals & Mining' },
  { symbol: 'BEL', yahoo: 'BEL.NS', name: 'Bharat Electronics', sector: 'Defence & Aerospace' },
  { symbol: 'TRENT', yahoo: 'TRENT.NS', name: 'Trent Limited', sector: 'Retail & Lifestyle' }
];

function fmtInrMarketCap(inrVal, usdInrRate = 87) {
  if (!Number.isFinite(inrVal) || inrVal <= 0) return null;
  const croreVal = inrVal / 1e7;
  const lakhCr = croreVal / 1e5;
  const inrPart = lakhCr >= 1
    ? `₹${lakhCr.toFixed(1)} Lakh Cr`
    : `₹${Math.round(croreVal).toLocaleString('en-IN')} Cr`;
  const usdVal = inrVal / (Number.isFinite(usdInrRate) && usdInrRate > 0 ? usdInrRate : 87);
  const usdPart = usdVal >= 1e12
    ? `$${(usdVal / 1e12).toFixed(2)}T`
    : `$${Math.round(usdVal / 1e9)}B`;
  return `${inrPart} (${usdPart})`;
}

function fmtInrTurnover(inrTraded) {
  if (!Number.isFinite(inrTraded) || inrTraded <= 0) return null;
  const croreVal = inrTraded / 1e7;
  if (croreVal >= 10) return `₹${Math.round(croreVal).toLocaleString('en-IN')} Cr`;
  if (croreVal >= 0.1) return `₹${croreVal.toFixed(1)} Cr`;
  return null;
}

async function fetchTradingViewQuery(scannerUrl, bodyPayload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(scannerUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; TRINITY9/1.0)'
      },
      body: JSON.stringify(bodyPayload)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data?.data || [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTradingViewScan(scannerUrl, tickers, columns) {
  return fetchTradingViewQuery(scannerUrl, {
    symbols: { tickers, query: { types: [] } },
    columns
  });
}

async function fetchIndiaScannerQuotes(defs) {
  const cols = ['name', 'close', 'change', 'volume', 'Value.Traded', 'market_cap_basic', 'change|60', 'Perf.W', 'High.All'];
  const rows = await fetchTradingViewScan(
    'https://scanner.tradingview.com/india/scan',
    defs.map(d => `NSE:${d.symbol}`),
    cols
  );
  const map = new Map();
  for (const row of rows) {
    const [sym, close, chgPct, volume, valueTraded, marketCapBasic, chg1h, chg7d, ath] = row.d || [];
    if (sym) {
      map.set(sym, {
        close: Number(close),
        chgPct: Number(chgPct),
        volume: Number(volume),
        valueTraded: Number(valueTraded),
        marketCapInr: Number(marketCapBasic),
        chg1h: Number.isFinite(chg1h) ? Number(chg1h) : null,
        chg7d: Number.isFinite(chg7d) ? Number(chg7d) : null,
        ath: Number.isFinite(ath) ? Number(ath) : null
      });
    }
  }
  return map;
}

async function fetchTop100EquitiesScanner() {
  const cols = [
    'name', 'description', 'close', 'change', 'change|60', 'Perf.W',
    'High.All', 'price_52_week_high', 'price_52_week_low',
    'Value.Traded', 'market_cap_basic', 'open', 'high', 'low', 'exchange'
  ];
  const [usRes, inRes] = await Promise.allSettled([
    fetchTradingViewQuery('https://scanner.tradingview.com/america/scan', {
      filter: [
        { left: 'exchange', operation: 'in_range', right: ['NASDAQ', 'NYSE'] },
        { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
        { left: 'typespecs', operation: 'has_none_of', right: ['preferred'] }
      ],
      options: { lang: 'en' },
      symbols: { query: { types: [] } },
      columns: cols,
      sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
      range: [0, 155]
    }),
    fetchTradingViewQuery('https://scanner.tradingview.com/india/scan', {
      filter: [
        { left: 'exchange', operation: 'equal', right: 'NSE' },
        { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
        { left: 'typespecs', operation: 'has_none_of', right: ['preferred'] }
      ],
      options: { lang: 'en' },
      symbols: { query: { types: [] } },
      columns: cols,
      sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
      range: [0, 25]
    })
  ]);

  const rows = [];
  const collect = (settled, isInr) => {
    if (settled.status !== 'fulfilled' || !Array.isArray(settled.value)) return;
    for (const row of settled.value) {
      const [sym, desc, close, chgPct, chg1h, chg7d, ath, high52, low52, valueTraded, mcap, open, high24, low24, exch] = row.d || [];
      if (!sym || !Number.isFinite(close) || !Number.isFinite(mcap) || mcap <= 0) continue;
      rows.push({
        sym, desc: desc || sym, close, chgPct, chg1h, chg7d, ath, high52, low52,
        valueTraded, mcap, open, high24, low24,
        exchange: isInr ? 'NSE' : (exch || 'NASDAQ'),
        isInr
      });
    }
  };
  collect(usRes, false);
  collect(inRes, true);
  return rows;
}

function buildRankedTop100Candidates(scannerRows = [], safeFxInr = 92.2) {
  if (!Array.isArray(scannerRows) || scannerRows.length < 40) return [];
  const skipUsSyms = new Set(['BRK.A', 'GOOG', 'FOXA', 'NWS', 'HDB', 'IBN', 'INFY', 'WIT', 'RDY', 'MMYT']);
  const byRoot = new Map();

  for (const r of scannerRows) {
    if (!r.isInr && skipUsSyms.has(r.sym)) continue;
    if (String(r.sym).includes('/')) continue;
    const symbol = r.isInr ? `${r.sym}.NS` : r.sym;
    const mcapUsd = r.isInr ? (r.mcap / safeFxInr) : r.mcap;
    const cleanName = String(r.desc || r.sym)
      .replace(/\s*-\s*New York Registry Shares/i, '')
      .replace(/\s+Sponsored ADR.*$/i, '')
      .replace(/\s+Class [AB]\b/i, '')
      .replace(/\s+New$/i, '')
      .trim();
    const normRoot = cleanName
      .toLowerCase()
      .replace(/\b(plc|inc\.?|corp\.?|corporation|ltd\.?|limited|company|group|holdings?|co\.?|the)\b/g, '')
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 15);
    if (!normRoot) continue;
    const existing = byRoot.get(normRoot);
    if (!existing || mcapUsd > existing.mcapUsd) {
      byRoot.set(normRoot, {
        ...r,
        symbol,
        name: cleanName,
        mcapUsd,
        volUsd: Number.isFinite(r.valueTraded) && r.valueTraded > 0 ? (r.isInr ? r.valueTraded / safeFxInr : r.valueTraded) : null
      });
    }
  }

  return [...byRoot.values()]
    .sort((a, b) => b.mcapUsd - a.mcapUsd)
    .slice(0, 100);
}

async function fetchTop100Sparklines(targets = [], prevEquities = [], prevUpdatedAt = null) {
  const prevBySym = new Map((prevEquities || []).filter(e => Array.isArray(e?.sparkline7d) && e.sparkline7d.length >= 3).map(e => [e.symbol, e.sparkline7d]));
  const prevAge = prevUpdatedAt ? (Date.now() - new Date(prevUpdatedAt).getTime()) : Infinity;
  const out = new Map();
  // Always keep previously captured 7D curves as baseline so stocks never lose sparklines on transient timeouts
  for (const [k, v] of prevBySym.entries()) out.set(k, v);

  const stale = prevAge >= 4 * 3600_000;
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  if (!stale && out.size >= 80) return out;
  if (isServerless && out.size >= 80) return out;

  const list = (targets && targets.length ? targets : TOP_100_STOCKS).filter(s => stale || !out.has(s.symbol));
  const startedAt = Date.now();
  const budgetMs = isServerless ? 2500 : 18000;
  for (let i = 0; i < list.length; i += 20) {
    if (Date.now() - startedAt > budgetMs) break;
    const chunk = list.slice(i, i + 20);
    await Promise.allSettled(chunk.map(async s => {
      const yahSym = s.symbol === 'BRK.B' ? 'BRK-B' : s.symbol;
      const data = await fetchJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahSym)}?range=10d&interval=1d`, isServerless ? 2200 : 5000);
      const closes = (data?.chart?.result?.[0]?.indicators?.quote?.[0]?.close || []).filter(v => Number.isFinite(v));
      if (closes.length >= 3) {
        out.set(s.symbol, closes.slice(-7).map(v => Number(v.toFixed(v >= 100 ? 2 : 4))));
      }
    }));
  }
  return out;
}

async function fetchYahooQuote(symbol) {
  const data = await fetchJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=10d&interval=1d`);
  const result = data?.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta || !Number.isFinite(meta.regularMarketPrice)) return null;

  const price = meta.regularMarketPrice;
  const prevClose = Number.isFinite(meta.chartPreviousClose) ? meta.chartPreviousClose : price;
  const chgPct = Number.isFinite(meta.regularMarketChangePercent)
    ? meta.regularMarketChangePercent
    : (prevClose ? ((price - prevClose) / prevClose) * 100 : 0);
  const volume = Number(meta.regularMarketVolume || 0);

  // Also grab prior day close and latest session open + 7d closes
  const quoteObj = result?.indicators?.quote?.[0] || {};
  const closes = quoteObj.close?.filter(v => Number.isFinite(v)) || [];
  const sparkline7d = closes.slice(-7).map(v => Number(v.toFixed(v >= 100 ? 2 : 4)));
  const opens = quoteObj.open?.filter(v => Number.isFinite(v)) || [];
  const prev1dClose = closes.length >= 2 ? closes[closes.length - 2] : prevClose;
  const latestOpen = Number.isFinite(meta.regularMarketOpen)
    ? meta.regularMarketOpen
    : (opens.length ? opens[opens.length - 1] : null);
  const pointsChange = Number.isFinite(prev1dClose) ? (price - prev1dClose) : 0;
  const dayChgPct = Number.isFinite(meta.regularMarketChangePercent)
    ? meta.regularMarketChangePercent
    : (prev1dClose ? ((price - prev1dClose) / prev1dClose) * 100 : chgPct);

  return {
    symbol: meta.symbol || symbol,
    name: meta.longName || meta.shortName || symbol,
    currency: meta.currency || 'USD',
    exchange: meta.fullExchangeName || meta.exchangeName || '',
    price,
    open: Number.isFinite(latestOpen) ? latestOpen : null,
    prevClose: prev1dClose,
    pointsChange,
    dayHigh: Number.isFinite(meta.regularMarketDayHigh) ? meta.regularMarketDayHigh : null,
    dayLow: Number.isFinite(meta.regularMarketDayLow) ? meta.regularMarketDayLow : null,
    fiftyTwoWeekHigh: Number.isFinite(meta.fiftyTwoWeekHigh) ? meta.fiftyTwoWeekHigh : null,
    fiftyTwoWeekLow: Number.isFinite(meta.fiftyTwoWeekLow) ? meta.fiftyTwoWeekLow : null,
    sparkline7d: sparkline7d.length >= 3 ? sparkline7d : null,
    dayChgPct,
    volume,
    dollarVolume: price * volume,
    marketTime: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null
  };
}

async function fetchWorldBankLatest(countryCode, indicator) {
  const data = await fetchJson(`https://api.worldbank.org/v2/country/${countryCode}/indicator/${indicator}?format=json&per_page=5`);
  const rows = Array.isArray(data?.[1]) ? data[1] : [];
  const valid = rows.find(r => r && r.value !== null && r.value !== undefined);
  return valid ? { value: Number(valid.value.toFixed(2)), date: String(valid.date) } : null;
}

async function fetchYahooYearlySeries(symbol, decimals = 2) {
  const data = await fetchJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=max&interval=1mo`);
  const r = data?.chart?.result?.[0];
  const ts = r?.timestamp || [];
  const closes = r?.indicators?.quote?.[0]?.close || [];
  const byYear = {};
  for (let i = 0; i < ts.length; i++) {
    if (!Number.isFinite(closes[i])) continue;
    const yr = new Date(ts[i] * 1000).getUTCFullYear();
    if (yr >= 2000 && yr <= 2030 && !byYear[yr]) {
      byYear[yr] = Number(closes[i].toFixed(decimals));
    }
  }
  return byYear;
}

async function fetchFredFxYearlySeries(seriesId, decimals = 4, inv = false) {
  const csv = await fetchText(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}`);
  const byYear = {};
  for (const line of csv.trim().split('\n').slice(1)) {
    const [dateStr, valStr] = line.split(',');
    const raw = parseFloat(valStr);
    const yr = parseInt(dateStr?.slice(0, 4), 10);
    if (yr >= 2000 && yr <= 2030 && Number.isFinite(raw) && raw > 0 && !byYear[yr]) {
      const val = inv ? (1 / raw) : raw;
      byYear[yr] = Number(val.toFixed(decimals));
    }
  }
  return byYear;
}

async function fetchWealthBenchmarkHistory(prevBenchmarks) {
  const prevAge = prevBenchmarks?.historyUpdatedAt
    ? (Date.now() - new Date(prevBenchmarks.historyUpdatedAt).getTime())
    : Infinity;
  const hasHistory2000 = Boolean(prevBenchmarks?.history?.['2000']?.goldUsdOz && prevBenchmarks?.history?.['2000']?.fxPerUsd?.EUR);
  if (hasHistory2000 && prevBenchmarks?.history && Object.keys(prevBenchmarks.history).length >= 20 && prevAge < 12 * 3600_000) {
    return { history: prevBenchmarks.history, historyUpdatedAt: prevBenchmarks.historyUpdatedAt };
  }

  const yahooKeys = [
    ['goldUsdOz', 'GC=F', 2, 'direct'],
    ['sp500', '^GSPC', 2, 'direct'],
    ['nasdaq', '^IXIC', 2, 'direct'],
    ['nifty50', '^NSEI', 2, 'direct'],
    ['sensex', '^BSESN', 2, 'direct'],
    ['btcUsd', 'BTC-USD', 2, 'direct'],
    ['usdInr', 'USDINR=X', 2, 'direct'],
    ['fx_EUR', 'EURUSD=X', 4, 'inv'],
    ['fx_GBP', 'GBPUSD=X', 4, 'inv'],
    ['fx_AUD', 'AUDUSD=X', 4, 'inv'],
    ['fx_SGD', 'USDSGD=X', 4, 'direct'],
    ['fx_JPY', 'USDJPY=X', 2, 'direct'],
    ['fx_CAD', 'USDCAD=X', 4, 'direct'],
    ['fx_AED', 'AED=X', 4, 'direct']
  ];
  const fredFxKeys = [
    ['INR', 'DEXINUS', 2, false],
    ['EUR', 'DEXUSEU', 4, true],
    ['GBP', 'DEXUSUK', 4, true],
    ['AUD', 'DEXUSAL', 4, true],
    ['SGD', 'DEXSIUS', 4, false],
    ['JPY', 'DEXJPUS', 2, false],
    ['CAD', 'DEXCAUS', 4, false]
  ];

  const [yahooSettled, fredSettled] = await Promise.all([
    Promise.allSettled(yahooKeys.map(([, sym, dec]) => fetchYahooYearlySeries(sym, dec))),
    Promise.allSettled(fredFxKeys.map(([, id, dec, inv]) => fetchFredFxYearlySeries(id, dec, inv)))
  ]);

  const history = {};
  for (let i = 0; i < yahooKeys.length; i++) {
    const [field, , dec, mode] = yahooKeys[i];
    const res = yahooSettled[i];
    if (res.status !== 'fulfilled' || !res.value) continue;
    for (const [yr, rawVal] of Object.entries(res.value)) {
      if (!history[yr]) history[yr] = {};
      if (field.startsWith('fx_')) {
        const code = field.slice(3);
        const converted = (mode === 'inv' && rawVal > 0) ? (1 / rawVal) : rawVal;
        if (!history[yr].fxPerUsd) history[yr].fxPerUsd = { USD: 1 };
        history[yr].fxPerUsd[code] = Number(converted.toFixed(dec));
      } else {
        history[yr][field] = rawVal;
      }
    }
  }

  // Backfill earlier years (e.g. 2000-2005 before Yahoo FX history) with official FRED Fed H.10 series
  for (let i = 0; i < fredFxKeys.length; i++) {
    const [code] = fredFxKeys[i];
    const res = fredSettled[i];
    if (res.status !== 'fulfilled' || !res.value) continue;
    for (const [yr, val] of Object.entries(res.value)) {
      if (!history[yr]) continue;
      if (!history[yr].fxPerUsd) history[yr].fxPerUsd = { USD: 1 };
      if (!Number.isFinite(history[yr].fxPerUsd[code])) {
        history[yr].fxPerUsd[code] = val;
      }
      if (code === 'INR' && !Number.isFinite(history[yr].usdInr)) {
        history[yr].usdInr = val;
      }
    }
  }

  for (const yr of Object.keys(history)) {
    if (!history[yr].fxPerUsd) history[yr].fxPerUsd = { USD: 1 };
    history[yr].fxPerUsd.USD = 1;
    if (history[yr].usdInr) history[yr].fxPerUsd.INR = history[yr].usdInr;
    // AED has been officially pegged to USD at 3.6725 since Nov 1997
    if (!history[yr].fxPerUsd.AED) history[yr].fxPerUsd.AED = 3.6725;
  }
  if (Object.keys(history).length === 0 && prevBenchmarks?.history) {
    return { history: prevBenchmarks.history, historyUpdatedAt: prevBenchmarks.historyUpdatedAt };
  }
  return { history, historyUpdatedAt: new Date().toISOString() };
}

export function readCachedTelemetry() {
  for (const file of [TMP_TELEMETRY_FILE, TELEMETRY_FILE]) {
    try {
      if (fs.existsSync(file)) {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
      }
    } catch { }
  }
  return null;
}

const SYMBOL_CHART_MAP = {
  SENSEX: '^BSESN',
  NIFTY50: '^NSEI',
  SP500: '^GSPC',
  NASDAQ: '^IXIC',
  DOW: '^DJI',
  GOLD: 'GC=F',
  SILVER: 'SI=F',
  BRENT: 'BZ=F',
  OIL: 'CL=F',
  DXY: 'DX-Y.NYB',
  US10Y: '^TNX',
  IN10Y: '^NSEI',
  'USD-INR': 'USDINR=X',
  'EUR-USD': 'EURUSD=X',
  'BRK.B': 'BRK-B'
};

export function resolveYahooChartSymbol(symbol = '') {
  const sym = String(symbol || '').trim().toUpperCase();
  if (!sym) return '^GSPC';
  if (SYMBOL_CHART_MAP[sym]) return SYMBOL_CHART_MAP[sym];
  const bseMatch = INDIA_BSE30_DEFS.find(d => d.symbol === sym);
  if (bseMatch) return bseMatch.yahoo;
  return sym;
}

export async function fetchLiveChartSeries(symbol, timeframe = '1M') {
  const yahooSym = resolveYahooChartSymbol(symbol);
  const tf = String(timeframe || '1M').toUpperCase();
  const is24h = (tf === '24H' || tf === '1D' || tf === '1H');
  let range = '3mo', interval = '1d', formatType = 'date';
  if (is24h) {
    // Use 2d/15m (96-bar rolling 24h) so crypto at 00:xx UTC or stocks at market open always have full candles
    range = '2d'; interval = '15m'; formatType = 'time';
  } else if (tf === '7D' || tf === '1W') {
    range = '5d'; interval = '30m'; formatType = 'datetime';
  } else if (tf === '1Y') {
    range = '1y'; interval = '1d'; formatType = 'date';
  } else if (tf === 'ALL' || tf === '5Y') {
    range = '5y'; interval = '1wk'; formatType = 'month';
  }

  let data = await fetchJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?range=${range}&interval=${interval}`);
  let result = data?.chart?.result?.[0];
  let ts = result?.timestamp || [];
  if (is24h && ts.length < 18) {
    data = await fetchJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?range=5d&interval=15m`);
    result = data?.chart?.result?.[0];
    ts = result?.timestamp || [];
  }
  const q = result?.indicators?.quote?.[0] || {};
  const candles = [];

  for (let i = 0; i < ts.length; i++) {
    const c = q.close?.[i];
    if (!Number.isFinite(c)) continue;
    const o = Number.isFinite(q.open?.[i]) ? q.open[i] : c;
    const h = Number.isFinite(q.high?.[i]) ? q.high[i] : Math.max(o, c);
    const l = Number.isFinite(q.low?.[i]) ? q.low[i] : Math.min(o, c);
    const v = Number.isFinite(q.volume?.[i]) ? q.volume[i] : 0;
    const d = new Date(ts[i] * 1000);
    let label = '';
    if (formatType === 'time') {
      label = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
    } else if (formatType === 'datetime') {
      label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + d.getHours() + 'h';
    } else if (formatType === 'date') {
      label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } else if (formatType === 'month') {
      label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    } else {
      label = String(d.getFullYear());
    }
    candles.push({
      time: ts[i] * 1000,
      label,
      open: o,
      high: h,
      low: l,
      close: c,
      volume: v
    });
  }

  const finalCandles = is24h && candles.length > 96 ? candles.slice(-96) : candles;

  return {
    symbol: String(symbol || yahooSym).toUpperCase(),
    yahooSymbol: yahooSym,
    timeframe: tf,
    source: 'Yahoo Finance Live OHLC',
    candles: finalCandles
  };
}

export async function fetchDefiLlamaFlows(prevDefi = null) {
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  if (isServerless && prevDefi?.updatedAt && Array.isArray(prevDefi.history30d) && prevDefi.history30d.length >= 10) {
    const age = Date.now() - new Date(prevDefi.updatedAt).getTime();
    if (age >= 0 && age < 600_000) {
      return prevDefi;
    }
  }

  const [stRes, chartRes, chainsRes, feesRes] = await Promise.allSettled([
    fetchJson('https://stablecoins.llama.fi/stablecoins?includePrices=true', 6500),
    fetchJson('https://stablecoins.llama.fi/stablecoincharts/all', 6500),
    fetchJson('https://api.llama.fi/v2/chains', 6500),
    fetchJson('https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=dailyFees', 7000)
  ]);

  let stablecoinTotalUsd = prevDefi?.stablecoinTotalUsd ?? null;
  let stablecoin7dPct = prevDefi?.stablecoin7dPct ?? null;
  let stablecoin7dDeltaUsd = prevDefi?.stablecoin7dDeltaUsd ?? null;
  let topStablecoins = prevDefi?.topStablecoins || [];

  if (stRes.status === 'fulfilled' && Array.isArray(stRes.value?.peggedAssets)) {
    const assets = stRes.value.peggedAssets
      .map(a => {
        const cur = Number(a?.circulating?.peggedUSD || 0);
        const prevW = Number(a?.circulatingPrevWeek?.peggedUSD || 0);
        return {
          symbol: String(a?.symbol || '').trim(),
          name: String(a?.name || a?.symbol || '').trim(),
          circulatingUsd: cur,
          prevWeekUsd: prevW
        };
      })
      .filter(a => a.symbol && Number.isFinite(a.circulatingUsd) && a.circulatingUsd > 0)
      .sort((a, b) => b.circulatingUsd - a.circulatingUsd);

    if (assets.length > 0) {
      const totalNow = assets.reduce((acc, a) => acc + a.circulatingUsd, 0);
      const totalPrevW = assets.reduce((acc, a) => acc + (a.prevWeekUsd > 0 ? a.prevWeekUsd : a.circulatingUsd), 0);
      stablecoinTotalUsd = Math.round(totalNow);
      if (totalPrevW > 0) {
        stablecoin7dDeltaUsd = Math.round(totalNow - totalPrevW);
        stablecoin7dPct = Number((((totalNow - totalPrevW) / totalPrevW) * 100).toFixed(2));
      }
      topStablecoins = assets.slice(0, 6).map(a => {
        const chg7d = a.prevWeekUsd > 0 ? Number((((a.circulatingUsd - a.prevWeekUsd) / a.prevWeekUsd) * 100).toFixed(2)) : null;
        return {
          symbol: a.symbol,
          name: a.name,
          circulatingUsd: Math.round(a.circulatingUsd),
          circulatingFormatted: fmtUsdCompact(a.circulatingUsd),
          sharePct: totalNow > 0 ? Number(((a.circulatingUsd / totalNow) * 100).toFixed(1)) : 0,
          change7dPct: chg7d
        };
      });
    }
  }

  let history30d = prevDefi?.history30d || [];
  if (chartRes.status === 'fulfilled' && Array.isArray(chartRes.value) && chartRes.value.length >= 7) {
    const pts = chartRes.value
      .slice(-30)
      .map(pt => {
        const sec = Number(pt?.date);
        const usd = Number(pt?.totalCirculatingUSD?.peggedUSD);
        if (!Number.isFinite(sec) || !Number.isFinite(usd) || usd <= 0) return null;
        const d = new Date(sec * 1000);
        return {
          date: d.toISOString().slice(0, 10),
          label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          totalB: Number((usd / 1e9).toFixed(2))
        };
      })
      .filter(Boolean);
    if (pts.length >= 7) history30d = pts;
  }

  let totalTvlUsd = prevDefi?.totalTvlUsd ?? null;
  let topChains = prevDefi?.topChains || [];
  if (chainsRes.status === 'fulfilled' && Array.isArray(chainsRes.value)) {
    const valid = chainsRes.value
      .map(c => ({
        name: String(c?.name || '').trim(),
        symbol: String(c?.tokenSymbol || '').trim(),
        tvl: Number(c?.tvl || 0)
      }))
      .filter(c => c.name && Number.isFinite(c.tvl) && c.tvl > 0)
      .sort((a, b) => b.tvl - a.tvl);

    if (valid.length > 0) {
      const sumTvl = valid.reduce((acc, c) => acc + c.tvl, 0);
      totalTvlUsd = Math.round(sumTvl);
      topChains = valid.slice(0, 8).map(c => ({
        name: c.name,
        symbol: c.symbol || c.name.slice(0, 4).toUpperCase(),
        tvl: Math.round(c.tvl),
        tvlFormatted: fmtUsdCompact(c.tvl),
        sharePct: sumTvl > 0 ? Number(((c.tvl / sumTvl) * 100).toFixed(1)) : 0
      }));
    }
  }

  let fees24hUsd = prevDefi?.fees24hUsd ?? null;
  let topFeeProtocols = prevDefi?.topFeeProtocols || [];
  if (feesRes.status === 'fulfilled' && Array.isArray(feesRes.value?.protocols)) {
    const total24 = Number(feesRes.value?.total24h);
    const ranked = feesRes.value.protocols
      .map(p => ({
        name: String(p?.displayName || p?.name || '').trim(),
        category: String(p?.category || 'Protocol').trim(),
        fees24h: Number(p?.total24h || 0),
        change1d: Number.isFinite(Number(p?.change_1d)) ? Number(Number(p.change_1d).toFixed(2)) : null
      }))
      .filter(p => p.name && Number.isFinite(p.fees24h) && p.fees24h > 0)
      .sort((a, b) => b.fees24h - a.fees24h);

    if (ranked.length > 0) {
      fees24hUsd = Number.isFinite(total24) && total24 > 0 ? Math.round(total24) : Math.round(ranked.reduce((a, b) => a + b.fees24h, 0));
      topFeeProtocols = ranked.slice(0, 8).map(p => ({
        ...p,
        fees24h: Math.round(p.fees24h),
        fees24hFormatted: fmtUsdCompact(p.fees24h)
      }));
    }
  }

  if (!stablecoinTotalUsd && !totalTvlUsd && !fees24hUsd) {
    return prevDefi || null;
  }

  const fmtSignedCompact = (n) => {
    if (!Number.isFinite(n)) return null;
    const sign = n >= 0 ? '+' : '-';
    return `${sign}${fmtUsdCompact(Math.abs(n))}`;
  };

  return {
    updatedAt: new Date().toISOString(),
    stablecoinTotalUsd,
    stablecoinTotalFormatted: stablecoinTotalUsd ? fmtUsdCompact(stablecoinTotalUsd) : (prevDefi?.stablecoinTotalFormatted || '--'),
    stablecoin7dPct,
    stablecoin7dDeltaFormatted: fmtSignedCompact(stablecoin7dDeltaUsd),
    topStablecoins,
    history30d,
    totalTvlUsd,
    totalTvlFormatted: totalTvlUsd ? fmtUsdCompact(totalTvlUsd) : (prevDefi?.totalTvlFormatted || '--'),
    topChains,
    fees24hUsd,
    fees24hFormatted: fees24hUsd ? fmtUsdCompact(fees24hUsd) : (prevDefi?.fees24hFormatted || '--'),
    topFeeProtocols
  };
}

let inFlightRefresh = null;

export async function refreshTelemetry({ force = false, maxAgeMs = 120_000 } = {}) {
  const prev = readCachedTelemetry();
  if (!force && prev?.updatedAt) {
    const age = Date.now() - new Date(prev.updatedAt).getTime();
    if (age >= 0 && age < maxAgeMs) {
      return prev;
    }
  }

  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async () => {
    const nowIso = new Date().toISOString();

    const [
      fngRes,
      cnnFngRes,
      cgGlobalRes,
      cgDerivRes,
      btcYahooRes,
      vixRes,
      us10yRes,
      us3mRes,
      inrFxRes,
      nseFiiDiiRes,
      etfQuotesRes,
      worldMarketsRes,
      fredFedLowRes,
      fredFedHighRes,
      fredPceRes,
      fredUsGdpRes,
      fredM2Res,
      fredEcbRateRes,
      fredEuroHicpRes,
      fredIndia10yRes,
      fredIndiaCpiRes,
      fredUkCpiRes,
      rbiHtmlRes,
      boeHtmlRes,
      wbIndiaGdpRes,
      wbEuroGdpRes,
      wbUkGdpRes,
      wbWorldCapRes,
      wbUsCapRes,
      wbIndiaCapRes,
      wealthHistoryRes,
      indiaScannerRes,
      top100ScannerRes,
      defiRes
    ] = await Promise.allSettled([
      fetchJson('https://api.alternative.me/fng/?limit=2'),
      fetchJson('https://production.dataviz.cnn.io/index/fearandgreed/graphdata', 8000, {
        'Referer': 'https://www.cnn.com/markets/fear-and-greed',
        'Accept': 'application/json'
      }),
      fetchJson('https://api.coingecko.com/api/v3/global'),
      fetchJson('https://api.coingecko.com/api/v3/derivatives/exchanges?per_page=25'),
      fetchYahooQuote('BTC-USD'),
      fetchYahooQuote('^VIX'),
      fetchYahooQuote('^TNX'),
      fetchYahooQuote('^IRX'),
      fetchYahooQuote('INR=X'),
      fetchJson('https://www.nseindia.com/api/fiidiiTradeReact', 8000, {
        'Referer': 'https://www.nseindia.com/reports/fii-dii',
        'Accept': 'application/json'
      }),
      Promise.allSettled([
        fetchYahooQuote('IBIT'),
        fetchYahooQuote('FBTC'),
        fetchYahooQuote('ETHA'),
        fetchYahooQuote('INDA'),
        fetchYahooQuote('VNQ'),
        fetchYahooQuote('GLD'),
        fetchYahooQuote('SPY'),
        fetchYahooQuote('NIFTYBEES.NS')
      ]),
      Promise.allSettled([
        fetchYahooQuote('ACWI'),
        fetchYahooQuote('VT'),
        fetchYahooQuote('^GSPC'),
        fetchYahooQuote('^IXIC'),
        fetchYahooQuote('^W5000'),
        fetchYahooQuote('^NSEI'),
        fetchYahooQuote('^BSESN'),
        fetchYahooQuote('^INDIAVIX'),
        ...INDIA_BSE30_DEFS.map(d => fetchYahooQuote(d.yahoo)),
        ...US_BENCHMARK_SYMBOLS.map(s => fetchYahooQuote(s)),
        fetchYahooQuote('^FTSE'),
        fetchYahooQuote('^GDAXI'),
        fetchYahooQuote('^N225'),
        fetchYahooQuote('^HSI'),
        fetchYahooQuote('QQQ'),
        fetchYahooQuote('EEM'),
        fetchYahooQuote('TLT'),
        fetchYahooQuote('GC=F'),
        fetchYahooQuote('SI=F'),
        fetchYahooQuote('CL=F'),
        fetchYahooQuote('BZ=F'),
        fetchYahooQuote('DX-Y.NYB'),
        fetchYahooQuote('EURUSD=X'),
        fetchYahooQuote('GBPUSD=X'),
        fetchYahooQuote('AUDUSD=X'),
        fetchYahooQuote('USDSGD=X'),
        fetchYahooQuote('USDJPY=X'),
        fetchYahooQuote('USDCAD=X'),
        fetchYahooQuote('AED=X')
      ]),
      fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARL'),
      fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARU'),
      fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=PCEPILFE'),
      fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=A191RL1Q225SBEA'),
      fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=WM2NS'),
      fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=ECBDFR'),
      fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=CP0000EZ19M086NEST'),
      fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=INDIRLTLT01STM'),
      fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=INDCPIALLMINMEI'),
      fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=GBRCPIALLMINMEI'),
      fetchText('https://www.rbi.org.in/'),
      fetchText('https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp'),
      fetchWorldBankLatest('IND', 'NY.GDP.MKTP.KD.ZG'),
      fetchWorldBankLatest('EMU', 'NY.GDP.MKTP.KD.ZG'),
      fetchWorldBankLatest('GBR', 'NY.GDP.MKTP.KD.ZG'),
      fetchWorldBankLatest('WLD', 'CM.MKT.LCAP.CD'),
      fetchWorldBankLatest('USA', 'CM.MKT.LCAP.CD'),
      fetchWorldBankLatest('IND', 'CM.MKT.LCAP.CD'),
      fetchWealthBenchmarkHistory(prev?.wealthBenchmarks),
      fetchIndiaScannerQuotes(INDIA_BSE30_DEFS),
      fetchTop100EquitiesScanner(),
      fetchDefiLlamaFlows(prev?.defiFlows)
    ]);

    // 1. Sentiment (Alternative.me Fear & Greed)
    let sentiment = prev?.kpis?.find(k => k.id === 'sentiment') || null;
    if (fngRes.status === 'fulfilled' && Array.isArray(fngRes.value?.data) && fngRes.value.data[0]) {
      const latest = fngRes.value.data[0];
      const prior = fngRes.value.data[1];
      const val = Number(latest.value);
      const delta = prior ? val - Number(prior.value) : 0;
      sentiment = {
        id: 'sentiment',
        label: 'Market Sentiment',
        value: `${val} / 100`,
        change: `${delta >= 0 ? '+' : ''}${delta} pts (24h)`,
        subtext: `${latest.value_classification} · 24h Sentiment Gauge`,
        positive: val >= 50,
        icon: 'pulse'
      };
    }

    // 2. Live BTC Price & Derivatives Open Interest (CoinGecko Derivatives Exchanges)
    let btcPrice = btcYahooRes.status === 'fulfilled' && btcYahooRes.value?.price ? btcYahooRes.value.price : null;
    if (!btcPrice && cgGlobalRes.status === 'fulfilled') {
      // Fallback: derive rough or keep prev
      btcPrice = prev?._meta?.btcPrice || null;
    }

    let derivativesOiKpi = prev?.kpis?.find(k => k.id === 'derivatives-oi') || null;
    if (cgDerivRes.status === 'fulfilled' && Array.isArray(cgDerivRes.value) && btcPrice) {
      const totalOiBtc = cgDerivRes.value.reduce((acc, ex) => acc + (Number(ex.open_interest_btc) || 0), 0);
      const totalVolBtc = cgDerivRes.value.reduce((acc, ex) => acc + (Number(ex.trade_volume_24h_btc) || 0), 0);
      const totalOiUsd = totalOiBtc * btcPrice;
      const totalVolUsd = totalVolBtc * btcPrice;
      if (totalOiUsd > 0) {
        derivativesOiKpi = {
          id: 'derivatives-oi',
          label: 'Derivatives OI',
          value: fmtUsdCompact(totalOiUsd),
          change: `Vol ${fmtUsdCompact(totalVolUsd)}`,
          subtext: `Top ${cgDerivRes.value.length} Exchanges · Live Perpetuals`,
          positive: true,
          icon: 'stocks'
        };
      }
    }

    // 3. Global Crypto Market Cap & Dominance (CoinGecko Global)
    let cryptoGlobal = prev?.cryptoGlobal || null;
    if (cgGlobalRes.status === 'fulfilled' && cgGlobalRes.value?.data) {
      const g = cgGlobalRes.value.data;
      const mcap = g.total_market_cap?.usd;
      const vol = g.total_volume?.usd;
      const chg = g.market_cap_change_percentage_24h_usd;
      cryptoGlobal = {
        totalMarketCap: fmtUsdCompact(mcap),
        totalVolume24h: fmtUsdCompact(vol),
        marketCapChange24h: typeof chg === 'number' ? Number(chg.toFixed(2)) : null,
        btcDominance: g.market_cap_percentage?.btc ? `${g.market_cap_percentage.btc.toFixed(1)}%` : '--',
        ethDominance: g.market_cap_percentage?.eth ? `${g.market_cap_percentage.eth.toFixed(1)}%` : '--'
      };
    }

    // 4. NSE India FII / DII Cash Market Flows (Real daily depository/exchange figures)
    let nseFlows = prev?.nseFlows || null;
    let indiaFlowKpi = prev?.kpis?.find(k => k.id === 'india-flow') || null;
    const usdInr = inrFxRes.status === 'fulfilled' && inrFxRes.value?.price ? inrFxRes.value.price : (prev?._meta?.usdInr || 85);

    if (nseFiiDiiRes.status === 'fulfilled' && Array.isArray(nseFiiDiiRes.value) && nseFiiDiiRes.value.length > 0) {
      const diiRow = nseFiiDiiRes.value.find(r => /dii/i.test(r.category || ''));
      const fiiRow = nseFiiDiiRes.value.find(r => /fii|fpi/i.test(r.category || ''));
      const diiNet = diiRow ? parseFloat(diiRow.netValue) : null;
      const fiiNet = fiiRow ? parseFloat(fiiRow.netValue) : null;
      const asOfDate = diiRow?.date || fiiRow?.date || 'Latest Session';

      nseFlows = {
        asOfDate,
        diiNetCr: diiNet,
        diiNetFormatted: fmtInrCrore(diiNet),
        diiBuyCr: diiRow ? parseFloat(diiRow.buyValue) : null,
        diiSellCr: diiRow ? parseFloat(diiRow.sellValue) : null,
        fiiNetCr: fiiNet,
        fiiNetFormatted: fmtInrCrore(fiiNet),
        fiiBuyCr: fiiRow ? parseFloat(fiiRow.buyValue) : null,
        fiiSellCr: fiiRow ? parseFloat(fiiRow.sellValue) : null
      };

      if (Number.isFinite(diiNet)) {
        const netTotalCr = diiNet + (Number.isFinite(fiiNet) ? fiiNet : 0);
        const fiiCompact = Number.isFinite(fiiNet) ? `${fiiNet >= 0 ? '+' : '-'}₹${Math.round(Math.abs(fiiNet)).toLocaleString('en-IN')} Cr` : '--';
        indiaFlowKpi = {
          id: 'india-flow',
          label: 'Dalal St DII Net',
          value: fmtInrCrore(diiNet),
          change: `FII ${fiiCompact}`,
          subtext: `Net ${fmtInrCrore(netTotalCr)} · ${asOfDate}`,
          positive: diiNet >= 0,
          icon: 'bank'
        };
      }
    }

    // 5. US M2 Money Supply (Official Federal Reserve FRED WM2NS)
    let m2Kpi = prev?.kpis?.find(k => k.id === 'liquidity-index') || null;
    if (fredM2Res.status === 'fulfilled') {
      const rows = parseFredCsv(fredM2Res.value);
      const latest = rows[rows.length - 1];
      const yoyObj = computeYoYFromIndex(rows.slice(-60).length >= 53 ? rows.filter((_, idx) => idx % 4 === 0 || idx === rows.length - 1) : rows);
      const yrAgo = rows.length >= 53 ? rows[rows.length - 53] : null;
      if (latest) {
        const m2Trillions = latest.value / 1000; // WM2NS is in Billions USD
        const yoyDelta = yrAgo ? ((latest.value - yrAgo.value) / yrAgo.value) * 100 : yoyObj?.yoy;
        m2Kpi = {
          id: 'liquidity-index',
          label: 'US M2 Money Supply',
          value: `$${m2Trillions.toFixed(2)} Trillion`,
          change: Number.isFinite(yoyDelta) ? `${yoyDelta >= 0 ? '+' : ''}${yoyDelta.toFixed(2)}% YoY` : 'Official Release',
          subtext: `As of ${latest.date} · Monetary Supply`,
          positive: !Number.isFinite(yoyDelta) || yoyDelta >= 0,
          icon: 'globe'
        };
      }
    }

    // 6. Live ETF Table (Real Exchange Price, 24h Change %, 24h Dollar Volume & Signed Volume Impulse)
    const etfDefinitions = [
      { ticker: 'IBIT', name: 'iShares Bitcoin Trust (BlackRock)', yahoo: 'IBIT' },
      { ticker: 'FBTC', name: 'Fidelity Wise Origin Bitcoin', yahoo: 'FBTC' },
      { ticker: 'ETHA', name: 'iShares Ethereum Trust', yahoo: 'ETHA' },
      { ticker: 'INDA', name: 'iShares MSCI India ETF', yahoo: 'INDA' },
      { ticker: 'NIFTYBEES', name: 'Nippon India ETF Nifty 50 BeES', yahoo: 'NIFTYBEES.NS' },
      { ticker: 'VNQ', name: 'Vanguard Real Estate ETF', yahoo: 'VNQ' },
      { ticker: 'GLD', name: 'SPDR Gold Shares', yahoo: 'GLD' },
      { ticker: 'SPY', name: 'SPDR S&P 500 ETF Trust', yahoo: 'SPY' }
    ];

    let etfRows = prev?.etfs || [];
    let etfVolumeKpi = prev?.kpis?.find(k => k.id === 'etf-volume') || null;
    if (etfQuotesRes.status === 'fulfilled') {
      const quotesBySymbol = new Map();
      for (const item of etfQuotesRes.value) {
        if (item.status === 'fulfilled' && item.value) {
          quotesBySymbol.set(item.value.symbol, item.value);
        }
      }

      const built = [];
      let totalCryptoEtfDollarVol = 0;
      let weightedCryptoChg = 0;

      for (const def of etfDefinitions) {
        const q = quotesBySymbol.get(def.yahoo);
        if (!q) continue;
        const isInr = q.currency === 'INR';
        const dollarVolUsd = isInr ? q.dollarVolume / usdInr : q.dollarVolume;
        const signedVolProxy = dollarVolUsd * (q.dayChgPct / 100);

        if (['IBIT', 'FBTC', 'ETHA'].includes(def.ticker)) {
          totalCryptoEtfDollarVol += dollarVolUsd;
          weightedCryptoChg += dollarVolUsd * q.dayChgPct;
        }

        built.push({
          ticker: def.ticker,
          name: def.name,
          exchange: q.exchange,
          priceFormatted: isInr ? `₹${q.price.toFixed(2)}` : `$${q.price.toFixed(2)}`,
          changePct: Number(q.dayChgPct.toFixed(2)),
          changeFormatted: `${q.dayChgPct >= 0 ? '+' : ''}${q.dayChgPct.toFixed(2)}%`,
          turnoverFormatted: fmtUsdCompact(dollarVolUsd),
          dollarFlowProxyFormatted: fmtSignedUsdCompact(signedVolProxy),
          positive: q.dayChgPct >= 0,
          marketTime: q.marketTime
        });
      }

      if (built.length > 0) {
        etfRows = built;
        if (totalCryptoEtfDollarVol > 0) {
          const avgChg = weightedCryptoChg / totalCryptoEtfDollarVol;
          etfVolumeKpi = {
            id: 'etf-volume',
            label: 'US Crypto ETF Vol.',
            value: fmtUsdCompact(totalCryptoEtfDollarVol),
            change: `${avgChg >= 0 ? '+' : ''}${avgChg.toFixed(2)}% Avg`,
            subtext: 'IBIT + FBTC + ETHA · 24h Turnover',
            positive: avgChg >= 0,
            icon: 'bars'
          };
        }
      }
    }

    // 7. Macro Yield & Liquidity Spreads (Real US10Y, India10Y, VIX, NSE FII/DII, USD/INR)
    const us10y = us10yRes.status === 'fulfilled' && us10yRes.value?.price ? us10yRes.value.price : (prev?.macro?.us10y ?? null);
    const us3m = us3mRes.status === 'fulfilled' && us3mRes.value?.price ? us3mRes.value.price : (prev?.macro?.us3m ?? null);

    let india10y = prev?.macro?.india10y ?? null;
    let india10yDate = prev?.macro?.india10yDate ?? null;
    if (fredIndia10yRes.status === 'fulfilled') {
      const rows = parseFredCsv(fredIndia10yRes.value);
      const latest = rows[rows.length - 1];
      if (latest) {
        india10y = Number(latest.value.toFixed(3));
        india10yDate = latest.date;
      }
    }

    const spreadBps = (Number.isFinite(india10y) && Number.isFinite(us10y))
      ? Math.round((india10y - us10y) * 100)
      : (prev?.macro?.spreadBps ?? null);

    const vix = vixRes.status === 'fulfilled' && vixRes.value
      ? {
        price: Number(vixRes.value.price.toFixed(2)),
        chgPct: Number(vixRes.value.dayChgPct.toFixed(2)),
        formatted: `${vixRes.value.price.toFixed(2)} (${vixRes.value.dayChgPct >= 0 ? '+' : ''}${vixRes.value.dayChgPct.toFixed(2)}%)`,
        positive: vixRes.value.dayChgPct <= 0
      }
      : (prev?.macro?.vix || null);

    const macro = {
      us10y: Number.isFinite(us10y) ? Number(us10y.toFixed(3)) : null,
      us3m: Number.isFinite(us3m) ? Number(us3m.toFixed(3)) : null,
      india10y,
      india10yDate,
      spreadBps,
      usdInr: Number.isFinite(usdInr) ? Number(usdInr.toFixed(2)) : null,
      vix
    };

    // 8. Global Central Bank Easing Matrix (Official FRED + RBI + BoE + World Bank)
    const fedLowRows = fredFedLowRes.status === 'fulfilled' ? parseFredCsv(fredFedLowRes.value) : [];
    const fedHighRows = fredFedHighRes.status === 'fulfilled' ? parseFredCsv(fredFedHighRes.value) : [];
    const fedLow = fedLowRows[fedLowRows.length - 1];
    const fedHigh = fedHighRows[fedHighRows.length - 1];
    const fedMid = (fedLow && fedHigh) ? (fedLow.value + fedHigh.value) / 2 : null;
    const pceYoY = fredPceRes.status === 'fulfilled' ? computeYoYFromIndex(parseFredCsv(fredPceRes.value)) : null;
    const usGdpRows = fredUsGdpRes.status === 'fulfilled' ? parseFredCsv(fredUsGdpRes.value) : [];
    const usGdpLatest = usGdpRows[usGdpRows.length - 1];

    // Market-implied 25bps cut probability proxy from 3-month T-Bill (^IRX) vs current Fed midpoint
    let fedCutProb = null;
    if (Number.isFinite(fedMid) && Number.isFinite(us3m)) {
      const spreadBpsFed = (fedMid - us3m) * 100;
      fedCutProb = Math.max(0, Math.min(99, Math.round((spreadBpsFed / 25) * 50 + 50)));
    }

    // RBI Official Repo Rate
    let rbiRepo = null;
    if (rbiHtmlRes.status === 'fulfilled') {
      const m = rbiHtmlRes.value.match(/Policy Repo Rate[\s\S]{0,120}?([0-9]+\.[0-9]+)%/i);
      if (m) rbiRepo = parseFloat(m[1]);
    }
    const indiaCpiYoY = fredIndiaCpiRes.status === 'fulfilled' ? computeYoYFromIndex(parseFredCsv(fredIndiaCpiRes.value)) : null;
    const indiaGdp = wbIndiaGdpRes.status === 'fulfilled' ? wbIndiaGdpRes.value : null;

    // ECB Official Deposit Facility Rate
    const ecbRows = fredEcbRateRes.status === 'fulfilled' ? parseFredCsv(fredEcbRateRes.value) : [];
    const ecbLatest = ecbRows[ecbRows.length - 1];
    const euroHicpYoY = fredEuroHicpRes.status === 'fulfilled' ? computeYoYFromIndex(parseFredCsv(fredEuroHicpRes.value)) : null;
    const euroGdp = wbEuroGdpRes.status === 'fulfilled' ? wbEuroGdpRes.value : null;

    // BoE Official Bank Rate
    let boeRate = null;
    let boeDate = null;
    if (boeHtmlRes.status === 'fulfilled') {
      const m = boeHtmlRes.value.match(/<tr[^>]*>\s*<td[^>]*>\s*(\d{1,2}\s+[A-Za-z]{3}\s+\d{2,4})\s*<\/td>\s*<td[^>]*>\s*([0-9.]+)\s*<\/td>/i);
      if (m) {
        boeDate = m[1].trim();
        boeRate = parseFloat(m[2]);
      }
    }
    const ukCpiYoY = fredUkCpiRes.status === 'fulfilled' ? computeYoYFromIndex(parseFredCsv(fredUkCpiRes.value)) : null;
    const ukGdp = wbUkGdpRes.status === 'fulfilled' ? wbUkGdpRes.value : null;

    const prevBanks = new Map((prev?.centralBanks || []).map(b => [b.id, b]));
    const centralBanks = [
      {
        id: 'fed',
        centralBank: 'US Federal Reserve (FOMC)',
        currentRate: (fedLow && fedHigh) ? `${fedLow.value.toFixed(2)}% – ${fedHigh.value.toFixed(2)}%` : (prevBanks.get('fed')?.currentRate || '--'),
        policyStance: Number.isFinite(us3m) && Number.isFinite(fedMid)
          ? (us3m < fedMid - 0.15 ? 'Market Pricing Easing' : us3m > fedMid + 0.15 ? 'Restrictive / Hold' : 'Neutral Calibration')
          : (prevBanks.get('fed')?.policyStance || 'Target Policy Range'),
        metricLabel: Number.isFinite(fedCutProb) ? 'Market-Implied Easing Signal (3M T-Bill)' : 'Target Midpoint',
        metricValue: Number.isFinite(fedCutProb) ? `${fedCutProb}%` : (Number.isFinite(fedMid) ? `${fedMid.toFixed(2)}%` : '--'),
        barPct: Number.isFinite(fedCutProb) ? fedCutProb : 50,
        inflationRate: pceYoY ? `${pceYoY.yoy}% Core PCE (${pceYoY.date.slice(0, 7)})` : (prevBanks.get('fed')?.inflationRate || '--'),
        growthOutlook: usGdpLatest ? `${usGdpLatest.value}% Real GDP (${usGdpLatest.date.slice(0, 7)})` : (prevBanks.get('fed')?.growthOutlook || '--'),
        context: `Official FOMC target range (as of ${fedHigh?.date || 'latest'}); 3M Treasury yield at ${Number.isFinite(us3m) ? us3m.toFixed(2) + '%' : '--'}.`
      },
      {
        id: 'rbi',
        centralBank: 'Reserve Bank of India (RBI)',
        currentRate: Number.isFinite(rbiRepo) ? `${rbiRepo.toFixed(2)}%` : (prevBanks.get('rbi')?.currentRate || '--'),
        policyStance: 'Official Policy Repo Rate',
        metricLabel: '10Y G-Sec vs Repo Term Spread',
        metricValue: (Number.isFinite(rbiRepo) && Number.isFinite(india10y)) ? `+${Math.round((india10y - rbiRepo) * 100)} bps` : '--',
        barPct: Number.isFinite(rbiRepo) ? Math.min(100, Math.round((rbiRepo / 10) * 100)) : 60,
        inflationRate: indiaCpiYoY ? `${indiaCpiYoY.yoy}% CPI (${indiaCpiYoY.date.slice(0, 7)})` : (prevBanks.get('rbi')?.inflationRate || '--'),
        growthOutlook: indiaGdp ? `${indiaGdp.value}% Real GDP (${indiaGdp.date})` : (prevBanks.get('rbi')?.growthOutlook || '--'),
        context: `Official RBI Policy Repo Rate paired with latest CPI & Real GDP data.`
      },
      {
        id: 'ecb',
        centralBank: 'European Central Bank (ECB)',
        currentRate: ecbLatest ? `${ecbLatest.value.toFixed(2)}%` : (prevBanks.get('ecb')?.currentRate || '--'),
        policyStance: 'Deposit Facility Rate',
        metricLabel: 'Real Rate vs HICP Inflation',
        metricValue: (ecbLatest && euroHicpYoY) ? `${(ecbLatest.value - euroHicpYoY.yoy) >= 0 ? '+' : ''}${(ecbLatest.value - euroHicpYoY.yoy).toFixed(2)}%` : '--',
        barPct: ecbLatest ? Math.min(100, Math.round((ecbLatest.value / 6) * 100)) : 50,
        inflationRate: euroHicpYoY ? `${euroHicpYoY.yoy}% HICP (${euroHicpYoY.date.slice(0, 7)})` : (prevBanks.get('ecb')?.inflationRate || '--'),
        growthOutlook: euroGdp ? `${euroGdp.value}% Real GDP (${euroGdp.date})` : (prevBanks.get('ecb')?.growthOutlook || '--'),
        context: `Official ECB Deposit Facility Rate (${ecbLatest?.date || 'latest'}) & Eurozone HICP.`
      },
      {
        id: 'boe',
        centralBank: 'Bank of England (BoE)',
        currentRate: Number.isFinite(boeRate) ? `${boeRate.toFixed(2)}%` : (prevBanks.get('boe')?.currentRate || '--'),
        policyStance: 'Official Bank Rate',
        metricLabel: 'Real Rate vs UK CPI',
        metricValue: (Number.isFinite(boeRate) && ukCpiYoY) ? `${(boeRate - ukCpiYoY.yoy) >= 0 ? '+' : ''}${(boeRate - ukCpiYoY.yoy).toFixed(2)}%` : '--',
        barPct: Number.isFinite(boeRate) ? Math.min(100, Math.round((boeRate / 8) * 100)) : 50,
        inflationRate: ukCpiYoY ? `${ukCpiYoY.yoy}% CPI (${ukCpiYoY.date.slice(0, 7)})` : (prevBanks.get('boe')?.inflationRate || '--'),
        growthOutlook: ukGdp ? `${ukGdp.value}% Real GDP (${ukGdp.date})` : (prevBanks.get('boe')?.growthOutlook || '--'),
        context: `Official BoE Bank Rate (${boeDate || 'latest'}) with UK CPI & Real GDP.`
      }
    ];

    // 8B. World Equities, Global/US/India Stock Market Caps, Stock Fear & Greed, and Global Money Flows
    let stockFearGreed = prev?.stockFearGreed || null;
    if (cnnFngRes.status === 'fulfilled' && cnnFngRes.value?.fear_and_greed) {
      const fg = cnnFngRes.value.fear_and_greed;
      const score = Math.round(Number(fg.score));
      const prevClose = Number(fg.previous_close);
      const delta = Number.isFinite(prevClose) ? Number((fg.score - prevClose).toFixed(1)) : 0;
      const ratingRaw = String(fg.rating || '').trim();
      const rating = ratingRaw ? ratingRaw.replace(/\b\w/g, c => c.toUpperCase()) : (score >= 55 ? 'Greed' : score <= 45 ? 'Fear' : 'Neutral');
      if (Number.isFinite(score)) {
        stockFearGreed = {
          score,
          rating,
          delta,
          deltaFormatted: `${delta >= 0 ? '+' : ''}${delta} pts`,
          previousClose: Number.isFinite(prevClose) ? Math.round(prevClose) : null,
          positive: score >= 50
        };
      }
    }

    let cryptoFearGreed = prev?.cryptoFearGreed || null;
    if (fngRes.status === 'fulfilled' && Array.isArray(fngRes.value?.data) && fngRes.value.data[0]) {
      const latest = fngRes.value.data[0];
      const prior = fngRes.value.data[1];
      const score = Number(latest.value);
      const delta = prior ? score - Number(prior.value) : 0;
      cryptoFearGreed = {
        score,
        rating: latest.value_classification || (score >= 55 ? 'Greed' : score <= 45 ? 'Fear' : 'Neutral'),
        delta,
        deltaFormatted: `${delta >= 0 ? '+' : ''}${delta} pts`,
        positive: score >= 50
      };
    }

    const wmBySymbol = new Map();
    if (worldMarketsRes.status === 'fulfilled') {
      for (const item of worldMarketsRes.value) {
        if (item.status === 'fulfilled' && item.value) {
          wmBySymbol.set(item.value.symbol, item.value);
        }
      }
    }
    // Also reuse ETF quotes map if needed
    const etfBySymbol = new Map();
    if (etfQuotesRes.status === 'fulfilled') {
      for (const item of etfQuotesRes.value) {
        if (item.status === 'fulfilled' && item.value) {
          etfBySymbol.set(item.value.symbol, item.value);
        }
      }
    }

    const worldCapWb = wbWorldCapRes.status === 'fulfilled' && wbWorldCapRes.value ? wbWorldCapRes.value : null;
    const usCapWb = wbUsCapRes.status === 'fulfilled' && wbUsCapRes.value ? wbUsCapRes.value : null;
    const indCapWb = wbIndiaCapRes.status === 'fulfilled' && wbIndiaCapRes.value ? wbIndiaCapRes.value : null;

    const acwiQ = wmBySymbol.get('ACWI');
    const vtQ = wmBySymbol.get('VT');
    const w5000Q = wmBySymbol.get('^W5000');
    const worldIndexRef = acwiQ || vtQ;
    const wbRawWorld = wbWorldCapRes.status === 'fulfilled' && wbWorldCapRes.value ? wbWorldCapRes.value.value : null;
    const wbRawUs = wbUsCapRes.status === 'fulfilled' && wbUsCapRes.value ? wbUsCapRes.value.value : null;
    const wbRawInd = wbIndiaCapRes.status === 'fulfilled' && wbIndiaCapRes.value ? wbIndiaCapRes.value.value : null;

    // World Bank CM.MKT.LCAP.CD is in raw USD (e.g. 141300000000000), fetchWorldBankLatest rounded to 2 decimals
    const globalStockCapUsd = wbRawWorld || prev?.worldEquities?.globalCapUsd || null;
    const usLiveCapUsd = w5000Q ? w5000Q.price * 1e9 : (wbRawUs || prev?.worldEquities?.usCapUsd || null);
    const indiaCapUsd = wbRawInd || prev?.worldEquities?.indiaCapUsd || null;

    const worldEquities = {
      globalCapFormatted: globalStockCapUsd ? fmtUsdCompact(globalStockCapUsd) : (prev?.worldEquities?.globalCapFormatted || '--'),
      globalCapUsd: globalStockCapUsd,
      globalCapYear: worldCapWb?.date || prev?.worldEquities?.globalCapYear || 'Latest',
      globalIndexName: acwiQ ? 'MSCI All-Country World (ACWI)' : 'Total World Index (VT)',
      globalIndexChgPct: worldIndexRef ? Number(worldIndexRef.dayChgPct.toFixed(2)) : (prev?.worldEquities?.globalIndexChgPct ?? null),
      globalIndexPrice: worldIndexRef ? `$${worldIndexRef.price.toFixed(2)}` : (prev?.worldEquities?.globalIndexPrice || '--'),
      usCapFormatted: usLiveCapUsd ? fmtUsdCompact(usLiveCapUsd) : (prev?.worldEquities?.usCapFormatted || '--'),
      usCapUsd: usLiveCapUsd,
      indiaCapFormatted: indiaCapUsd ? fmtUsdCompact(indiaCapUsd) : (prev?.worldEquities?.indiaCapFormatted || '--'),
      indiaCapUsd: indiaCapUsd
    };

    const indexDefs = [
      { symbol: 'ACWI', label: 'All-Country World', region: 'Global', unit: '$' },
      { symbol: '^GSPC', label: 'S&P 500', region: 'USA', unit: '' },
      { symbol: '^IXIC', label: 'Nasdaq Composite', region: 'USA Tech', unit: '' },
      { symbol: '^NSEI', label: 'NIFTY 50', region: 'India', unit: '' },
      { symbol: '^BSESN', label: 'BSE SENSEX', region: 'India', unit: '' },
      { symbol: '^FTSE', label: 'FTSE 100', region: 'UK', unit: '' },
      { symbol: '^GDAXI', label: 'DAX 40', region: 'Germany', unit: '' },
      { symbol: '^N225', label: 'Nikkei 225', region: 'Japan', unit: '' },
      { symbol: '^HSI', label: 'Hang Seng', region: 'Hong Kong', unit: '' }
    ];

    const worldIndices = indexDefs
      .map(def => {
        const q = wmBySymbol.get(def.symbol);
        if (!q) return null;
        const fmtIdx = (v) => Number.isFinite(v) ? `${def.unit}${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : null;
        return {
          symbol: def.symbol,
          name: def.label,
          region: def.region,
          priceFormatted: fmtIdx(q.price),
          openFormatted: fmtIdx(q.open),
          prevCloseFormatted: fmtIdx(q.prevClose),
          dayHighFormatted: fmtIdx(q.dayHigh),
          dayLowFormatted: fmtIdx(q.dayLow),
          high52wFormatted: fmtIdx(q.fiftyTwoWeekHigh),
          low52wFormatted: fmtIdx(q.fiftyTwoWeekLow),
          pointsChange: Number.isFinite(q.pointsChange) ? Number(q.pointsChange.toFixed(2)) : null,
          changePct: Number(q.dayChgPct.toFixed(2)),
          changeFormatted: `${q.dayChgPct >= 0 ? '+' : ''}${q.dayChgPct.toFixed(2)}%`,
          positive: q.dayChgPct >= 0,
          sparkline7d: q.sparkline7d || null
        };
      })
      .filter(Boolean);

    const scannerMap = indiaScannerRes.status === 'fulfilled' && indiaScannerRes.value instanceof Map
      ? indiaScannerRes.value
      : new Map();
    const prevSensexBySym = new Map((prev?.indiaMarket?.sensexHeavyweights || []).map(x => [x.symbol, x]));

    const sensexHeavyweights = INDIA_BSE30_DEFS
      .map(def => {
        const q = wmBySymbol.get(def.yahoo);
        const tv = scannerMap.get(def.symbol);
        const prevItem = prevSensexBySym.get(def.symbol);
        if (!q && !tv) return null;
        const price = Number.isFinite(q?.price) ? q.price : tv.close;
        const dayChgPct = Number.isFinite(q?.dayChgPct) ? q.dayChgPct : (Number.isFinite(tv?.chgPct) ? tv.chgPct : 0);
        const marketCapInr = (Number.isFinite(tv?.marketCapInr) && tv.marketCapInr > 0)
          ? tv.marketCapInr
          : (Number.isFinite(prevItem?.marketCapInr) && prevItem.marketCapInr > 0 ? prevItem.marketCapInr : null);
        const marketCapFormatted = marketCapInr
          ? fmtInrMarketCap(marketCapInr, usdInr)
          : (prevItem?.marketCapFormatted || null);
        const turnoverInr = (Number.isFinite(tv?.valueTraded) && tv.valueTraded > 0)
          ? tv.valueTraded
          : (Number.isFinite(q?.dollarVolume) && q.dollarVolume > 0 ? q.dollarVolume : null);
        const volumeFormatted = fmtInrTurnover(turnoverInr) || prevItem?.volumeFormatted || null;
        const fmtInr = (v) => Number.isFinite(v) ? `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : null;
        const fmtPctSigned = (v) => Number.isFinite(v) ? `${v >= 0 ? '+' : ''}${v.toFixed(2)}%` : null;
        return {
          symbol: def.symbol,
          name: def.name,
          sector: def.sector,
          rawPrice: Number(price.toFixed(2)),
          priceFormatted: fmtInr(price),
          openFormatted: fmtInr(q?.open),
          dayHighFormatted: fmtInr(q?.dayHigh),
          dayLowFormatted: fmtInr(q?.dayLow),
          high52wFormatted: fmtInr(q?.fiftyTwoWeekHigh),
          low52wFormatted: fmtInr(q?.fiftyTwoWeekLow),
          athFormatted: fmtInr(tv?.ath) || prevItem?.athFormatted || null,
          change1h: fmtPctSigned(tv?.chg1h) || prevItem?.change1h || null,
          change7d: fmtPctSigned(tv?.chg7d) || prevItem?.change7d || null,
          sparkline7d: q?.sparkline7d || prevItem?.sparkline7d || null,
          pointsChange: Number.isFinite(q?.pointsChange) ? Number(q.pointsChange.toFixed(2)) : null,
          changePct: Number(dayChgPct.toFixed(2)),
          changeFormatted: `${dayChgPct >= 0 ? '+' : ''}${dayChgPct.toFixed(2)}%`,
          positive: dayChgPct >= 0,
          marketCapInr: marketCapInr ? Math.round(marketCapInr) : null,
          marketCapFormatted,
          volumeFormatted
        };
      })
      .filter(Boolean);
    const vixQ = wmBySymbol.get('^INDIAVIX');
    const indiaVix = vixQ ? {
      price: Number(vixQ.price.toFixed(2)),
      priceFormatted: vixQ.price.toFixed(2),
      changePct: Number(vixQ.dayChgPct.toFixed(2)),
      changeFormatted: `${vixQ.dayChgPct >= 0 ? '+' : ''}${vixQ.dayChgPct.toFixed(2)}%`,
      positive: vixQ.dayChgPct >= 0
    } : (prev?.indiaMarket?.indiaVix || null);
    const indiaMarket = {
      indiaVix,
      sensexHeavyweights: sensexHeavyweights.length ? sensexHeavyweights : (prev?.indiaMarket?.sensexHeavyweights || [])
    };

    const usEquities = US_BENCHMARK_SYMBOLS
      .map(sym => {
        const q = wmBySymbol.get(sym);
        if (!q) return null;
        const fmtUsd = (v) => Number.isFinite(v) ? `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : null;
        return {
          symbol: sym,
          rawPrice: Number(q.price.toFixed(2)),
          priceFormatted: fmtUsd(q.price),
          openFormatted: fmtUsd(q.open),
          dayHighFormatted: fmtUsd(q.dayHigh),
          dayLowFormatted: fmtUsd(q.dayLow),
          high52wFormatted: fmtUsd(q.fiftyTwoWeekHigh),
          low52wFormatted: fmtUsd(q.fiftyTwoWeekLow),
          pointsChange: Number.isFinite(q.pointsChange) ? Number(q.pointsChange.toFixed(2)) : null,
          changePct: Number(q.dayChgPct.toFixed(2)),
          changeFormatted: `${q.dayChgPct >= 0 ? '+' : ''}${q.dayChgPct.toFixed(2)}%`,
          positive: q.dayChgPct >= 0,
          sparkline7d: q.sparkline7d || null
        };
      })
      .filter(Boolean);

    const scannerRows = top100ScannerRes.status === 'fulfilled' && Array.isArray(top100ScannerRes.value)
      ? top100ScannerRes.value
      : [];
    const safeFxInr = usdInr || 92.2;
    const rankedTop100 = buildRankedTop100Candidates(scannerRows, safeFxInr);
    const top100SparkMap = rankedTop100.length > 0
      ? await fetchTop100Sparklines(rankedTop100, prev?.top100Equities, prev?.updatedAt)
      : new Map();
    const top100Equities = rankedTop100.map((row, idx) => {
      const isInr = row.isInr;
      const fmtCur = (v) => Number.isFinite(v)
        ? (isInr ? `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
        : null;
      const fmtPctSigned = (v) => Number.isFinite(v) ? `${v >= 0 ? '+' : ''}${v.toFixed(2)}%` : null;
      const yahSym = isInr ? row.symbol : (row.symbol === 'BRK.B' ? 'BRK-B' : row.symbol);
      const yahQ = wmBySymbol.get(yahSym);
      return {
        rank: idx + 1,
        symbol: row.symbol,
        name: row.name,
        exchange: row.exchange,
        rawPrice: Number(row.close.toFixed(2)),
        priceFormatted: fmtCur(row.close),
        changePct: Number((row.chgPct || 0).toFixed(2)),
        changeFormatted: fmtPctSigned(row.chgPct) || '0.00%',
        positive: (row.chgPct || 0) >= 0,
        change1h: fmtPctSigned(row.chg1h),
        change7d: fmtPctSigned(row.chg7d),
        openFormatted: fmtCur(row.open),
        dayHighFormatted: fmtCur(row.high24),
        dayLowFormatted: fmtCur(row.low24),
        high52wFormatted: fmtCur(row.high52),
        low52wFormatted: fmtCur(row.low52),
        athFormatted: fmtCur(row.ath),
        marketCapUsd: Math.round(row.mcapUsd),
        marketCapFormatted: fmtUsdCompact(row.mcapUsd),
        volumeFormatted: row.volUsd ? fmtUsdCompact(row.volUsd) : null,
        sparkline7d: yahQ?.sparkline7d || top100SparkMap.get(row.symbol) || null
      };
    });

    // Build Global Money Flow Buckets (Where is world capital moving today?)
    const qqqQ = wmBySymbol.get('QQQ');
    const spyQ = etfBySymbol.get('SPY') || wmBySymbol.get('^GSPC');
    const eemQ = wmBySymbol.get('EEM');
    const gldQ = etfBySymbol.get('GLD') || wmBySymbol.get('GC=F');
    const tltQ = wmBySymbol.get('TLT');
    const dxyQ = wmBySymbol.get('DX-Y.NYB');
    const oilQ = wmBySymbol.get('CL=F');
    const brentQ = wmBySymbol.get('BZ=F');
    const goldFutQ = wmBySymbol.get('GC=F');
    const silverFutQ = wmBySymbol.get('SI=F');
    const cryptoChg = cryptoGlobal?.marketCapChange24h;

    const moneyFlows = [
      qqqQ && {
        id: 'us-tech',
        bucket: 'US Tech & AI Equities',
        proxy: 'Nasdaq 100 (QQQ)',
        icon: 'cpu',
        changePct: Number(qqqQ.dayChgPct.toFixed(2)),
        changeFormatted: `${qqqQ.dayChgPct >= 0 ? '+' : ''}${qqqQ.dayChgPct.toFixed(2)}%`,
        volumeFormatted: fmtUsdCompact(qqqQ.dollarVolume),
        direction: qqqQ.dayChgPct >= 0 ? 'Inflow' : 'Outflow',
        positive: qqqQ.dayChgPct >= 0,
        note: 'Big Tech, AI & Semiconductors'
      },
      eemQ && {
        id: 'emerging',
        bucket: 'Emerging Markets & India',
        proxy: 'MSCI EM (EEM) / NIFTY',
        icon: 'globe',
        changePct: Number(eemQ.dayChgPct.toFixed(2)),
        changeFormatted: `${eemQ.dayChgPct >= 0 ? '+' : ''}${eemQ.dayChgPct.toFixed(2)}%`,
        volumeFormatted: fmtUsdCompact(eemQ.dollarVolume),
        direction: eemQ.dayChgPct >= 0 ? 'Inflow' : 'Outflow',
        positive: eemQ.dayChgPct >= 0,
        note: nseFlows ? `DII ${nseFlows.diiNetFormatted} · FII ${nseFlows.fiiNetFormatted}` : 'Asia, India & LatAm Growth'
      },
      spyQ && {
        id: 'broad-stocks',
        bucket: 'Broad Global & US Stocks',
        proxy: 'S&P 500 (SPY)',
        icon: 'stocks',
        changePct: Number(spyQ.dayChgPct.toFixed(2)),
        changeFormatted: `${spyQ.dayChgPct >= 0 ? '+' : ''}${spyQ.dayChgPct.toFixed(2)}%`,
        volumeFormatted: spyQ.dollarVolume ? fmtUsdCompact(spyQ.dollarVolume) : '--',
        direction: spyQ.dayChgPct >= 0 ? 'Inflow' : 'Outflow',
        positive: spyQ.dayChgPct >= 0,
        note: `World Equity Cap: ${worldEquities.globalCapFormatted}`
      },
      gldQ && {
        id: 'gold',
        bucket: 'Gold & Safe Havens',
        proxy: 'Gold Trust (GLD)',
        icon: 'bars',
        changePct: Number(gldQ.dayChgPct.toFixed(2)),
        changeFormatted: `${gldQ.dayChgPct >= 0 ? '+' : ''}${gldQ.dayChgPct.toFixed(2)}%`,
        volumeFormatted: gldQ.dollarVolume ? fmtUsdCompact(gldQ.dollarVolume) : '--',
        direction: gldQ.dayChgPct >= 0 ? 'Inflow' : 'Outflow',
        positive: gldQ.dayChgPct >= 0,
        note: 'Traditional Inflation & Crisis Hedge'
      },
      tltQ && {
        id: 'bonds',
        bucket: 'US Treasury Bonds (20Y+)',
        proxy: 'Long Bonds (TLT)',
        icon: 'bank',
        changePct: Number(tltQ.dayChgPct.toFixed(2)),
        changeFormatted: `${tltQ.dayChgPct >= 0 ? '+' : ''}${tltQ.dayChgPct.toFixed(2)}%`,
        volumeFormatted: fmtUsdCompact(tltQ.dollarVolume),
        direction: tltQ.dayChgPct >= 0 ? 'Inflow' : 'Outflow',
        positive: tltQ.dayChgPct >= 0,
        note: `US 10Y Yield: ${macro.us10y != null ? macro.us10y.toFixed(2) + '%' : '--'}`
      },
      cryptoGlobal && {
        id: 'crypto',
        bucket: 'Crypto & Digital Assets',
        proxy: `Total Cap ${cryptoGlobal.totalMarketCap}`,
        icon: 'crypto',
        changePct: Number((cryptoChg || 0).toFixed(2)),
        changeFormatted: `${(cryptoChg || 0) >= 0 ? '+' : ''}${Number(cryptoChg || 0).toFixed(2)}%`,
        volumeFormatted: cryptoGlobal.totalVolume24h,
        direction: (cryptoChg || 0) >= 0 ? 'Inflow' : 'Outflow',
        positive: (cryptoChg || 0) >= 0,
        note: `BTC Dominance: ${cryptoGlobal.btcDominance}`
      }
    ].filter(Boolean).sort((a, b) => b.changePct - a.changePct);

    const formatMacroQuote = (q, decimals = 2) => {
      if (!q || !Number.isFinite(q.price)) return null;
      const fmtUsd = (val) => Number.isFinite(val)
        ? `$${val.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`
        : null;
      return {
        price: Number(q.price.toFixed(decimals)),
        chgPct: Number((q.dayChgPct || 0).toFixed(2)),
        positive: (q.dayChgPct || 0) >= 0,
        pointsChange: Number.isFinite(q.pointsChange) ? Number(q.pointsChange.toFixed(decimals)) : null,
        prevCloseFormatted: fmtUsd(q.prevClose),
        dayHighFormatted: fmtUsd(q.dayHigh),
        dayLowFormatted: fmtUsd(q.dayLow),
        high52wFormatted: fmtUsd(q.fiftyTwoWeekHigh),
        low52wFormatted: fmtUsd(q.fiftyTwoWeekLow),
        volumeFormatted: q.dollarVolume ? fmtUsdCompact(q.dollarVolume) : (q.volume ? `${Math.round(q.volume).toLocaleString('en-US')} contracts` : null),
        sparkline7d: q.sparkline7d || null
      };
    };

    const oilMacro = formatMacroQuote(oilQ, 2) || prev?.macro?.oil || null;
    const brentMacro = formatMacroQuote(brentQ, 2) || prev?.macro?.brent || null;
    const goldMacro = formatMacroQuote(goldFutQ, 2) || prev?.macro?.gold || null;
    const silverMacro = formatMacroQuote(silverFutQ, 2) || prev?.macro?.silver || null;
    const brentWtiSpread = (brentMacro?.price && oilMacro?.price)
      ? Number((brentMacro.price - oilMacro.price).toFixed(2))
      : (prev?.macro?.brentWtiSpread ?? null);

    const extraMacro = {
      dxy: formatMacroQuote(dxyQ, 2) || prev?.macro?.dxy || null,
      oil: oilMacro,
      brent: brentMacro,
      brentWtiSpread,
      gold: goldMacro,
      silver: silverMacro
    };
    Object.assign(macro, extraMacro);

    // Plain-English live story explaining where world money is flowing right now
    let flowNarrative = prev?.flowNarrative || '';
    if (moneyFlows.length >= 2) {
      const topWinner = moneyFlows[0];
      const topRunner = moneyFlows[1];
      const laggard = moneyFlows[moneyFlows.length - 1];
      const stockMood = stockFearGreed ? `${stockFearGreed.rating} (${stockFearGreed.score}/100)` : 'Cautious';
      const cryptoMood = cryptoFearGreed ? `${cryptoFearGreed.rating} (${cryptoFearGreed.score}/100)` : 'Cautious';
      flowNarrative = `Global mood is cautious — Stocks show ${stockMood} while Crypto sits in ${cryptoMood}. Today, money is flowing fastest into ${topWinner.bucket} (${topWinner.changeFormatted}) and ${topRunner.bucket} (${topRunner.changeFormatted}), while rotating out of ${laggard.bucket} (${laggard.changeFormatted}).`;
    }

    const kpis = [
      sentiment,
      etfVolumeKpi,
      indiaFlowKpi,
      derivativesOiKpi,
      m2Kpi
    ].filter(Boolean);

    const goldUsdOz = Number(extraMacro.gold?.price || prev?.wealthBenchmarks?.current?.goldUsdOz || 0) || null;
    const sp500Live = wmBySymbol.get('^GSPC')?.price ?? prev?.wealthBenchmarks?.current?.sp500 ?? null;
    const nasdaqLive = wmBySymbol.get('^IXIC')?.price ?? prev?.wealthBenchmarks?.current?.nasdaq ?? null;
    const niftyLive = wmBySymbol.get('^NSEI')?.price ?? prev?.wealthBenchmarks?.current?.nifty50 ?? null;
    const sensexLive = wmBySymbol.get('^BSESN')?.price ?? prev?.wealthBenchmarks?.current?.sensex ?? null;
    const btcLivePrice = (btcYahooRes.status === 'fulfilled' && btcYahooRes.value?.price) ? Number(btcYahooRes.value.price.toFixed(2)) : btcPrice;
    const btcChgPct = (btcYahooRes.status === 'fulfilled' && Number.isFinite(btcYahooRes.value?.dayChgPct))
      ? Number(btcYahooRes.value.dayChgPct.toFixed(2))
      : (prev?._meta?.btcChgPct ?? null);
    const histBundle = wealthHistoryRes.status === 'fulfilled' && wealthHistoryRes.value
      ? wealthHistoryRes.value
      : { history: prev?.wealthBenchmarks?.history || {}, historyUpdatedAt: prev?.wealthBenchmarks?.historyUpdatedAt || nowIso };

    const prevFx = prev?.wealthBenchmarks?.current?.fxPerUsd || {};
    const safeInvFx = (sym, fallback, dec = 4) => {
      const p = wmBySymbol.get(sym)?.price;
      return (p && p > 0) ? Number((1 / p).toFixed(dec)) : (fallback ?? null);
    };
    const safeDirFx = (sym, fallback, dec = 4) => {
      const p = wmBySymbol.get(sym)?.price;
      return (p && p > 0) ? Number(p.toFixed(dec)) : (fallback ?? null);
    };
    const fxPerUsd = {
      USD: 1,
      INR: usdInr ? Number(usdInr.toFixed(2)) : (prevFx.INR ?? null),
      EUR: safeInvFx('EURUSD=X', prevFx.EUR, 4),
      GBP: safeInvFx('GBPUSD=X', prevFx.GBP, 4),
      AUD: safeInvFx('AUDUSD=X', prevFx.AUD, 4),
      AED: safeDirFx('AED=X', prevFx.AED ?? 3.6725, 4),
      SGD: safeDirFx('USDSGD=X', prevFx.SGD, 4),
      JPY: safeDirFx('USDJPY=X', prevFx.JPY, 2),
      CAD: safeDirFx('USDCAD=X', prevFx.CAD, 4)
    };

    const wealthBenchmarks = {
      historyUpdatedAt: histBundle.historyUpdatedAt,
      history: histBundle.history,
      current: {
        goldUsdOz: goldUsdOz ? Number(goldUsdOz.toFixed(2)) : null,
        goldUsdPerGram: goldUsdOz ? Number((goldUsdOz / 31.1035).toFixed(2)) : null,
        goldInrPer10g: (goldUsdOz && usdInr) ? Math.round((goldUsdOz / 31.1035) * usdInr * 10) : null,
        sp500: sp500Live ? Number(sp500Live.toFixed(2)) : null,
        nasdaq: nasdaqLive ? Number(nasdaqLive.toFixed(2)) : null,
        nifty50: niftyLive ? Number(niftyLive.toFixed(2)) : null,
        sensex: sensexLive ? Number(sensexLive.toFixed(2)) : null,
        btcUsd: btcLivePrice || null,
        btcChgPct,
        usdInr: usdInr ? Number(usdInr.toFixed(2)) : null,
        fxPerUsd,
        indiaCpiYoY: indiaCpiYoY?.yoy ?? prev?.wealthBenchmarks?.current?.indiaCpiYoY ?? null,
        usPceYoY: pceYoY?.yoy ?? prev?.wealthBenchmarks?.current?.usPceYoY ?? null
      }
    };

    const defiFlows = (defiRes.status === 'fulfilled' && defiRes.value)
      ? defiRes.value
      : (prev?.defiFlows || null);

    const payload = {
      updatedAt: nowIso,
      kpis,
      stockFearGreed,
      cryptoFearGreed,
      worldEquities,
      worldIndices: worldIndices.length ? worldIndices : (prev?.worldIndices || []),
      moneyFlows: moneyFlows.length ? moneyFlows : (prev?.moneyFlows || []),
      flowNarrative,
      etfs: etfRows,
      nseFlows,
      macro,
      cryptoGlobal,
      defiFlows,
      centralBanks,
      wealthBenchmarks,
      indiaMarket,
      usEquities: usEquities.length ? usEquities : (prev?.usEquities || []),
      top100Equities: top100Equities.length ? top100Equities : (prev?.top100Equities || []),
      _meta: {
        btcPrice: btcLivePrice,
        btcChgPct,
        usdInr,
        sources: [
          'Alternative.me',
          'CoinGecko',
          'DefiLlama',
          'Yahoo Finance',
          'NSE India',
          'Federal Reserve FRED',
          'Reserve Bank of India',
          'Bank of England',
          'World Bank'
        ]
      }
    };

    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(TELEMETRY_FILE, JSON.stringify(payload, null, 2), 'utf8');
      writeMarketAnomalies(detectMarketAnomalies(payload));
    } catch {
      try { fs.writeFileSync(TMP_TELEMETRY_FILE, JSON.stringify(payload, null, 2), 'utf8'); } catch { }
    }
    return payload;
  })().finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
}

// Allow direct CLI execution: `node scripts/telemetryUpdater.js`
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  refreshTelemetry({ force: true })
    .then((data) => {
      console.log(`✅ Live telemetry updated at ${data.updatedAt}`);
      console.log(`   KPIs: ${data.kpis.length}, ETFs: ${data.etfs.length}, Central Banks: ${data.centralBanks.length}`);
      if (data.nseFlows) {
        console.log(`   NSE (${data.nseFlows.asOfDate}): DII ${data.nseFlows.diiNetFormatted} | FII ${data.nseFlows.fiiNetFormatted}`);
      }
    })
    .catch((err) => {
      console.error('❌ Telemetry update failed:', err.message);
      process.exit(1);
    });
}
