/**
 * TRINITY9 — Real Wealth Check + Morning Market Status Card
 *
 * Interactive client-side purchasing power calculator (priced in Gold, USD,
 * NIFTY 50, S&P 500, Nasdaq & Bitcoin using live Yahoo/FRED/CoinGecko telemetry)
 * plus a 1-click Canvas PNG Morning Market Card generator for social sharing.
 */

import { renderWealthBooksShelf } from './amazonPicks.js';

export const CURRENCY_CODES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY', 'AUD', 'CAD'];

export const CURRENCY_CONFIG = {
  INR: {
    code: 'INR',
    symbol: '₹',
    btnLabel: 'INR · ₹',
    name: 'India (INR)',
    locale: 'en-IN',
    defaultAmt: 1500000,
    step: 50000,
    safeRate: 0.068,
    safeLabel: 'Bank FD (~6.8% p.a.)',
    presets: [
      { label: '₹6L Starter', amount: 600000, growth: 20, year: '2022' },
      { label: '₹15L Mid-Career', amount: 1500000, growth: 35, year: '2022' },
      { label: '₹50L Savings', amount: 5000000, growth: 45, year: '2021' },
      { label: '₹1 Cr Goal', amount: 10000000, growth: 60, year: '2020' }
    ]
  },
  USD: {
    code: 'USD',
    symbol: '$',
    btnLabel: 'USD · $',
    name: 'United States (USD)',
    locale: 'en-US',
    defaultAmt: 120000,
    step: 5000,
    safeRate: 0.042,
    safeLabel: 'US T-Bill (~4.2% p.a.)',
    presets: [
      { label: '$65k Salary', amount: 65000, growth: 15, year: '2022' },
      { label: '$120k Tech/Fin', amount: 120000, growth: 25, year: '2022' },
      { label: '$250k Portfolio', amount: 250000, growth: 40, year: '2021' },
      { label: '$1M Target', amount: 1000000, growth: 55, year: '2020' }
    ]
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    btnLabel: 'EUR · €',
    name: 'Eurozone (EUR)',
    locale: 'en-IE',
    defaultAmt: 75000,
    step: 2500,
    safeRate: 0.030,
    safeLabel: 'Euro Deposit (~3.0% p.a.)',
    presets: [
      { label: '€45k Salary', amount: 45000, growth: 15, year: '2022' },
      { label: '€75k Mid-Career', amount: 75000, growth: 25, year: '2022' },
      { label: '€150k Savings', amount: 150000, growth: 35, year: '2021' },
      { label: '€500k Goal', amount: 500000, growth: 50, year: '2020' }
    ]
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    btnLabel: 'GBP · £',
    name: 'United Kingdom (GBP)',
    locale: 'en-GB',
    defaultAmt: 65000,
    step: 2500,
    safeRate: 0.045,
    safeLabel: 'UK Gilt / ISA (~4.5% p.a.)',
    presets: [
      { label: '£40k Salary', amount: 40000, growth: 15, year: '2022' },
      { label: '£65k Mid-Career', amount: 65000, growth: 25, year: '2022' },
      { label: '£150k Portfolio', amount: 150000, growth: 35, year: '2021' },
      { label: '£500k Target', amount: 500000, growth: 50, year: '2020' }
    ]
  },
  AED: {
    code: 'AED',
    symbol: 'AED ',
    btnLabel: 'AED',
    name: 'UAE (AED)',
    locale: 'en-US',
    defaultAmt: 300000,
    step: 10000,
    safeRate: 0.045,
    safeLabel: 'UAE Deposit (~4.5% p.a.)',
    presets: [
      { label: '150K AED', amount: 150000, growth: 18, year: '2022' },
      { label: '300K AED', amount: 300000, growth: 25, year: '2022' },
      { label: '750K AED', amount: 750000, growth: 40, year: '2021' },
      { label: '2M AED Goal', amount: 2000000, growth: 55, year: '2020' }
    ]
  },
  SGD: {
    code: 'SGD',
    symbol: 'S$',
    btnLabel: 'SGD · S$',
    name: 'Singapore (SGD)',
    locale: 'en-SG',
    defaultAmt: 120000,
    step: 5000,
    safeRate: 0.034,
    safeLabel: 'SGD T-Bill (~3.4% p.a.)',
    presets: [
      { label: 'S$60k Starter', amount: 60000, growth: 15, year: '2022' },
      { label: 'S$120k Career', amount: 120000, growth: 25, year: '2022' },
      { label: 'S$300k CPF/Sav', amount: 300000, growth: 38, year: '2021' },
      { label: 'S$1M Goal', amount: 1000000, growth: 50, year: '2020' }
    ]
  },
  JPY: {
    code: 'JPY',
    symbol: '¥',
    btnLabel: 'JPY · ¥',
    name: 'Japan (JPY)',
    locale: 'ja-JP',
    defaultAmt: 8000000,
    step: 250000,
    safeRate: 0.004,
    safeLabel: 'JPY Deposit (~0.4% p.a.)',
    presets: [
      { label: '¥5M Salary', amount: 5000000, growth: 10, year: '2022' },
      { label: '¥8M Career', amount: 8000000, growth: 15, year: '2022' },
      { label: '¥20M Savings', amount: 20000000, growth: 25, year: '2021' },
      { label: '¥50M Target', amount: 50000000, growth: 35, year: '2020' }
    ]
  },
  AUD: {
    code: 'AUD',
    symbol: 'A$',
    btnLabel: 'AUD · A$',
    name: 'Australia (AUD)',
    locale: 'en-AU',
    defaultAmt: 120000,
    step: 5000,
    safeRate: 0.043,
    safeLabel: 'AUD HISA (~4.3% p.a.)',
    presets: [
      { label: 'A$80k Salary', amount: 80000, growth: 15, year: '2022' },
      { label: 'A$120k Career', amount: 120000, growth: 25, year: '2022' },
      { label: 'A$300k Super', amount: 300000, growth: 38, year: '2021' },
      { label: 'A$1M Target', amount: 1000000, growth: 50, year: '2020' }
    ]
  },
  CAD: {
    code: 'CAD',
    symbol: 'C$',
    btnLabel: 'CAD · C$',
    name: 'Canada (CAD)',
    locale: 'en-CA',
    defaultAmt: 110000,
    step: 5000,
    safeRate: 0.038,
    safeLabel: 'CAD GIC (~3.8% p.a.)',
    presets: [
      { label: 'C$70k Salary', amount: 70000, growth: 15, year: '2022' },
      { label: 'C$110k Career', amount: 110000, growth: 25, year: '2022' },
      { label: 'C$250k TFSA', amount: 250000, growth: 35, year: '2021' },
      { label: 'C$1M Goal', amount: 1000000, growth: 50, year: '2020' }
    ]
  }
};

const FALLBACK_FX_PER_USD = {
  USD: 1,
  INR: 92.2,
  EUR: 0.93,
  GBP: 0.78,
  AED: 3.6725,
  SGD: 1.30,
  JPY: 161.8,
  AUD: 1.55,
  CAD: 1.44
};

function detectDefaultCurrency() {
  try {
    const saved = localStorage.getItem('trinity_wealth_currency');
    if (saved && CURRENCY_CONFIG[saved]) return saved;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const lang = (navigator.language || '').toUpperCase();
    if (tz.includes('Kolkata') || tz.includes('Calcutta') || lang.endsWith('-IN')) return 'INR';
    if (tz.includes('Dubai')) return 'AED';
    if (tz.includes('Singapore') || lang.endsWith('-SG')) return 'SGD';
    if (tz.includes('Tokyo') || lang.startsWith('JA')) return 'JPY';
    if (tz.startsWith('Australia/') || lang.endsWith('-AU')) return 'AUD';
    if (tz.includes('Toronto') || tz.includes('Vancouver') || lang.endsWith('-CA')) return 'CAD';
    if (tz.includes('London') || lang.endsWith('-GB')) return 'GBP';
    if (tz.startsWith('Europe/')) return 'EUR';
    if (tz.startsWith('America/')) return 'USD';
  } catch { }
  return 'INR';
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtMoney(val, currency = 'USD', compact = false) {
  if (!Number.isFinite(val)) return '--';
  const code = CURRENCY_CONFIG[currency] ? currency : 'USD';
  const cfg = CURRENCY_CONFIG[code];
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);

  if (code === 'INR') {
    if (compact) {
      if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
      if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
      if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
    }
    return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
  }

  if (compact) {
    if (abs >= 1e9) return `${sign}${cfg.symbol}${(abs / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${sign}${cfg.symbol}${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${sign}${cfg.symbol}${(abs / 1e3).toFixed(1)}K`;
  }
  return `${sign}${cfg.symbol}${Math.round(abs).toLocaleString(cfg.locale)}`;
}

function fmtPct(val, showSign = true) {
  if (!Number.isFinite(val)) return '--';
  const sign = showSign && val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}%`;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  let line = '';
  let linesDrawn = 0;
  let curY = y;
  for (let n = 0; n < words.length; n++) {
    const testLine = line ? `${line} ${words[n]}` : words[n];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      linesDrawn++;
      if (linesDrawn >= maxLines) {
        ctx.fillText(line.slice(0, Math.max(0, line.length - 3)) + '...', x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = words[n];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

export function computeRealWealth({ amount, year, growthPct, currency, telemetry }) {
  const code = CURRENCY_CONFIG[currency] ? currency : 'INR';
  const cfg = CURRENCY_CONFIG[code];
  const wb = telemetry?.wealthBenchmarks;
  const hist = wb?.history || {};
  const cur = wb?.current || {};

  const availYears = Object.keys(hist)
    .filter(y => Number(y) >= 2000 && Number.isFinite(hist[y]?.goldUsdOz) && Number.isFinite(hist[y]?.sp500))
    .sort();
  const baseYear = hist[year] ? year : (availYears.includes('2022') ? '2022' : availYears[0] || '2022');
  const base = hist[baseYear] || {};

  const safeAmount = Math.max(code === 'JPY' ? 1000 : 100, Number(amount) || cfg.defaultAmt);
  const safeGrowth = Number.isFinite(Number(growthPct)) ? Number(growthPct) : 0;

  // User's today nominal value vs base-year nominal value
  const baseNominal = safeAmount;
  const todayNominal = baseNominal * (1 + safeGrowth / 100);

  const curUsdInr = cur.fxPerUsd?.INR || cur.usdInr || telemetry?.macro?.usdInr || FALLBACK_FX_PER_USD.INR;
  const baseUsdInr = base.fxPerUsd?.INR || base.usdInr || 75.0;

  const curLocalPerUsd = code === 'INR'
    ? curUsdInr
    : (cur.fxPerUsd?.[code] || FALLBACK_FX_PER_USD[code] || 1);
  const baseLocalPerUsd = code === 'INR'
    ? baseUsdInr
    : (base.fxPerUsd?.[code] || (code === 'AED' ? 3.6725 : curLocalPerUsd));

  const curGoldUsdOz = cur.goldUsdOz || telemetry?.macro?.gold?.price || 3800;
  const baseGoldUsdOz = base.goldUsdOz || 1800;

  const curGoldPerGram = (curGoldUsdOz / 31.1035) * curLocalPerUsd;
  const baseGoldPerGram = (baseGoldUsdOz / 31.1035) * baseLocalPerUsd;

  const goldGramsThen = baseGoldPerGram > 0 ? baseNominal / baseGoldPerGram : 0;
  const goldGramsNow = curGoldPerGram > 0 ? todayNominal / curGoldPerGram : 0;
  const goldPowerDeltaPct = goldGramsThen > 0 ? ((goldGramsNow - goldGramsThen) / goldGramsThen) * 100 : 0;

  const neededForGoldParity = goldGramsThen * curGoldPerGram;
  const shortfallOrSurplus = todayNominal - neededForGoldParity;

  // USD purchasing power check (in USD terms after FX move)
  const usdThen = baseLocalPerUsd > 0 ? (baseNominal / baseLocalPerUsd) : baseNominal;
  const usdNow = curLocalPerUsd > 0 ? (todayNominal / curLocalPerUsd) : todayNominal;
  const usdDeltaPct = usdThen > 0 ? ((usdNow - usdThen) / usdThen) * 100 : 0;

  // Convert USD-denominated assets into `code`, and INR-denominated NIFTY 50 into `code`
  const fxFactor = baseLocalPerUsd > 0 ? (curLocalPerUsd / baseLocalPerUsd) : 1;
  const inrFxFactor = baseUsdInr > 0 ? (curUsdInr / baseUsdInr) : 1;
  const yearsHeld = Math.max(1, (new Date().getFullYear()) - Number(baseYear));

  const spMult = (cur.sp500 && base.sp500) ? (cur.sp500 / base.sp500) * fxFactor : 1;
  const hasNifty = Boolean(cur.nifty50 && base.nifty50);
  const hasSensex = Boolean(cur.sensex && base.sensex);
  const indMult = hasNifty
    ? (cur.nifty50 / base.nifty50) * (fxFactor / inrFxFactor)
    : (hasSensex ? (cur.sensex / base.sensex) * (fxFactor / inrFxFactor) : null);
  const qqqMult = (cur.nasdaq && base.nasdaq) ? (cur.nasdaq / base.nasdaq) * fxFactor : 1;
  const goldMult = curGoldPerGram && baseGoldPerGram ? (curGoldPerGram / baseGoldPerGram) : 1;
  const hasBtc = Boolean(cur.btcUsd && base.btcUsd);
  const btcMult = hasBtc ? (cur.btcUsd / base.btcUsd) * fxFactor : null;
  const cashMult = Math.pow(1 + cfg.safeRate, yearsHeld);
  const userMult = 1 + safeGrowth / 100;

  const adjLabel = code === 'USD' ? '' : ` (${code} Adj.)`;
  const indBaseName = hasNifty ? 'NIFTY 50' : 'BSE SENSEX';
  const indLabel = code === 'INR' ? `${indBaseName} Index` : `${indBaseName} (${code} Adj.)`;

  const assets = [
    { id: 'user', label: `Your Trajectory (${fmtPct(safeGrowth)})`, value: baseNominal * userMult, pct: (userMult - 1) * 100, isUser: true, accent: '#3b82f6' },
    { id: 'gold', label: '24K Physical Gold', value: baseNominal * goldMult, pct: (goldMult - 1) * 100, accent: '#f59e0b' },
    indMult !== null ? { id: 'nifty', label: indLabel, value: baseNominal * indMult, pct: (indMult - 1) * 100, accent: '#2ebd85' } : null,
    { id: 'sp500', label: `S&P 500${adjLabel}`, value: baseNominal * spMult, pct: (spMult - 1) * 100, accent: '#06b6d4' },
    { id: 'nasdaq', label: `Nasdaq Composite${adjLabel}`, value: baseNominal * qqqMult, pct: (qqqMult - 1) * 100, accent: '#8b5cf6' },
    btcMult !== null ? { id: 'btc', label: `Bitcoin (BTC)${adjLabel}`, value: baseNominal * btcMult, pct: (btcMult - 1) * 100, accent: '#f97316' } : null,
    { id: 'fd', label: cfg.safeLabel, value: baseNominal * cashMult, pct: (cashMult - 1) * 100, accent: '#64748b' }
  ].filter(Boolean).sort((a, b) => b.value - a.value);

  let verdict = 'TREADING WATER';
  let verdictTone = 'neutral';
  if (goldPowerDeltaPct >= 8) {
    verdict = 'BEATING REAL INFLATION';
    verdictTone = 'positive';
  } else if (goldPowerDeltaPct <= -10) {
    verdict = 'LOSING GOLD PURCHASING POWER';
    verdictTone = 'negative';
  }

  return {
    currency: code,
    currencySymbol: cfg.symbol,
    baseYear,
    availYears,
    baseNominal,
    todayNominal,
    growthPct: safeGrowth,
    goldGramsThen,
    goldGramsNow,
    goldPowerDeltaPct,
    neededForGoldParity,
    shortfallOrSurplus,
    usdThen,
    usdNow,
    usdDeltaPct,
    curGoldPerGram,
    curUsdInr,
    curLocalPerUsd,
    baseLocalPerUsd,
    fxDeltaPct: baseLocalPerUsd > 0 ? ((curLocalPerUsd - baseLocalPerUsd) / baseLocalPerUsd) * 100 : 0,
    assets,
    verdict,
    verdictTone
  };
}

export function drawRealWealthCanvas(canvas, result, hideExactAmounts = true) {
  if (!canvas || !result) return;
  const W = 1200;
  const H = 675;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Deep obsidian editorial background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#090b10');
  bg.addColorStop(0.55, '#0f1420');
  bg.addColorStop(1, '#111827');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle amber top accent bar
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, W, 6);

  // Header brand + badge
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 30px Georgia, serif';
  ctx.fillText('TRINITY9', 56, 62);

  ctx.fillStyle = '#f59e0b';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText('REAL WEALTH & PURCHASING POWER CHECK', 228, 60);

  // Right status pill
  const pillColor = result.verdictTone === 'positive' ? '#2ebd85' : (result.verdictTone === 'negative' ? '#f6465d' : '#d97706');
  roundRect(ctx, W - 365, 34, 310, 36, 18);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = pillColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = pillColor;
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(result.verdict, W - 210, 57);
  ctx.textAlign = 'left';

  // Left hero stat block
  const baseAmtTxt = hideExactAmounts ? `Baseline (${result.baseYear})` : `${fmtMoney(result.baseNominal, result.currency, true)} (${result.baseYear})`;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 16px Inter, sans-serif';
  ctx.fillText(`Since ${result.baseYear}  •  ${result.currency}  •  Nominal: ${fmtPct(result.growthPct)}  •  ${baseAmtTxt}`, 56, 114);

  // Gold Power Headline
  const deltaSigned = fmtPct(result.goldPowerDeltaPct);
  ctx.fillStyle = result.goldPowerDeltaPct >= 0 ? '#2ebd85' : '#f6465d';
  ctx.font = '800 56px Inter, sans-serif';
  ctx.fillText(`${deltaSigned} vs Gold`, 56, 182);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 18px Inter, sans-serif';
  const gramsDesc = hideExactAmounts
    ? `Same nominal income/capital holds ${result.goldPowerDeltaPct >= 0 ? 'more' : 'less'} 24K Gold weight than ${result.baseYear}.`
    : `Buys ${result.goldGramsNow.toFixed(1)}g of Gold today vs ${result.goldGramsThen.toFixed(1)}g in ${result.baseYear}.`;
  ctx.fillText(gramsDesc, 56, 218);

  // Three symmetrical summary pills across the full width
  const drawStatPill = (x, y, w, h, label, value, toneColor = '#f8fafc') => {
    roundRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillText(label, x + 20, y + 28);
    ctx.fillStyle = toneColor;
    ctx.font = '800 22px Inter, sans-serif';
    ctx.fillText(value, x + 20, y + 66);
  };

  const reqGrowth = ((result.neededForGoldParity / result.baseNominal) - 1) * 100;
  drawStatPill(
    56, 246, 350, 92,
    'GOLD PARITY BREAK-EVEN',
    hideExactAmounts ? `Needs ${fmtPct(reqGrowth)} growth` : fmtMoney(result.neededForGoldParity, result.currency, true)
  );

  const fxDisplayRate = result.curLocalPerUsd >= 50 ? result.curLocalPerUsd.toFixed(1) : result.curLocalPerUsd.toFixed(2);
  drawStatPill(
    424, 246, 360, 92,
    result.currency === 'USD' ? 'LIVE 24K GOLD RATE' : `USD POWER (1 USD = ${fxDisplayRate} ${result.currency})`,
    result.currency === 'USD' ? `$${Math.round(result.curGoldPerGram)}/g Spot` : `${fmtPct(result.usdDeltaPct)} vs USD`,
    result.currency !== 'USD' && result.usdDeltaPct < 0 ? '#f87171' : '#f8fafc'
  );

  drawStatPill(
    802, 246, 342, 92,
    `24K GOLD IN ${result.currency}`,
    `${fmtMoney(result.curGoldPerGram, result.currency)}/g`,
    '#fbbf24'
  );

  // Benchmark bars panel
  roundRect(ctx, 56, 362, W - 112, 248, 14);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillText(`IF INVESTED IN ${result.baseYear} → LIVE VALUE TODAY (${result.currency})`, 80, 392);

  const topAssets = result.assets.slice(0, 5);
  const maxPct = Math.max(25, ...topAssets.map(a => Math.abs(a.pct)));
  let rowY = 428;
  for (const asset of topAssets) {
    ctx.fillStyle = asset.isUser ? '#93c5fd' : '#e2e8f0';
    ctx.font = `${asset.isUser ? '700' : '600'} 15px Inter, sans-serif`;
    ctx.fillText(asset.label, 80, rowY);

    const barX = 400;
    const barMaxW = hideExactAmounts ? 600 : 470;
    const barW = Math.max(12, Math.min(barMaxW, (Math.max(0, asset.pct) / maxPct) * barMaxW));
    roundRect(ctx, barX, rowY - 13, barMaxW, 16, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();

    roundRect(ctx, barX, rowY - 13, barW, 16, 8);
    ctx.fillStyle = asset.accent;
    ctx.fill();

    ctx.textAlign = 'right';
    ctx.fillStyle = asset.pct >= 0 ? '#f8fafc' : '#f87171';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    const rightTxt = hideExactAmounts
      ? fmtPct(asset.pct)
      : `${fmtMoney(asset.value, result.currency, true)} (${fmtPct(asset.pct)})`;
    ctx.fillText(rightTxt, W - 80, rowY);
    ctx.textAlign = 'left';

    rowY += 38;
  }

  // Footer watermark
  ctx.fillStyle = '#64748b';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText(`trinity9.online/wealth.html  •  Live Benchmark Feeds (${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })})`, 56, H - 24);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f59e0b';
  ctx.fillText('Not financial advice · Built on Live Market Telemetry', W - 56, H - 24);
  ctx.textAlign = 'left';
}

export function drawMorningCardCanvas(canvas, telemetry, format = 'square', currency = 'INR') {
  if (!canvas || !telemetry) return;
  const isWide = format === 'wide';
  const W = isWide ? 1200 : 1080;
  const H = isWide ? 675 : 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Deep terminal obsidian gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#09090b');
  bg.addColorStop(0.5, '#0f1014');
  bg.addColorStop(1, '#14151a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Top editorial crimson hairline
  ctx.fillStyle = '#c8102e';
  ctx.fillRect(0, 0, W, 6);

  const dateLabel = telemetry.updatedAt
    ? new Date(telemetry.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : 'LIVE EDITION';

  // Masthead
  ctx.fillStyle = '#f4f4f5';
  ctx.font = '900 34px Georgia, serif';
  ctx.fillText('TRINITY9', 54, 66);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText('MORNING MARKET PULSE', 240, 62);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText(dateLabel, W - 54, 62);
  ctx.textAlign = 'left';

  const bySym = new Map((telemetry.worldIndices || []).map(i => [i.symbol, i]));
  const sp = bySym.get('^GSPC');
  const nifty = bySym.get('^NSEI');
  const sensex = bySym.get('^BSESN');
  const gold = telemetry.macro?.gold;
  const oil = telemetry.macro?.oil;
  const usdInr = telemetry.wealthBenchmarks?.current?.fxPerUsd?.INR || telemetry.macro?.usdInr;
  const fxRate = telemetry.wealthBenchmarks?.current?.fxPerUsd?.[currency];
  const btcPrice = telemetry.wealthBenchmarks?.current?.btcUsd || telemetry._meta?.btcPrice;
  const btcChg = telemetry.wealthBenchmarks?.current?.btcChgPct ?? telemetry._meta?.btcChgPct ?? telemetry.cryptoGlobal?.marketCapChange24h;

  const fxTile = (() => {
    if (currency === 'USD') {
      return {
        label: 'DXY / USD-INR',
        val: telemetry.macro?.dxy ? `${telemetry.macro.dxy.price}` : '--',
        chg: usdInr ? `INR ₹${Number(usdInr).toFixed(2)}/$` : 'US Dollar Index',
        pos: telemetry.macro?.dxy?.positive ?? true
      };
    }
    if (currency === 'EUR' && fxRate) {
      return { label: 'EUR / USD', val: `$${(1 / fxRate).toFixed(4)}`, chg: `€1 = $${(1 / fxRate).toFixed(3)} · DXY ${telemetry.macro?.dxy?.price || '--'}`, pos: true };
    }
    if (currency === 'GBP' && fxRate) {
      return { label: 'GBP / USD', val: `$${(1 / fxRate).toFixed(4)}`, chg: `£1 = $${(1 / fxRate).toFixed(3)} · DXY ${telemetry.macro?.dxy?.price || '--'}`, pos: true };
    }
    if (currency === 'AUD' && fxRate) {
      return { label: 'AUD / USD', val: `$${(1 / fxRate).toFixed(4)}`, chg: `A$1 = $${(1 / fxRate).toFixed(3)}`, pos: true };
    }
    const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR;
    const spot = fxRate || usdInr;
    const fmtSpot = spot
      ? (currency === 'JPY' || currency === 'INR' ? `${cfg.symbol}${Number(spot).toFixed(2)}` : `${cfg.symbol}${Number(spot).toFixed(3)}`)
      : '--';
    return {
      label: `USD / ${cfg.code}`,
      val: fmtSpot,
      chg: telemetry.macro?.dxy ? `DXY ${telemetry.macro.dxy.price}` : 'FX Spot',
      pos: true
    };
  })();

  const tiles = [
    { label: 'NIFTY 50 / SENSEX', val: nifty?.priceFormatted || '--', chg: `${nifty?.changeFormatted || '--'}${sensex?.priceFormatted ? ` · SENSEX ${sensex.priceFormatted}` : ''}`, pos: nifty?.positive ?? true },
    { label: 'S&P 500', val: sp?.priceFormatted || '--', chg: sp?.changeFormatted || '--', pos: sp?.positive ?? true },
    { label: 'GOLD (USD/OZ)', val: gold?.price ? `$${Number(gold.price).toLocaleString('en-US', { maximumFractionDigits: 1 })}` : '--', chg: gold ? fmtPct(gold.chgPct) : '--', pos: gold?.positive ?? true },
    { label: 'BRENT / WTI OIL', val: oil?.price ? `$${Number(oil.price).toFixed(2)}` : '--', chg: oil ? fmtPct(oil.chgPct) : '--', pos: oil?.positive ?? true },
    fxTile,
    { label: 'BITCOIN (BTC)', val: btcPrice ? `$${Math.round(btcPrice).toLocaleString('en-US')}` : '--', chg: Number.isFinite(btcChg) ? fmtPct(btcChg) : '--', pos: (btcChg || 0) >= 0 }
  ];

  // 6 Market Tiles Grid
  const cols = isWide ? 3 : 2;
  const gap = 18;
  const startX = 54;
  const startY = 104;
  const cardW = (W - 108 - gap * (cols - 1)) / cols;
  const cardH = isWide ? 114 : 150;

  tiles.forEach((t, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = startX + col * (cardW + gap);
    const y = startY + row * (cardH + gap);

    roundRect(ctx, x, y, cardW, cardH, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(t.label, x + 22, y + 34);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 ${isWide ? 28 : 34}px Inter, sans-serif`;
    ctx.fillText(t.val, x + 22, y + (isWide ? 74 : 88));

    ctx.fillStyle = t.pos ? '#2ebd85' : '#f6465d';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(t.chg, x + 22, y + (isWide ? 100 : 124));
  });

  const afterGridY = startY + Math.ceil(tiles.length / cols) * (cardH + gap) + 12;

  // Sentiment & Flow Banner
  const stockFg = telemetry.stockFearGreed;
  const cryptoFg = telemetry.cryptoFearGreed;
  const nse = telemetry.nseFlows;

  if (isWide) {
    // Wide layout: Left = Mood & NSE, Right = Capital Rotation Narrative
    roundRect(ctx, 54, afterGridY, 470, 232, 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    ctx.fillStyle = '#e4e4e7';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('MARKET MOOD & INDIA FLOWS', 76, afterGridY + 34);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 18px Inter, sans-serif';
    ctx.fillText(`Stocks Mood: ${stockFg ? `${stockFg.score}/100 (${stockFg.rating})` : '--'}`, 76, afterGridY + 76);
    ctx.fillText(`Crypto Mood: ${cryptoFg ? `${cryptoFg.score}/100 (${cryptoFg.rating})` : '--'}`, 76, afterGridY + 114);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 15px Inter, sans-serif';
    ctx.fillText(nse ? `Dalal St (${nse.asOfDate}): DII ${nse.diiNetFormatted}` : 'Global Liquidity Watch', 76, afterGridY + 158);
    if (nse) {
      ctx.fillText(`Foreign FII: ${nse.fiiNetFormatted}`, 76, afterGridY + 186);
    }

    roundRect(ctx, 544, afterGridY, W - 598, 232, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('WHERE MONEY FLOWED TODAY', 568, afterGridY + 34);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 18px Inter, sans-serif';
    wrapText(ctx, telemetry.flowNarrative || 'Global markets are digesting macro rate expectations and cross-asset flows.', 568, afterGridY + 74, W - 646, 29, 5);
  } else {
    // Portrait 1080x1350 layout: Fear/Greed duo + Money Flows ranking + Narrative
    const moodW = (W - 108 - 18) / 2;
    roundRect(ctx, 54, afterGridY, moodW, 138, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('STOCKS FEAR & GREED', 78, afterGridY + 36);
    ctx.fillStyle = (stockFg?.score || 50) <= 45 ? '#f6465d' : '#2ebd85';
    ctx.font = '800 38px Inter, sans-serif';
    ctx.fillText(`${stockFg?.score ?? '--'} / 100`, 78, afterGridY + 86);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 16px Inter, sans-serif';
    ctx.fillText(stockFg?.rating || 'Neutral', 78, afterGridY + 116);

    roundRect(ctx, 54 + moodW + 18, afterGridY, moodW, 138, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('CRYPTO FEAR & GREED', 78 + moodW + 18, afterGridY + 36);
    ctx.fillStyle = (cryptoFg?.score || 50) <= 45 ? '#f6465d' : '#2ebd85';
    ctx.font = '800 38px Inter, sans-serif';
    ctx.fillText(`${cryptoFg?.score ?? '--'} / 100`, 78 + moodW + 18, afterGridY + 86);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 16px Inter, sans-serif';
    ctx.fillText(cryptoFg?.rating || 'Neutral', 78 + moodW + 18, afterGridY + 116);

    // Where Money Flowed block
    const flowY = afterGridY + 160;
    roundRect(ctx, 54, flowY, W - 108, 290, 14);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText('CAPITAL ROTATION SCOREBOARD (24H)', 80, flowY + 38);

    const flows = (telemetry.moneyFlows || []).slice(0, 5);
    let fy = flowY + 82;
    for (const f of flows) {
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 19px Inter, sans-serif';
      ctx.fillText(`${f.bucket}`, 80, fy);

      ctx.textAlign = 'right';
      ctx.fillStyle = f.positive ? '#2ebd85' : '#f6465d';
      ctx.font = '700 19px "JetBrains Mono", monospace';
      ctx.fillText(`${f.changeFormatted}  (${f.direction})`, W - 80, fy);
      ctx.textAlign = 'left';
      fy += 44;
    }

    // Bottom takeaway box
    const takeY = flowY + 312;
    roundRect(ctx, 54, takeY, W - 108, 175, 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    ctx.fillStyle = '#e4e4e7';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText("TODAY'S TAKEAWAY", 80, takeY + 34);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 20px Inter, sans-serif';
    wrapText(ctx, telemetry.flowNarrative || 'Markets are rebalancing across equities, gold, and digital assets.', 80, takeY + 72, W - 160, 32, 3);
  }

  // Footer
  ctx.fillStyle = '#71717a';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('trinity9.online/wealth.html  •  24/7 Live Global Markets & Real Wealth Check', 54, H - 28);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#d4d4d8';
  ctx.fillText('FREE TO SHARE · @trinity9news', W - 54, H - 28);
  ctx.textAlign = 'left';
}

export function renderWealthAndMorningView(container, telemetry, { showToast }) {
  if (!container) return;

  const initCurrency = detectDefaultCurrency();
  const initCfg = CURRENCY_CONFIG[initCurrency] || CURRENCY_CONFIG.INR;
  const initPreset = initCfg.presets[1] || initCfg.presets[0];

  let state = {
    currency: initCurrency,
    amount: initPreset.amount,
    year: initPreset.year || '2022',
    growthPct: initPreset.growth,
    hideExactAmounts: true,
    cardFormat: 'square'
  };

  const rawHist = telemetry?.wealthBenchmarks?.history || { '2000': 1, '2005': 1, '2010': 1, '2015': 1, '2020': 1, '2022': 1, '2025': 1 };
  const availYears = Object.keys(rawHist)
    .filter(y => Number(y) >= 2000 && (rawHist[y] === 1 || (Number.isFinite(rawHist[y]?.goldUsdOz) && Number.isFinite(rawHist[y]?.sp500))))
    .sort();
  if (availYears.length && !availYears.includes(state.year)) {
    state.year = availYears.includes('2022') ? '2022' : availYears[Math.min(2, availYears.length - 1)];
  }

  container.innerHTML = `
    <div class="wealth-pulse-shell">
      <div class="section-head" style="margin-bottom:1.5rem;">
        <div>
          <div class="wealth-kicker">TRINITY9 GLOBAL TOOLS &bull; 9 CURRENCIES &bull; 24/7 LIVE FEED</div>
          <h1 class="section-title" style="margin-top:0.25rem;">Real Wealth Check &amp; Morning Market Card</h1>
          <p class="section-subtitle">Measure your salary, raise, or savings against 24K Gold, USD &amp; Global Equities in 9 currencies — and export a privacy-safe PNG card.</p>
        </div>
        <div class="wealth-head-actions">
          <a href="#/data" class="btn-scrape-now">World Money Flow &rarr;</a>
          <a href="#/" class="btn-scrape-now">&larr; Cover</a>
        </div>
      </div>

      <div class="wealth-two-col">
        <!-- LEFT TOOL: REAL WEALTH CHECK -->
        <section class="wealth-panel" aria-label="Real Wealth Purchasing Power Check">
          <div class="wealth-panel-header">
            <div>
              <h2 class="wealth-panel-title">1. Real Wealth Check</h2>
              <p class="wealth-panel-sub">Did your raise or portfolio beat Gold, USD &amp; Equities since <span id="wealthSubYear">${esc(state.year)}</span>?</p>
            </div>
            <div class="wealth-fx-badge" id="wealthFxPill">Live FX</div>
          </div>

          <div class="wealth-curr-bar" role="group" aria-label="Select Currency">
            ${CURRENCY_CODES.map(code => {
    const cfg = CURRENCY_CONFIG[code];
    return `<button type="button" class="wealth-curr-btn ${code === state.currency ? 'active' : ''}" data-curr="${code}" title="${esc(cfg.name)}">${esc(cfg.btnLabel)}</button>`;
  }).join('')}
          </div>

          <div class="wealth-presets-row" id="wealthPresetsRow"></div>

          <div class="wealth-inputs-grid">
            <label class="wealth-field">
              <span>Baseline Amount (<span id="wealthCurrLabel">${esc(initCfg.symbol.trim())}</span>)</span>
              <input type="number" id="wealthAmountInput" min="${state.currency === 'JPY' ? 1000 : 100}" step="${initCfg.step}" value="${state.amount}">
            </label>
            <div class="wealth-field wealth-year-field">
              <span>Compare Since Year</span>
              <button type="button" class="wealth-year-trigger" id="wealthYearBtn" aria-haspopup="dialog" aria-expanded="false">
                <span id="wealthYearBtnText">Jan ${esc(state.year)}</span>
                <span class="wealth-year-caret" aria-hidden="true">&#9662;</span>
              </button>
              <div class="wealth-year-backdrop" id="wealthYearBackdrop" hidden></div>
              <div class="wealth-year-popover" id="wealthYearPopover" role="dialog" aria-label="Select Starting Year" hidden>
                <div class="wealth-year-pop-head">
                  <span>SELECT START YEAR (JAN)</span>
                  <button type="button" class="wealth-year-close" id="wealthYearClose" aria-label="Close year picker">&times;</button>
                </div>
                <div class="wealth-year-grid" id="wealthYearGrid">
                  ${availYears.map(y => `<button type="button" class="wealth-year-opt ${y === state.year ? 'active' : ''}" data-year="${esc(y)}">${esc(y)}</button>`).join('')}
                </div>
              </div>
            </div>
            <label class="wealth-field wealth-field-wide">
              <span>Your Income / Portfolio Growth Since <strong id="wealthSinceYrLabel">${esc(state.year)}</strong>: <strong id="wealthGrowthVal">${fmtPct(state.growthPct)}</strong></span>
              <input type="range" id="wealthGrowthRange" min="-50" max="300" step="1" value="${state.growthPct}">
            </label>
          </div>

          <div id="wealthResultsArea"></div>

          <div class="wealth-share-box">
            <div class="wealth-share-head">
              <label class="wealth-privacy-toggle">
                <input type="checkbox" id="wealthPrivacyToggle" checked>
                <span id="wealthPrivacyText"><svg class="ui-svg-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Hide exact ${esc(initCfg.symbol.trim())} amount on Share Card (Show % &amp; Gold ratio only)</span>
              </label>
            </div>
            <canvas id="wealthShareCanvas" class="wealth-canvas-preview"></canvas>
            <div class="wealth-btn-row">
              <button type="button" class="wealth-btn wealth-btn-primary" id="downloadWealthPngBtn">Download Share Card (PNG)</button>
              <button type="button" class="wealth-btn" id="shareWealthWhatsAppBtn">WhatsApp</button>
              <button type="button" class="wealth-btn" id="shareWealthXBtn">Post on X</button>
              <button type="button" class="wealth-btn" id="copyWealthTextBtn">Copy Summary</button>
            </div>
          </div>
        </section>

        <!-- RIGHT TOOL: 1-TAP MORNING MARKET STATUS CARD -->
        <section class="wealth-panel" aria-label="Morning Market Status Card">
          <div class="wealth-panel-header">
            <div>
              <h2 class="wealth-panel-title">2. Morning Market Card</h2>
              <p class="wealth-panel-sub">Auto-generated from live NIFTY, S&amp;P 500, Gold, Oil, FX &amp; Bitcoin.</p>
            </div>
            <div class="wealth-currency-switch" role="group" aria-label="Card Shape">
              <button type="button" class="wealth-shape-btn active" data-shape="square">Story / WhatsApp</button>
              <button type="button" class="wealth-shape-btn" data-shape="wide">Wide (X / LinkedIn)</button>
            </div>
          </div>

          <div class="wealth-canvas-wrap">
            <canvas id="morningCardCanvas" class="wealth-canvas-preview"></canvas>
          </div>

          <div class="wealth-btn-row" style="margin-top:0.9rem;">
            <button type="button" class="wealth-btn wealth-btn-emerald" id="downloadMorningPngBtn">Download Morning Card (PNG)</button>
            <button type="button" class="wealth-btn" id="shareMorningWhatsAppBtn">WhatsApp</button>
            <button type="button" class="wealth-btn" id="shareMorningXBtn">Post on X</button>
            <button type="button" class="wealth-btn" id="copyMorningTextBtn">Copy Brief</button>
          </div>

          <div class="wealth-morning-meta">
            <span>Last live sync: <strong>${esc(telemetry?.updatedAt ? new Date(telemetry.updatedAt).toLocaleString() : 'Live')}</strong></span>
            <span>Zero backend image lag &bull; Rendered 100% client-side</span>
          </div>
        </section>
      </div>

      ${renderWealthBooksShelf()}
    </div>
  `;

  const presetsEl = container.querySelector('#wealthPresetsRow');
  const amountInput = container.querySelector('#wealthAmountInput');
  const yearField = container.querySelector('.wealth-year-field');
  const yearBtn = container.querySelector('#wealthYearBtn');
  const yearBtnText = container.querySelector('#wealthYearBtnText');
  const yearBackdrop = container.querySelector('#wealthYearBackdrop');
  const yearPopover = container.querySelector('#wealthYearPopover');
  const yearCloseBtn = container.querySelector('#wealthYearClose');
  const yearGrid = container.querySelector('#wealthYearGrid');
  const growthRange = container.querySelector('#wealthGrowthRange');
  const growthVal = container.querySelector('#wealthGrowthVal');
  const sinceYrLabel = container.querySelector('#wealthSinceYrLabel');
  const subYearLabel = container.querySelector('#wealthSubYear');
  const currLabel = container.querySelector('#wealthCurrLabel');
  const fxPillEl = container.querySelector('#wealthFxPill');
  const privacyTextEl = container.querySelector('#wealthPrivacyText');
  const resultsArea = container.querySelector('#wealthResultsArea');
  const privacyToggle = container.querySelector('#wealthPrivacyToggle');
  const wealthCanvas = container.querySelector('#wealthShareCanvas');
  const morningCanvas = container.querySelector('#morningCardCanvas');

  let latestResult = null;

  function renderPresets() {
    const cfg = CURRENCY_CONFIG[state.currency] || CURRENCY_CONFIG.INR;
    presetsEl.innerHTML = cfg.presets.map((p, idx) =>
      `<button type="button" class="wealth-preset-chip ${Number(state.amount) === p.amount ? 'active' : ''}" data-idx="${idx}">${esc(p.label)}</button>`
    ).join('');
    presetsEl.querySelectorAll('.wealth-preset-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = cfg.presets[Number(btn.dataset.idx)];
        if (!p) return;
        state.amount = p.amount;
        state.growthPct = p.growth;
        if (availYears.includes(p.year)) state.year = p.year;
        amountInput.value = state.amount;
        growthRange.value = state.growthPct;
        syncYearUi(state.year);
        renderPresets();
        updateWealthView();
      });
    });
  }

  function syncYearUi(yr) {
    if (yearBtnText) yearBtnText.textContent = `Jan ${yr}`;
    if (yearGrid) {
      yearGrid.querySelectorAll('.wealth-year-opt').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.year === yr);
      });
    }
  }

  function setYearPopoverOpen(open) {
    if (!yearPopover || !yearBtn) return;
    yearPopover.hidden = !open;
    if (yearBackdrop) yearBackdrop.hidden = !open;
    yearBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    yearBtn.classList.toggle('open', open);
  }

  function syncSliderBounds() {
    const yrNum = Number(state.year) || 2022;
    const maxPct = yrNum <= 2008 ? 2000 : (yrNum <= 2016 ? 800 : 300);
    growthRange.max = String(maxPct);
    if (state.growthPct > maxPct) {
      state.growthPct = maxPct;
      growthRange.value = String(maxPct);
    }
  }

  function updateWealthView() {
    syncSliderBounds();
    const cfg = CURRENCY_CONFIG[state.currency] || CURRENCY_CONFIG.INR;
    growthVal.textContent = fmtPct(state.growthPct);
    sinceYrLabel.textContent = state.year;
    if (subYearLabel) subYearLabel.textContent = state.year;
    currLabel.textContent = cfg.symbol.trim();
    if (privacyTextEl) {
      privacyTextEl.innerHTML = `<svg class="ui-svg-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Hide exact ${cfg.symbol.trim()} amount on Share Card (Show % &amp; Gold ratio only)`;
    }

    latestResult = computeRealWealth({
      amount: state.amount,
      year: state.year,
      growthPct: state.growthPct,
      currency: state.currency,
      telemetry
    });

    if (fxPillEl) {
      if (state.currency === 'USD') {
        fxPillEl.textContent = `Gold $${Math.round(latestResult.curGoldPerGram)}/g`;
      } else {
        const dec = latestResult.curLocalPerUsd >= 50 ? 2 : 3;
        fxPillEl.textContent = `1 USD = ${latestResult.curLocalPerUsd.toFixed(dec)} ${state.currency}`;
      }
    }

    const maxBarPct = Math.max(25, ...latestResult.assets.map(a => Math.abs(a.pct)));
    const verdictCls = latestResult.verdictTone === 'positive' ? 'is-pos' : (latestResult.verdictTone === 'negative' ? 'is-neg' : 'is-warn');
    const fxSpotStr = latestResult.curLocalPerUsd >= 50 ? latestResult.curLocalPerUsd.toFixed(2) : latestResult.curLocalPerUsd.toFixed(3);

    resultsArea.innerHTML = `
      <div class="wealth-verdict-banner ${verdictCls}">
        <span class="wealth-verdict-pill">${esc(latestResult.verdict)}</span>
        <span class="wealth-verdict-copy">
          ${fmtMoney(latestResult.baseNominal, state.currency, true)} (${esc(latestResult.baseYear)}) &rarr; ${fmtMoney(latestResult.todayNominal, state.currency, true)} today (${fmtPct(latestResult.growthPct)} nominal)
        </span>
      </div>

      <div class="wealth-metrics-grid">
        <div class="wealth-metric-card">
          <div class="wealth-metric-label">REAL GOLD PURCHASING POWER</div>
          <div class="wealth-metric-val ${latestResult.goldPowerDeltaPct >= 0 ? 'pos' : 'neg'}">${fmtPct(latestResult.goldPowerDeltaPct)}</div>
          <div class="wealth-metric-sub">Buys <strong>${latestResult.goldGramsNow.toFixed(1)}g</strong> of 24K Gold today vs <strong>${latestResult.goldGramsThen.toFixed(1)}g</strong> in ${esc(latestResult.baseYear)}</div>
        </div>
        <div class="wealth-metric-card">
          <div class="wealth-metric-label">GOLD EQUIVALENT NEEDED TODAY</div>
          <div class="wealth-metric-val">${fmtMoney(latestResult.neededForGoldParity, state.currency, true)}</div>
          <div class="wealth-metric-sub">${latestResult.shortfallOrSurplus >= 0
        ? `Ahead by <strong>${fmtMoney(latestResult.shortfallOrSurplus, state.currency, true)}</strong>`
        : `Short by <strong>${fmtMoney(Math.abs(latestResult.shortfallOrSurplus), state.currency, true)}</strong> vs ${esc(latestResult.baseYear)} parity`}</div>
        </div>
        <div class="wealth-metric-card">
          <div class="wealth-metric-label">${state.currency === 'USD' ? 'LIVE 24K GOLD BENCHMARK' : 'USD PURCHASING POWER'}</div>
          <div class="wealth-metric-val ${state.currency !== 'USD' && latestResult.usdDeltaPct < 0 ? 'neg' : 'pos'}">
            ${state.currency === 'USD' ? `$${Math.round(latestResult.curGoldPerGram)}/g` : fmtPct(latestResult.usdDeltaPct)}
          </div>
          <div class="wealth-metric-sub">
            ${state.currency === 'USD'
        ? `24K spot gold per gram (${fmtMoney(latestResult.curGoldPerGram * 31.1035, 'USD')}/oz)`
        : `${fmtMoney(latestResult.usdNow, 'USD', true)} today vs ${fmtMoney(latestResult.usdThen, 'USD', true)} in ${esc(latestResult.baseYear)} (1$ = ${fxSpotStr} ${state.currency})`}
          </div>
        </div>
      </div>

      <div class="wealth-bars-card">
        <div class="wealth-bars-title">If ${fmtMoney(latestResult.baseNominal, state.currency, true)} Was Invested in Jan ${esc(latestResult.baseYear)} (${state.currency}):</div>
        <div class="wealth-bars-list">
          ${latestResult.assets.map(a => {
          const width = Math.max(4, Math.min(100, (Math.max(0, a.pct) / maxBarPct) * 100));
          return `
              <div class="wealth-bar-row ${a.isUser ? 'is-user' : ''}">
                <div class="wealth-bar-head">
                  <span>${esc(a.label)}</span>
                  <span class="wealth-bar-nums">${fmtMoney(a.value, state.currency, true)} <em>(${fmtPct(a.pct)})</em></span>
                </div>
                <div class="wealth-bar-track">
                  <div class="wealth-bar-fill" style="width:${width.toFixed(1)}%;background:${a.accent};"></div>
                </div>
              </div>
            `;
        }).join('')}
        </div>
      </div>
    `;

    drawRealWealthCanvas(wealthCanvas, latestResult, state.hideExactAmounts);
  }

  function updateMorningCard() {
    drawMorningCardCanvas(morningCanvas, telemetry, state.cardFormat, state.currency);
  }

  function buildWealthShareText() {
    if (!latestResult) return '';
    const line1 = `My TRINITY9 Real Wealth Check (${latestResult.currency} · since ${latestResult.baseYear}):`;
    const line2 = `• Nominal growth: ${fmtPct(latestResult.growthPct)}`;
    const line3 = `• Purchasing power vs 24K Gold: ${fmtPct(latestResult.goldPowerDeltaPct)}`;
    const topAsset = latestResult.assets.find(a => !a.isUser);
    const line4 = topAsset ? `• Best asset since ${latestResult.baseYear}: ${topAsset.label} (${fmtPct(topAsset.pct)})` : '';
    return `${line1}\n${line2}\n${line3}\n${line4}\n\nCheck yours free: https://www.trinity9.online/wealth.html`;
  }

  function buildMorningShareText() {
    const bySym = new Map((telemetry?.worldIndices || []).map(i => [i.symbol, i]));
    const nifty = bySym.get('^NSEI');
    const sensex = bySym.get('^BSESN');
    const sp = bySym.get('^GSPC');
    const gold = telemetry?.macro?.gold;
    const oil = telemetry?.macro?.oil;
    const usdInr = telemetry?.macro?.usdInr;
    const lines = [
      `TRINITY9 Morning Market Pulse:`,
      sensex ? `• BSE SENSEX: ${sensex.priceFormatted} (${sensex.changeFormatted})` : null,
      nifty ? `• NIFTY 50: ${nifty.priceFormatted} (${nifty.changeFormatted})` : null,
      sp ? `• S&P 500: ${sp.priceFormatted} (${sp.changeFormatted})` : null,
      gold ? `• Gold: $${gold.price} (${fmtPct(gold.chgPct)})` : null,
      oil ? `• Oil: $${oil.price} (${fmtPct(oil.chgPct)})` : null,
      usdInr ? `• USD/INR: ₹${usdInr}` : null,
      telemetry?.stockFearGreed ? `• Fear & Greed: Stocks ${telemetry.stockFearGreed.score}/100 | Crypto ${telemetry.cryptoFearGreed?.score ?? '--'}/100` : null,
      `\nLive tracker: https://www.trinity9.online/wealth.html`
    ].filter(Boolean);
    return lines.join('\n');
  }

  function downloadCanvas(canvasEl, filename) {
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvasEl.toDataURL('image/png');
    link.click();
    showToast?.(`Downloaded ${filename}`);
  }

  // Event bindings
  container.querySelectorAll('.wealth-curr-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextCode = btn.dataset.curr;
      if (!CURRENCY_CONFIG[nextCode]) return;
      container.querySelectorAll('.wealth-curr-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.currency = nextCode;
      try { localStorage.setItem('trinity_wealth_currency', nextCode); } catch { }
      const cfg = CURRENCY_CONFIG[nextCode];
      const defPreset = cfg.presets[1] || cfg.presets[0];
      state.amount = defPreset.amount;
      state.growthPct = defPreset.growth;
      if (availYears.includes(defPreset.year)) state.year = defPreset.year;
      amountInput.min = nextCode === 'JPY' ? 1000 : 100;
      amountInput.step = cfg.step;
      amountInput.value = state.amount;
      growthRange.value = state.growthPct;
      syncYearUi(state.year);
      renderPresets();
      updateWealthView();
      updateMorningCard();
    });
  });

  container.querySelectorAll('.wealth-shape-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('.wealth-shape-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.cardFormat = btn.dataset.shape === 'wide' ? 'wide' : 'square';
      updateMorningCard();
    });
  });

  amountInput.addEventListener('input', () => {
    state.amount = Math.max(100, Number(amountInput.value) || 0);
    updateWealthView();
  });

  yearBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    setYearPopoverOpen(yearPopover.hidden);
  });

  yearCloseBtn?.addEventListener('click', () => setYearPopoverOpen(false));
  yearBackdrop?.addEventListener('click', () => setYearPopoverOpen(false));

  yearGrid?.addEventListener('click', (e) => {
    const opt = e.target.closest('.wealth-year-opt');
    if (!opt || !opt.dataset.year) return;
    state.year = opt.dataset.year;
    syncYearUi(state.year);
    setYearPopoverOpen(false);
    updateWealthView();
  });

  const handleOutsideYearClick = (e) => {
    if (!container.isConnected) {
      document.removeEventListener('click', handleOutsideYearClick);
      document.removeEventListener('keydown', handleYearEsc);
      return;
    }
    if (yearPopover && !yearPopover.hidden && yearField && !yearField.contains(e.target)) {
      setYearPopoverOpen(false);
    }
  };
  const handleYearEsc = (e) => {
    if (!container.isConnected) return;
    if (e.key === 'Escape' && yearPopover && !yearPopover.hidden) {
      setYearPopoverOpen(false);
      yearBtn?.focus();
    }
  };
  document.addEventListener('click', handleOutsideYearClick);
  document.addEventListener('keydown', handleYearEsc);

  growthRange.addEventListener('input', () => {
    state.growthPct = Number(growthRange.value) || 0;
    updateWealthView();
  });

  privacyToggle.addEventListener('change', () => {
    state.hideExactAmounts = privacyToggle.checked;
    drawRealWealthCanvas(wealthCanvas, latestResult, state.hideExactAmounts);
  });

  container.querySelector('#downloadWealthPngBtn').addEventListener('click', () => {
    downloadCanvas(wealthCanvas, `trinity9-real-wealth-${state.currency.toLowerCase()}-${state.year}.png`);
  });

  container.querySelector('#downloadMorningPngBtn').addEventListener('click', () => {
    downloadCanvas(morningCanvas, `trinity9-morning-pulse-${new Date().toISOString().slice(0, 10)}.png`);
  });

  container.querySelector('#shareWealthWhatsAppBtn').addEventListener('click', () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(buildWealthShareText())}`, '_blank', 'noopener');
  });
  container.querySelector('#shareWealthXBtn').addEventListener('click', () => {
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(buildWealthShareText())}`, '_blank', 'noopener');
  });
  container.querySelector('#copyWealthTextBtn').addEventListener('click', async () => {
    await navigator.clipboard?.writeText(buildWealthShareText()).catch(() => { });
    showToast?.('Copied Real Wealth summary!');
  });

  container.querySelector('#shareMorningWhatsAppBtn').addEventListener('click', () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(buildMorningShareText())}`, '_blank', 'noopener');
  });
  container.querySelector('#shareMorningXBtn').addEventListener('click', () => {
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(buildMorningShareText())}`, '_blank', 'noopener');
  });
  container.querySelector('#copyMorningTextBtn').addEventListener('click', async () => {
    await navigator.clipboard?.writeText(buildMorningShareText()).catch(() => { });
    showToast?.('Copied Morning Market Brief!');
  });

  renderPresets();
  updateWealthView();
  updateMorningCard();
}
