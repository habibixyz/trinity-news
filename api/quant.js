/**
 * Serverless GET handler for `/api/quant`.
 * Provides live Yahoo Finance quantitative metrics (returns, annualized volatility,
 * rolling sigma Z-scores, Sharpe, full-period TDD Sortino, 95% Historical VaR, max drawdown, beta),
 * 1m/5m intraday VWAP & session range snapshots, global symbol search, SEC EDGAR filings +
 * descriptive post-filing drift (exact Student's t-test p-values), and correlation matrices.
 */

const TRADING_DAYS = 252;
const YAHOO_HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; TrinityQuant/1.0)' };
const SEC_HEADERS = {
  'User-Agent': 'TrinityQuantEngine/1.0 (https://www.trinity9.online; tanizcoldz@gmail.com)',
  Accept: 'application/json'
};

let secTickerCache = null;
const ohlcvCache = new Map();
const BENCHMARK_TTL_SYMS = new Set(['SPY', '^NSEI', '^BSESN']);
const SAFE_SYMBOL_RE = /^[A-Za-z0-9.^=\-_]{1,20}$/;

function roundNum(val, decimals = 4) {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

function defaultBenchmarkFor(symbol) {
  const upper = String(symbol || '').toUpperCase().trim();
  if (upper.endsWith('.NS') || upper.endsWith('.BO') || upper === '^NSEI' || upper === '^BSESN') {
    return '^NSEI';
  }
  return 'SPY';
}

function inferCurrency(symbol, meta = {}) {
  const c = String(meta?.currency || '').toUpperCase().trim();
  if (c) return c;
  const upper = String(symbol || '').toUpperCase().trim();
  if (upper.endsWith('.NS') || upper.endsWith('.BO') || upper === '^NSEI' || upper === '^BSESN') {
    return 'INR';
  }
  return 'USD';
}

function defaultRiskFreeForCurrency(currency) {
  return String(currency || '').toUpperCase() === 'INR' ? 0.065 : 0.045;
}

function isUsSecEligible(symbol) {
  const upper = String(symbol || '').toUpperCase().trim();
  return !(
    upper.startsWith('^') ||
    upper.endsWith('.NS') ||
    upper.endsWith('.BO') ||
    upper.includes('=') ||
    upper.includes('-')
  );
}

function formatSessionDate(unixSec, tzName) {
  const d = new Date(Number(unixSec) * 1000);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tzName || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function formatLocalTimestamp(unixSec, tzName) {
  const d = new Date(Number(unixSec) * 1000);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tzName || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZoneName: 'short'
    }).format(d);
  } catch {
    return d.toISOString();
  }
}

function extractQuoteMeta(payload, symbol) {
  const meta = payload?.meta || {};
  const marketState = String(meta.marketState || 'CLOSED').toUpperCase();
  const tzName = String(meta.exchangeTimezoneName || 'UTC');
  const delayMinRaw = meta.exchangeDataDelayedBy;
  const exchangeDelayMinutes = Number.isFinite(Number(delayMinRaw)) ? Number(delayMinRaw) : null;
  const regTime = meta.regularMarketTime;
  const regIso = regTime ? new Date(Number(regTime) * 1000).toISOString().replace('.000Z', 'Z') : null;
  let dataBasis = 'END_OF_DAY_CLOSE';
  if (exchangeDelayMinutes && exchangeDelayMinutes > 0 && marketState === 'REGULAR') {
    dataBasis = `EXCHANGE_DELAYED_${exchangeDelayMinutes}M`;
  } else if (marketState === 'REGULAR') {
    dataBasis = 'SESSION_FEED_DELAY_UNVERIFIED';
  } else if (['PRE', 'POST', 'PREPRE', 'POSTPOST'].includes(marketState)) {
    dataBasis = 'EXTENDED_HOURS_UNVERIFIED';
  }

  return {
    symbol: meta.symbol || symbol,
    currency: inferCurrency(symbol, meta),
    exchangeName: meta.exchangeName || meta.fullExchangeName || '',
    exchangeTimezone: tzName,
    instrumentType: meta.instrumentType || '',
    marketState,
    exchangeDelayMinutes,
    dataBasis,
    provider: 'Yahoo Finance Chart API v8 (unverified delay/SLA)',
    regularMarketPrice: roundNum(Number(meta.regularMarketPrice), 4),
    previousClose: roundNum(Number(meta.chartPreviousClose ?? meta.previousClose), 4),
    regularMarketDayHigh: roundNum(Number(meta.regularMarketDayHigh), 4),
    regularMarketDayLow: roundNum(Number(meta.regularMarketDayLow), 4),
    regularMarketVolume: meta.regularMarketVolume ? Number(meta.regularMarketVolume) : null,
    regularMarketTimeIso: regIso
  };
}

async function fetchJsonWithTimeout(url, headers = {}, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOhlcvBars(symbol, rangeStr = '2y') {
  const cleanSym = symbol.trim().toUpperCase();
  const cleanRange = ['3mo', '6mo', '1y', '2y', '5y'].includes(rangeStr) ? rangeStr : '2y';
  const cacheKey = `${cleanSym}|${cleanRange}`;
  const ttlMs = BENCHMARK_TTL_SYMS.has(cleanSym) ? 300_000 : 120_000;
  const cached = ohlcvCache.get(cacheKey);
  if (cached && (Date.now() - cached.ts) < ttlMs) {
    return cached.value;
  }

  const encoded = encodeURIComponent(cleanSym);
  const urls = [
    `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=${cleanRange}&interval=1d&events=history`,
    `https://query2.finance.yahoo.com/v8/finance/chart/${encoded}?range=${cleanRange}&interval=1d&events=history`
  ];

  let payload = null;
  let lastErr = null;
  for (const url of urls) {
    try {
      const data = await fetchJsonWithTimeout(url, YAHOO_HEADERS, 10000);
      if (data?.chart?.result?.[0]) {
        payload = data.chart.result[0];
        break;
      }
    } catch (err) {
      lastErr = err;
    }
  }
  if (!payload) {
    throw new Error(`Unable to fetch market history for ${symbol}: ${lastErr?.message || 'no data'}`);
  }

  const quoteMeta = extractQuoteMeta(payload, symbol);
  const tzName = quoteMeta.exchangeTimezone || 'UTC';
  const timestamps = payload.timestamp || [];
  const quoteObj = payload.indicators?.quote?.[0] || {};
  const adjObj = payload.indicators?.adjclose?.[0] || {};
  const closes = quoteObj.close || [];
  const adj = adjObj.adjclose || closes;

  const byDate = new Map();
  for (let i = 0; i < timestamps.length; i += 1) {
    const rawClose = closes[i];
    const rawAdj = adj[i] ?? rawClose;
    const price = Number(rawAdj);
    if (!Number.isFinite(rawClose) || !Number.isFinite(price) || price <= 0) continue;
    const date = formatSessionDate(timestamps[i], tzName);
    byDate.set(date, { date, price });
  }

  const result = {
    bars: Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date)),
    meta: quoteMeta
  };
  if (ohlcvCache.size >= 150) ohlcvCache.clear();
  ohlcvCache.set(cacheKey, { ts: Date.now(), value: result });
  return result;
}

async function fetchIntradaySnapshot(symbol) {
  const encoded = encodeURIComponent(symbol.trim());
  let payload = null;
  let usedInterval = '1m';
  for (const interval of ['1m', '5m']) {
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=1d&interval=${interval}`;
      const data = await fetchJsonWithTimeout(url, YAHOO_HEADERS, 7500);
      const res0 = data?.chart?.result?.[0];
      if (res0 && (res0.timestamp || []).length) {
        payload = res0;
        usedInterval = interval;
        break;
      }
    } catch { }
  }
  if (!payload) return null;

  const meta = extractQuoteMeta(payload, symbol);
  const ts = payload.timestamp || [];
  const q = payload.indicators?.quote?.[0] || {};
  const closes = q.close || [];
  const highs = q.high || closes;
  const lows = q.low || closes;
  const vols = q.volume || [];

  const validPrices = [];
  const validHighs = [];
  const validLows = [];
  let pvSum = 0;
  let vSum = 0;
  let lastTs = null;

  for (let i = 0; i < closes.length; i += 1) {
    const p = Number(closes[i]);
    if (!Number.isFinite(p) || p <= 0) continue;
    const h = Number.isFinite(Number(highs[i])) && highs[i] !== null ? Number(highs[i]) : p;
    const l = Number.isFinite(Number(lows[i])) && lows[i] !== null ? Number(lows[i]) : p;
    const v = Number.isFinite(Number(vols[i])) && vols[i] !== null ? Number(vols[i]) : 0;
    validPrices.push(p);
    validHighs.push(h);
    validLows.push(l);
    if (v > 0) {
      pvSum += ((h + l + p) / 3) * v;
      vSum += v;
    }
    if (ts[i]) lastTs = ts[i];
  }

  if (!validPrices.length) return null;

  const latestPx = meta.regularMarketPrice || validPrices[validPrices.length - 1];
  const dayHigh = meta.regularMarketDayHigh || Math.max(...validHighs);
  const dayLow = meta.regularMarketDayLow || Math.min(...validLows);
  const vwap = vSum > 0 ? pvSum / vSum : null;
  const vsVwapPct = vwap ? ((latestPx / vwap - 1) * 100) : null;
  const rangePosPct = dayHigh > dayLow ? ((latestPx - dayLow) / (dayHigh - dayLow)) * 100 : null;

  return {
    interval: usedInterval,
    bars1dCount: validPrices.length,
    latestSessionPrice: roundNum(latestPx, 4),
    intradayVwap: roundNum(vwap, 4),
    vsVwapPct: roundNum(vsVwapPct, 2),
    dayHigh: roundNum(dayHigh, 4),
    dayLow: roundNum(dayLow, 4),
    dayRangePositionPct: roundNum(rangePosPct, 1),
    lastBarLocal: lastTs ? formatLocalTimestamp(lastTs, meta.exchangeTimezone) : null,
    quote: meta
  };
}

async function searchSymbols(query, limit = 10) {
  const clean = String(query || '').trim();
  if (!clean) return [];
  const cap = Math.min(15, Math.max(1, Number(limit) || 10));
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(clean)}&quotesCount=${cap}&newsCount=0`;
  const data = await fetchJsonWithTimeout(url, YAHOO_HEADERS, 6000);
  const out = [];
  for (const q of data?.quotes || []) {
    const sym = String(q?.symbol || '').trim();
    if (!sym) continue;
    out.push({
      symbol: sym,
      name: String(q.shortname || q.longname || sym),
      exchange: String(q.exchDisp || q.exchange || ''),
      type: String(q.quoteType || q.typeDisp || '')
    });
    if (out.length >= cap) break;
  }
  return out;
}

function mean(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

function sampleStd(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const ss = arr.reduce((acc, x) => acc + (x - m) ** 2, 0);
  return Math.sqrt(ss / (arr.length - 1));
}

function percentile(sortedOrRaw, p) {
  if (!sortedOrRaw.length) return 0;
  const s = [...sortedOrRaw].sort((a, b) => a - b);
  const idx = (p / 100) * (s.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return s[lo];
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
}

function median(arr) {
  return percentile(arr, 50);
}

function rollingZScore(series, lookback = 60) {
  if (series.length < 10) return null;
  const latest = series[series.length - 1];
  const hist = series.length > lookback
    ? series.slice(series.length - lookback - 1, -1)
    : series.slice(0, -1);
  if (hist.length < 5) return null;
  const sd = sampleStd(hist);
  if (!Number.isFinite(sd) || sd <= 1e-12) return 0;
  return (latest - mean(hist)) / sd;
}

// Lanczos log-gamma + Lentz continued fraction regularized incomplete beta I_x(a, b)
// Matches scipy.stats.ttest_1samp two-tailed Student-t p-value to high precision.
function logGamma(z) {
  const g = 7;
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = p[0];
  for (let i = 1; i < p.length; i += 1) x += p[i] / (zm + i);
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a, b, x) {
  const MAXIT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function betaInc(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function studentTTwoTailedPValue(tStat, df) {
  if (!Number.isFinite(tStat) || !Number.isFinite(df) || df < 1) return null;
  const x = df / (df + tStat * tStat);
  return Math.max(0, Math.min(1, betaInc(df / 2, 0.5, x)));
}

function summarizeHorizon(values) {
  if (!values.length) return { count: 0 };
  const m = mean(values);
  const sd = sampleStd(values);
  let tStat = null;
  let pValue = null;
  if (values.length >= 2 && sd > 1e-12) {
    const t = m / (sd / Math.sqrt(values.length));
    tStat = roundNum(t, 3);
    pValue = roundNum(studentTTwoTailedPValue(t, values.length - 1), 4);
  }
  const wins = values.filter((v) => v > 0).length;
  return {
    count: values.length,
    medianPct: roundNum(median(values), 2),
    meanPct: roundNum(m, 2),
    winRatePct: roundNum((wins / values.length) * 100, 1),
    minPct: roundNum(Math.min(...values), 2),
    maxPct: roundNum(Math.max(...values), 2),
    tStat,
    pValue
  };
}

function computeReturns(bars) {
  const rets = [];
  const logRets = [];
  const byDate = new Map();
  for (let i = 1; i < bars.length; i += 1) {
    const r = bars[i].price / bars[i - 1].price - 1;
    const lr = Math.log(bars[i].price / bars[i - 1].price);
    rets.push(r);
    logRets.push(lr);
    byDate.set(bars[i].date, r);
  }
  return { rets, logRets, byDate };
}

function computePairStats(pairs) {
  const xs = pairs.map((p) => p[0]);
  const ys = pairs.map((p) => p[1]);
  const mx = mean(xs);
  const my = mean(ys);
  let cov = 0;
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < pairs.length; i += 1) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    cov += dx * dy;
    vx += dx * dx;
    vy += dy * dy;
  }
  const denom = pairs.length - 1;
  const covS = cov / denom;
  const vxS = vx / denom;
  const vyS = vy / denom;
  const beta = vyS > 1e-12 ? covS / vyS : null;
  const corr = vxS > 1e-12 && vyS > 1e-12 ? covS / Math.sqrt(vxS * vyS) : null;
  return { beta, corr };
}

export function computeQuantMetrics(bars, symbol, benchBars, benchSymbol, riskFreeAnnual = null, marketMeta = null) {
  if (bars.length < 30) {
    throw new Error(`Need at least 30 price bars for quant calculations (got ${bars.length})`);
  }

  const currency = inferCurrency(symbol, marketMeta);
  const effectiveRf = riskFreeAnnual !== null && riskFreeAnnual !== undefined
    ? Number(riskFreeAnnual)
    : defaultRiskFreeForCurrency(currency);

  const prices = bars.map((b) => b.price);
  const { rets, logRets, byDate } = computeReturns(bars);
  const nDays = rets.length;
  const latest = bars[bars.length - 1];

  const ret1d = rets[rets.length - 1] * 100;
  const ret5d = prices.length >= 6 ? (prices[prices.length - 1] / prices[prices.length - 6] - 1) * 100 : null;
  const ret20d = prices.length >= 21 ? (prices[prices.length - 1] / prices[prices.length - 21] - 1) * 100 : null;
  const totalRet = (prices[prices.length - 1] / prices[0] - 1) * 100;
  const cagr = ((prices[prices.length - 1] / prices[0]) ** (TRADING_DAYS / nDays) - 1) * 100;

  const vol20d = logRets.length >= 20 ? sampleStd(logRets.slice(-20)) * Math.sqrt(TRADING_DAYS) * 100 : null;
  const vol60d = logRets.length >= 60 ? sampleStd(logRets.slice(-60)) * Math.sqrt(TRADING_DAYS) * 100 : null;
  const volFull = sampleStd(logRets) * Math.sqrt(TRADING_DAYS) * 100;

  const z1d = rollingZScore(logRets, 60);
  const logRets5d = [];
  for (let i = 5; i < prices.length; i += 1) {
    logRets5d.push(Math.log(prices[i] / prices[i - 5]));
  }
  const z5d = rollingZScore(logRets5d, 60);

  const rfDaily = effectiveRf / TRADING_DAYS;
  const excess = rets.map((r) => r - rfDaily);
  const sdDaily = sampleStd(rets);
  const sharpe = sdDaily > 1e-12 ? (mean(excess) / sdDaily) * Math.sqrt(TRADING_DAYS) : 0;

  // Full-period Target Downside Deviation (Sortino & Price / CFA Institute convention)
  const sqDownside = excess.map((x) => {
    const neg = Math.min(x, 0);
    return neg * neg;
  });
  const tddDaily = sqDownside.length ? Math.sqrt(mean(sqDownside)) : 0;
  const sortino = tddDaily > 1e-12 ? (mean(excess) / tddDaily) * Math.sqrt(TRADING_DAYS) : 0;

  let peak = prices[0];
  let peakIdx = 0;
  let runningPeakIdx = 0;
  let troughIdx = 0;
  let maxDd = 0;
  for (let i = 0; i < prices.length; i += 1) {
    if (prices[i] > peak) {
      peak = prices[i];
      runningPeakIdx = i;
    }
    const dd = prices[i] / peak - 1;
    if (dd < maxDd) {
      maxDd = dd;
      troughIdx = i;
      peakIdx = runningPeakIdx;
    }
  }

  const var95 = percentile(rets, 5) * 100;
  const histRets = rets.slice(0, -1);
  const latestRet = rets[rets.length - 1];
  const pctRank1d = histRets.length > 10
    ? (histRets.filter((r) => r <= latestRet).length / histRets.length) * 100
    : null;

  const absZ = z1d === null ? 0 : Math.abs(z1d);
  const regime = absZ >= 2.5 ? 'EXTREME_SIGMA' : (absZ >= 1.75 ? 'ELEVATED_SIGMA' : 'NORMAL');

  let benchmarkRelative = null;
  if (benchBars && benchBars.length >= 30) {
    const benchRets = computeReturns(benchBars).byDate;
    const joined = [];
    for (const [dt, r] of byDate.entries()) {
      if (benchRets.has(dt)) joined.push([r, benchRets.get(dt)]);
    }
    if (joined.length >= 30) {
      const fullStats = computePairStats(joined);
      const tailStats = computePairStats(joined.slice(-30));
      benchmarkRelative = {
        benchmark: benchSymbol,
        overlappingDays: joined.length,
        beta: roundNum(fullStats.beta, 3),
        correlationFull: roundNum(fullStats.corr, 3),
        correlation30d: roundNum(tailStats.corr, 3),
        correlationShift:
          tailStats.corr !== null && fullStats.corr !== null
            ? roundNum(tailStats.corr - fullStats.corr, 3)
            : null
      };
    }
  }

  return {
    symbol,
    currency,
    asOfDate: latest.date,
    barsAnalyzed: prices.length,
    latestPrice: roundNum(latest.price, 4),
    quote: marketMeta || null,
    returnsPct: {
      '1d': roundNum(ret1d, 2),
      '5d': roundNum(ret5d, 2),
      '20d': roundNum(ret20d, 2),
      totalPeriod: roundNum(totalRet, 2),
      annualizedCagr: roundNum(cagr, 2)
    },
    volatilityAnnualPct: {
      '20d': roundNum(vol20d, 2),
      '60d': roundNum(vol60d, 2),
      fullPeriod: roundNum(volFull, 2)
    },
    sigma: {
      zScore1d: roundNum(z1d, 2),
      zScore5d: roundNum(z5d, 2),
      percentileRank1d: roundNum(pctRank1d, 1),
      percentileBasis: 'signed_daily_return_percentile',
      signalRegime: regime
    },
    risk: {
      sharpeRatio: roundNum(sharpe, 2),
      sortinoRatio: roundNum(sortino, 2),
      sortinoConvention: 'full_period_target_downside_deviation',
      riskFreeAnnualPct: roundNum(effectiveRf * 100, 2),
      riskFreeSource: riskFreeAnnual !== null && riskFreeAnnual !== undefined
        ? 'user_override'
        : 'static_currency_benchmark_assumption',
      historicalVar95DailyPct: roundNum(var95, 2),
      maxDrawdownPct: roundNum(maxDd * 100, 2),
      drawdownPeakDate: bars[peakIdx].date,
      drawdownTroughDate: bars[troughIdx].date
    },
    benchmarkRelative
  };
}

function searchSortedLeft(sortedDates, target) {
  let lo = 0;
  let hi = sortedDates.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sortedDates[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function runEventStudy(bars, eventDates, symbol, benchBars, horizons = [1, 5, 20]) {
  if (bars.length < 5) return null;
  const dates = bars.map((b) => b.date);
  const benchDates = benchBars ? benchBars.map((b) => b.date) : null;
  const cleanDates = Array.from(new Set((eventDates || []).map((d) => String(d).slice(0, 10)).filter(Boolean))).sort();

  const rawSeries = { eventDay: [], post1d: [], post5d: [], post20d: [] };
  const excessSeries = { eventDay: [], post1d: [], post5d: [], post20d: [] };
  const eventsDetail = [];

  for (const evDate of cleanDates) {
    const pos = searchSortedLeft(dates, evDate);
    if (pos <= 0 || pos >= bars.length) continue;

    const t0Date = dates[pos];
    const t0Price = bars[pos].price;
    const prevPrice = bars[pos - 1].price;
    const evDayPct = (t0Price / prevPrice - 1) * 100;
    rawSeries.eventDay.push(evDayPct);

    let bPos = -1;
    if (benchBars && benchDates) {
      const idx = searchSortedLeft(benchDates, t0Date);
      if (idx > 0 && idx < benchBars.length) {
        bPos = idx;
        const bEvPct = (benchBars[idx].price / benchBars[idx - 1].price - 1) * 100;
        excessSeries.eventDay.push(evDayPct - bEvPct);
      }
    }

    const row = {
      eventDate: evDate,
      tradingDayT0: t0Date,
      eventDayPct: roundNum(evDayPct, 2)
    };

    for (const h of horizons) {
      const key = `post${h}d`;
      if (pos + h < bars.length) {
        const fwd = (bars[pos + h].price / t0Price - 1) * 100;
        rawSeries[key].push(fwd);
        row[key] = roundNum(fwd, 2);
        if (bPos > 0 && bPos + h < benchBars.length) {
          const bFwd = (benchBars[bPos + h].price / benchBars[bPos].price - 1) * 100;
          const ex = fwd - bFwd;
          excessSeries[key].push(ex);
          row[`excessPost${h}d`] = roundNum(ex, 2);
        }
      }
    }
    eventsDetail.push(row);
  }

  const rawReturnSummary = {};
  const excessReturnSummary = benchBars ? {} : null;
  for (const key of Object.keys(rawSeries)) {
    rawReturnSummary[key] = summarizeHorizon(rawSeries[key]);
    if (excessReturnSummary) excessReturnSummary[key] = summarizeHorizon(excessSeries[key]);
  }

  return {
    symbol,
    studyType: 'descriptive_post_filing_performance',
    methodologyNote:
      'Descriptive historical post-filing return summary only (T0 = first trading session on/after filing date; close-to-close basis without intraday release timestamps or a multi-factor normal-return model). Not statistical proof of predictive alpha.',
    eventsMatched: eventsDetail.length,
    horizons,
    rawReturnSummary,
    excessReturnSummary,
    events: eventsDetail.slice(-15)
  };
}

async function resolveSecCompany(ticker) {
  if (!secTickerCache) {
    const raw = await fetchJsonWithTimeout('https://www.sec.gov/files/company_tickers.json', SEC_HEADERS, 10000);
    secTickerCache = new Map();
    for (const row of Object.values(raw || {})) {
      if (!row?.ticker) continue;
      secTickerCache.set(String(row.ticker).toUpperCase(), {
        cik: String(row.cik_str).padStart(10, '0'),
        title: String(row.title || row.ticker),
        ticker: String(row.ticker).toUpperCase()
      });
    }
  }
  return secTickerCache.get(ticker.toUpperCase()) || null;
}

async function fetchSecFilings(ticker, forms = ['8-K', '10-Q'], limit = 16) {
  const company = await resolveSecCompany(ticker);
  if (!company) return { symbol: ticker, found: false, filingCount: 0, filings: [] };

  const sub = await fetchJsonWithTimeout(
    `https://data.sec.gov/submissions/CIK${company.cik}.json`,
    SEC_HEADERS,
    10000
  );
  const recent = sub?.filings?.recent || {};
  const formArr = recent.form || [];
  const dates = recent.filingDate || [];
  const accs = recent.accessionNumber || [];
  const docs = recent.primaryDocument || [];
  const descs = recent.primaryDocDescription || [];
  const want = new Set(forms.map((f) => f.toUpperCase()));
  const cikInt = String(Number(company.cik));

  const filings = [];
  for (let i = 0; i < formArr.length; i += 1) {
    if (!want.has(String(formArr[i] || '').toUpperCase())) continue;
    const accNoDash = String(accs[i] || '').replace(/-/g, '');
    const docUrl = `https://www.sec.gov/Archives/edgar/data/${cikInt}/${accNoDash}/${docs[i]}`;
    filings.push({
      form: formArr[i],
      filingDate: dates[i],
      accessionNumber: accs[i],
      primaryDocument: docs[i],
      description: descs[i] || formArr[i],
      documentUrl: docUrl,
      url: docUrl
    });
    if (filings.length >= limit) break;
  }

  return {
    symbol: ticker,
    found: filings.length > 0,
    cik: company.cik,
    companyName: sub?.name || company.title,
    filingCount: filings.length,
    filings
  };
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=180');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const q = req.query || {};
  try {
    if (q.mode === 'quote') {
      res.setHeader('Cache-Control', 'no-store');
      const symbol = String(q.symbol || '').trim().toUpperCase();
      if (!SAFE_SYMBOL_RE.test(symbol)) {
        return res.status(400).json({ error: 'Invalid ticker symbol.' });
      }
      const intraday = await fetchIntradaySnapshot(symbol);
      if (!intraday) {
        return res.status(404).json({ error: `No quote snapshot available for ${symbol}` });
      }
      return res.status(200).json({ engine: 'node-serverless', symbol, intraday });
    }

    if (q.mode === 'search') {
      const term = String(q.q || '').trim();
      if (!term) return res.status(400).json({ error: 'Provide search query ?q=' });
      const quotes = await searchSymbols(term, q.limit || 10);
      return res.status(200).json({ query: term, quotes });
    }

    if (q.mode === 'corr') {
      const syms = String(q.symbols || 'NVDA,AAPL,SPY,GLD')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => SAFE_SYMBOL_RE.test(s))
        .slice(0, 8);
      if (syms.length < 2) {
        return res.status(400).json({ error: 'Provide at least 2 valid comma-separated symbols.' });
      }
      const win = Math.max(15, Math.min(252, Number(q.window) || 60));
      const allSeries = await Promise.all(syms.map((s) => fetchOhlcvBars(s, '1y')));
      const retMaps = allSeries.map((series) => computeReturns(series.bars).byDate);
      const commonDates = Array.from(retMaps[0].keys())
        .filter((d) => retMaps.every((m) => m.has(d)))
        .sort()
        .slice(-win);

      const matrix = {};
      for (let i = 0; i < syms.length; i += 1) {
        matrix[syms[i]] = {};
        for (let j = 0; j < syms.length; j += 1) {
          if (i === j) {
            matrix[syms[i]][syms[j]] = 1;
          } else {
            const pairs = commonDates.map((d) => [retMaps[i].get(d), retMaps[j].get(d)]);
            matrix[syms[i]][syms[j]] = pairs.length >= 10 ? roundNum(computePairStats(pairs).corr, 3) : null;
          }
        }
      }
      return res.status(200).json({
        engine: 'node-serverless',
        windowDays: commonDates.length,
        asOfDate: commonDates[commonDates.length - 1] || null,
        matrix
      });
    }

    const symbol = String(q.symbol || 'NVDA').trim().toUpperCase();
    if (!SAFE_SYMBOL_RE.test(symbol)) {
      return res.status(400).json({ error: 'Invalid ticker symbol.' });
    }
    const benchmark = String(q.benchmark || defaultBenchmarkFor(symbol)).trim().toUpperCase();
    const rangeStr = String(q.range || q.range_str || '2y').trim();
    const rfParsed = q.rf !== undefined && q.rf !== '' ? Number(q.rf) : null;
    const rfAnnual = rfParsed !== null && Number.isFinite(rfParsed) && rfParsed >= 0 && rfParsed <= 25
      ? rfParsed / 100
      : null;
    const lite = q.lite === '1' || q.lite === 'true';
    const forms = String(q.forms || '8-K,10-Q')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 4);

    const [assetSeries, benchSeries, intraday, filingsRes] = await Promise.all([
      fetchOhlcvBars(symbol, rangeStr),
      benchmark !== symbol ? fetchOhlcvBars(benchmark, rangeStr).catch(() => null) : Promise.resolve(null),
      lite ? Promise.resolve(null) : fetchIntradaySnapshot(symbol).catch(() => null),
      (!lite && isUsSecEligible(symbol))
        ? fetchSecFilings(symbol, forms.length ? forms : ['8-K', '10-Q'], 16).catch((err) => ({ symbol, found: false, error: err.message }))
        : Promise.resolve(null)
    ]);

    const quant = computeQuantMetrics(
      assetSeries.bars,
      symbol,
      benchSeries ? benchSeries.bars : null,
      benchmark,
      rfAnnual,
      intraday?.quote || assetSeries.meta
    );

    const filings = filingsRes;
    let eventStudy = null;
    if (filings && !filings.error) {
      const dates = (filings.filings || []).map((f) => f.filingDate).filter(Boolean);
      if (dates.length) {
        eventStudy = runEventStudy(assetSeries.bars, dates, symbol, benchSeries ? benchSeries.bars : null);
      }
    }

    return res.status(200).json({
      engine: 'node-serverless',
      lite,
      symbol,
      benchmark,
      range: rangeStr,
      quant,
      intraday,
      filings,
      eventStudy
    });
  } catch (err) {
    return res.status(400).json({ error: err?.message || 'Quant calculation failed.' });
  }
}
