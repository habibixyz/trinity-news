/**
 * TRINITY9 — Real Wealth Check + Morning Market Status Card
 *
 * Interactive client-side purchasing power calculator (priced in Gold, USD,
 * NIFTY 50, S&P 500, Nasdaq & Bitcoin using live Yahoo/FRED/CoinGecko telemetry)
 * plus a 1-click Canvas PNG Morning Market Card generator for social sharing.
 */

import { renderWealthBooksShelf } from './amazonPicks.js';

const PRESETS = {
  INR: [
    { label: '₹6L Starter', amount: 600000, growth: 20, year: '2022' },
    { label: '₹15L Mid-Career', amount: 1500000, growth: 35, year: '2022' },
    { label: '₹50L Savings', amount: 5000000, growth: 45, year: '2021' },
    { label: '₹1 Cr Goal', amount: 10000000, growth: 60, year: '2020' }
  ],
  USD: [
    { label: '$65k Salary', amount: 65000, growth: 15, year: '2022' },
    { label: '$120k Tech/Fin', amount: 120000, growth: 25, year: '2022' },
    { label: '$250k Portfolio', amount: 250000, growth: 40, year: '2021' },
    { label: '$1M Target', amount: 1000000, growth: 55, year: '2020' }
  ]
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtMoney(val, currency, compact = false) {
  if (!Number.isFinite(val)) return '--';
  if (currency === 'INR') {
    if (compact) {
      const abs = Math.abs(val);
      const sign = val < 0 ? '-' : '';
      if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
      if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
      if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
    }
    return '₹' + Math.round(val).toLocaleString('en-IN');
  }
  if (compact) {
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  }
  return '$' + Math.round(val).toLocaleString('en-US');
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
  const wb = telemetry?.wealthBenchmarks;
  const hist = wb?.history || {};
  const cur = wb?.current || {};

  const availYears = Object.keys(hist).sort();
  const baseYear = hist[year] ? year : (availYears.includes('2022') ? '2022' : availYears[0] || '2022');
  const base = hist[baseYear] || {};

  const safeAmount = Math.max(100, Number(amount) || (currency === 'INR' ? 1500000 : 120000));
  const safeGrowth = Number.isFinite(Number(growthPct)) ? Number(growthPct) : 0;

  // User's today nominal value vs base-year nominal value
  const baseNominal = safeAmount;
  const todayNominal = baseNominal * (1 + safeGrowth / 100);

  const curUsdInr = cur.usdInr || telemetry?.macro?.usdInr || 92.5;
  const baseUsdInr = base.usdInr || 75.0;

  const curGoldUsdOz = cur.goldUsdOz || telemetry?.macro?.gold?.price || 3800;
  const baseGoldUsdOz = base.goldUsdOz || 1800;

  const curGoldPerGram = currency === 'INR'
    ? (curGoldUsdOz / 31.1035) * curUsdInr
    : (curGoldUsdOz / 31.1035);
  const baseGoldPerGram = currency === 'INR'
    ? (baseGoldUsdOz / 31.1035) * baseUsdInr
    : (baseGoldUsdOz / 31.1035);

  const goldGramsThen = baseGoldPerGram > 0 ? baseNominal / baseGoldPerGram : 0;
  const goldGramsNow = curGoldPerGram > 0 ? todayNominal / curGoldPerGram : 0;
  const goldPowerDeltaPct = goldGramsThen > 0 ? ((goldGramsNow - goldGramsThen) / goldGramsThen) * 100 : 0;

  const neededForGoldParity = goldGramsThen * curGoldPerGram;
  const shortfallOrSurplus = todayNominal - neededForGoldParity;

  // USD purchasing power check (meaningful in INR, or DXY/inflation parity in USD)
  const usdThen = currency === 'INR' ? (baseNominal / baseUsdInr) : baseNominal;
  const usdNow = currency === 'INR' ? (todayNominal / curUsdInr) : todayNominal;
  const usdDeltaPct = usdThen > 0 ? ((usdNow - usdThen) / usdThen) * 100 : 0;

  // Calculate what `baseNominal` invested in `baseYear` across major assets would be worth today
  const fxFactor = currency === 'INR' && baseUsdInr > 0 ? (curUsdInr / baseUsdInr) : 1;
  const yearsHeld = Math.max(1, (new Date().getFullYear()) - Number(baseYear));

  const spMult = (cur.sp500 && base.sp500) ? (cur.sp500 / base.sp500) * fxFactor : 1;
  const nseMult = (cur.nifty50 && base.nifty50) ? (cur.nifty50 / base.nifty50) * (currency === 'USD' ? (1 / (curUsdInr / baseUsdInr)) : 1) : 1;
  const qqqMult = (cur.nasdaq && base.nasdaq) ? (cur.nasdaq / base.nasdaq) * fxFactor : 1;
  const goldMult = curGoldPerGram && baseGoldPerGram ? (curGoldPerGram / baseGoldPerGram) : 1;
  const btcMult = (cur.btcUsd && base.btcUsd) ? (cur.btcUsd / base.btcUsd) * fxFactor : 1;
  const cashRate = currency === 'INR' ? 0.068 : 0.042;
  const cashMult = Math.pow(1 + cashRate, yearsHeld);
  const userMult = 1 + safeGrowth / 100;

  const assets = [
    { id: 'user', label: `Your Trajectory (${fmtPct(safeGrowth)})`, value: baseNominal * userMult, pct: (userMult - 1) * 100, isUser: true, accent: '#3b82f6' },
    { id: 'gold', label: '24K Physical Gold', value: baseNominal * goldMult, pct: (goldMult - 1) * 100, accent: '#f59e0b' },
    { id: 'nifty', label: 'NIFTY 50 Index', value: baseNominal * nseMult, pct: (nseMult - 1) * 100, accent: '#10b981' },
    { id: 'sp500', label: currency === 'INR' ? 'S&P 500 (INR Adj.)' : 'S&P 500 Index', value: baseNominal * spMult, pct: (spMult - 1) * 100, accent: '#06b6d4' },
    { id: 'nasdaq', label: currency === 'INR' ? 'Nasdaq Composite (INR)' : 'Nasdaq Composite', value: baseNominal * qqqMult, pct: (qqqMult - 1) * 100, accent: '#8b5cf6' },
    { id: 'btc', label: currency === 'INR' ? 'Bitcoin (INR Adj.)' : 'Bitcoin (BTC)', value: baseNominal * btcMult, pct: (btcMult - 1) * 100, accent: '#f97316' },
    { id: 'fd', label: currency === 'INR' ? 'Bank FD (~6.8% p.a.)' : 'US T-Bill (~4.2% p.a.)', value: baseNominal * cashMult, pct: (cashMult - 1) * 100, accent: '#64748b' }
  ].sort((a, b) => b.value - a.value);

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
    currency,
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
  const pillColor = result.verdictTone === 'positive' ? '#10b981' : (result.verdictTone === 'negative' ? '#ef4444' : '#f59e0b');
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
  ctx.fillText(`Since ${result.baseYear}  •  Nominal Change: ${fmtPct(result.growthPct)}  •  ${baseAmtTxt}`, 56, 114);

  // Gold Power Headline
  const deltaSigned = fmtPct(result.goldPowerDeltaPct);
  ctx.fillStyle = result.goldPowerDeltaPct >= 0 ? '#34d399' : '#f87171';
  ctx.font = '800 56px Inter, sans-serif';
  ctx.fillText(`${deltaSigned} vs Gold`, 56, 182);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 18px Inter, sans-serif';
  const gramsDesc = hideExactAmounts
    ? `Same nominal income/capital holds ${result.goldPowerDeltaPct >= 0 ? 'more' : 'less'} 24K Gold weight than ${result.baseYear}.`
    : `Buys ${result.goldGramsNow.toFixed(1)}g of Gold today vs ${result.goldGramsThen.toFixed(1)}g in ${result.baseYear}.`;
  ctx.fillText(gramsDesc, 56, 218);

  // Two side-by-side summary pills
  roundRect(ctx, 56, 246, 330, 92, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText('GOLD PARITY BREAK-EVEN', 76, 274);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 24px Inter, sans-serif';
  const reqGrowth = ((result.neededForGoldParity / result.baseNominal) - 1) * 100;
  ctx.fillText(hideExactAmounts ? `Needs ${fmtPct(reqGrowth)} growth` : fmtMoney(result.neededForGoldParity, result.currency, true), 76, 312);

  roundRect(ctx, 404, 246, 330, 92, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText(result.currency === 'INR' ? 'USD PURCHASING POWER' : 'LIVE USD/INR & GOLD', 424, 274);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 24px Inter, sans-serif';
  ctx.fillText(
    result.currency === 'INR'
      ? `${fmtPct(result.usdDeltaPct)} (₹${result.curUsdInr.toFixed(1)}/$)`
      : `$${Math.round(result.curGoldPerGram)}/g Gold`,
    424,
    312
  );

  // Benchmark bars panel
  roundRect(ctx, 56, 362, W - 112, 248, 14);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillText(`IF INVESTED IN ${result.baseYear} → LIVE VALUE TODAY`, 80, 392);

  const topAssets = result.assets.slice(0, 5);
  const maxPct = Math.max(25, ...topAssets.map(a => Math.abs(a.pct)));
  let rowY = 428;
  for (const asset of topAssets) {
    ctx.fillStyle = asset.isUser ? '#93c5fd' : '#e2e8f0';
    ctx.font = `${asset.isUser ? '700' : '600'} 15px Inter, sans-serif`;
    ctx.fillText(asset.label, 80, rowY);

    const barX = 370;
    const barMaxW = 540;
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

export function drawMorningCardCanvas(canvas, telemetry, format = 'square') {
  if (!canvas || !telemetry) return;
  const isWide = format === 'wide';
  const W = isWide ? 1200 : 1080;
  const H = isWide ? 675 : 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Deep terminal obsidian gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#07090e');
  bg.addColorStop(0.5, '#0d131f');
  bg.addColorStop(1, '#111827');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Top emerald stripe
  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 0, W, 7);

  const dateLabel = telemetry.updatedAt
    ? new Date(telemetry.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : 'LIVE EDITION';

  // Masthead
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px Georgia, serif';
  ctx.fillText('TRINITY9', 54, 66);

  ctx.fillStyle = '#10b981';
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
  const usdInr = telemetry.macro?.usdInr;
  const btcPrice = telemetry.wealthBenchmarks?.current?.btcUsd || telemetry._meta?.btcPrice;
  const btcChg = telemetry.wealthBenchmarks?.current?.btcChgPct ?? telemetry._meta?.btcChgPct ?? telemetry.cryptoGlobal?.marketCapChange24h;

  const tiles = [
    { label: 'NIFTY 50 / SENSEX', val: nifty?.priceFormatted || '--', chg: `${nifty?.changeFormatted || '--'}${sensex?.priceFormatted ? ` · SENSEX ${sensex.priceFormatted}` : ''}`, pos: nifty?.positive ?? true },
    { label: 'S&P 500', val: sp?.priceFormatted || '--', chg: sp?.changeFormatted || '--', pos: sp?.positive ?? true },
    { label: 'GOLD (USD/OZ)', val: gold?.price ? `$${Number(gold.price).toLocaleString('en-US', { maximumFractionDigits: 1 })}` : '--', chg: gold ? fmtPct(gold.chgPct) : '--', pos: gold?.positive ?? true },
    { label: 'BRENT / WTI OIL', val: oil?.price ? `$${Number(oil.price).toFixed(2)}` : '--', chg: oil ? fmtPct(oil.chgPct) : '--', pos: oil?.positive ?? true },
    { label: 'USD / INR', val: usdInr ? `₹${Number(usdInr).toFixed(2)}` : '--', chg: telemetry.macro?.dxy ? `DXY ${telemetry.macro.dxy.price}` : 'FX Spot', pos: true },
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

    ctx.fillStyle = t.pos ? '#34d399' : '#f87171';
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
    ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
    ctx.stroke();

    ctx.fillStyle = '#34d399';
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
    ctx.fillStyle = (stockFg?.score || 50) <= 45 ? '#f87171' : '#34d399';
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
    ctx.fillStyle = (cryptoFg?.score || 50) <= 45 ? '#f87171' : '#34d399';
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
      ctx.fillStyle = f.positive ? '#34d399' : '#f87171';
      ctx.font = '700 19px "JetBrains Mono", monospace';
      ctx.fillText(`${f.changeFormatted}  (${f.direction})`, W - 80, fy);
      ctx.textAlign = 'left';
      fy += 44;
    }

    // Bottom takeaway box
    const takeY = flowY + 312;
    roundRect(ctx, 54, takeY, W - 108, 175, 14);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText("TODAY'S TAKEAWAY", 80, takeY + 34);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 20px Inter, sans-serif';
    wrapText(ctx, telemetry.flowNarrative || 'Markets are rebalancing across equities, gold, and digital assets.', 80, takeY + 72, W - 160, 32, 3);
  }

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('trinity9.online/wealth.html  •  24/7 Live Global Markets & Real Wealth Check', 54, H - 28);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#10b981';
  ctx.fillText('FREE TO SHARE · @trinity9news', W - 54, H - 28);
  ctx.textAlign = 'left';
}

export function renderWealthAndMorningView(container, telemetry, { showToast }) {
  if (!container) return;

  let state = {
    currency: 'INR',
    amount: 1500000,
    year: '2022',
    growthPct: 35,
    hideExactAmounts: true,
    cardFormat: 'square'
  };

  const availYears = Object.keys(telemetry?.wealthBenchmarks?.history || { '2020': 1, '2021': 1, '2022': 1, '2023': 1, '2024': 1, '2025': 1 }).sort();
  if (availYears.length && !availYears.includes(state.year)) {
    state.year = availYears[Math.min(2, availYears.length - 1)];
  }

  container.innerHTML = `
    <div class="wealth-pulse-shell">
      <div class="section-head" style="margin-bottom:1.5rem;">
        <div>
          <div class="wealth-kicker">TRINITY9 INTERACTIVE TOOLS &bull; 24/7 LIVE MARKET FEED</div>
          <h1 class="section-title" style="margin-top:0.25rem;">Real Wealth Check &amp; Morning Market Card</h1>
          <p class="section-subtitle">Measure your salary, raise, or savings against Gold, Dollars &amp; Markets — and download your 1-click daily share card.</p>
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
              <p class="wealth-panel-sub">Did your raise or savings actually beat Gold, USD &amp; Equities?</p>
            </div>
            <div class="wealth-currency-switch" role="group" aria-label="Currency">
              <button type="button" class="wealth-curr-btn active" data-curr="INR">🇮🇳 INR (₹)</button>
              <button type="button" class="wealth-curr-btn" data-curr="USD">🇺🇸 USD ($)</button>
            </div>
          </div>

          <div class="wealth-presets-row" id="wealthPresetsRow"></div>

          <div class="wealth-inputs-grid">
            <label class="wealth-field">
              <span>Baseline Amount (<span id="wealthCurrLabel">₹</span>)</span>
              <input type="number" id="wealthAmountInput" min="100" step="1000" value="${state.amount}">
            </label>
            <label class="wealth-field">
              <span>Compare Since Year</span>
              <select id="wealthYearSelect">
                ${availYears.map(y => `<option value="${esc(y)}" ${y === state.year ? 'selected' : ''}>Jan ${esc(y)}</option>`).join('')}
              </select>
            </label>
            <label class="wealth-field wealth-field-wide">
              <span>Your Income / Portfolio Growth Since <strong id="wealthSinceYrLabel">${esc(state.year)}</strong>: <strong id="wealthGrowthVal">+${state.growthPct}%</strong></span>
              <input type="range" id="wealthGrowthRange" min="-50" max="300" step="1" value="${state.growthPct}">
            </label>
          </div>

          <div id="wealthResultsArea"></div>

          <div class="wealth-share-box">
            <div class="wealth-share-head">
              <label class="wealth-privacy-toggle">
                <input type="checkbox" id="wealthPrivacyToggle" checked>
                <span>🔒 Hide exact ₹/$ amount on Share Card (Show % &amp; Gold ratio only)</span>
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
              <p class="wealth-panel-sub">Auto-generated from live NIFTY, S&amp;P 500, Gold, Oil, USD/INR &amp; BTC.</p>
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
  const yearSelect = container.querySelector('#wealthYearSelect');
  const growthRange = container.querySelector('#wealthGrowthRange');
  const growthVal = container.querySelector('#wealthGrowthVal');
  const sinceYrLabel = container.querySelector('#wealthSinceYrLabel');
  const currLabel = container.querySelector('#wealthCurrLabel');
  const resultsArea = container.querySelector('#wealthResultsArea');
  const privacyToggle = container.querySelector('#wealthPrivacyToggle');
  const wealthCanvas = container.querySelector('#wealthShareCanvas');
  const morningCanvas = container.querySelector('#morningCardCanvas');

  let latestResult = null;

  function renderPresets() {
    presetsEl.innerHTML = PRESETS[state.currency].map((p, idx) =>
      `<button type="button" class="wealth-preset-chip" data-idx="${idx}">${esc(p.label)}</button>`
    ).join('');
    presetsEl.querySelectorAll('.wealth-preset-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = PRESETS[state.currency][Number(btn.dataset.idx)];
        if (!p) return;
        state.amount = p.amount;
        state.growthPct = p.growth;
        if (availYears.includes(p.year)) state.year = p.year;
        amountInput.value = state.amount;
        growthRange.value = state.growthPct;
        yearSelect.value = state.year;
        updateWealthView();
      });
    });
  }

  function updateWealthView() {
    growthVal.textContent = fmtPct(state.growthPct);
    sinceYrLabel.textContent = state.year;
    currLabel.textContent = state.currency === 'INR' ? '₹' : '$';

    latestResult = computeRealWealth({
      amount: state.amount,
      year: state.year,
      growthPct: state.growthPct,
      currency: state.currency,
      telemetry
    });

    const maxBarPct = Math.max(25, ...latestResult.assets.map(a => Math.abs(a.pct)));
    const verdictCls = latestResult.verdictTone === 'positive' ? 'is-pos' : (latestResult.verdictTone === 'negative' ? 'is-neg' : 'is-warn');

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
          <div class="wealth-metric-label">${state.currency === 'INR' ? 'SAME GOLD BASKET COSTS TODAY' : 'GOLD EQUIVALENT NEEDED TODAY'}</div>
          <div class="wealth-metric-val">${fmtMoney(latestResult.neededForGoldParity, state.currency, true)}</div>
          <div class="wealth-metric-sub">${latestResult.shortfallOrSurplus >= 0
        ? `Ahead by <strong>${fmtMoney(latestResult.shortfallOrSurplus, state.currency, true)}</strong>`
        : `Short by <strong>${fmtMoney(Math.abs(latestResult.shortfallOrSurplus), state.currency, true)}</strong> vs ${esc(latestResult.baseYear)} parity`}</div>
        </div>
        <div class="wealth-metric-card">
          <div class="wealth-metric-label">${state.currency === 'INR' ? 'USD PURCHASING POWER' : 'LIVE GOLD BENCHMARK'}</div>
          <div class="wealth-metric-val ${state.currency === 'INR' && latestResult.usdDeltaPct < 0 ? 'neg' : 'pos'}">
            ${state.currency === 'INR' ? fmtPct(latestResult.usdDeltaPct) : `$${Math.round(latestResult.curGoldPerGram)}/g`}
          </div>
          <div class="wealth-metric-sub">
            ${state.currency === 'INR'
        ? `${fmtMoney(latestResult.usdNow, 'USD')} today vs ${fmtMoney(latestResult.usdThen, 'USD')} in ${esc(latestResult.baseYear)} (₹${latestResult.curUsdInr.toFixed(1)}/$)`
        : `24K spot gold per gram (${fmtMoney(latestResult.curGoldPerGram * 31.1035, 'USD')}/oz)`}
          </div>
        </div>
      </div>

      <div class="wealth-bars-card">
        <div class="wealth-bars-title">If ${fmtMoney(latestResult.baseNominal, state.currency, true)} Was Invested in Jan ${esc(latestResult.baseYear)} vs Your Trajectory:</div>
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
    drawMorningCardCanvas(morningCanvas, telemetry, state.cardFormat);
  }

  function buildWealthShareText() {
    if (!latestResult) return '';
    const line1 = `My TRINITY9 Real Wealth Check (since ${latestResult.baseYear}):`;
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
      container.querySelectorAll('.wealth-curr-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.currency = btn.dataset.curr === 'USD' ? 'USD' : 'INR';
      const firstPreset = PRESETS[state.currency][1];
      state.amount = firstPreset.amount;
      state.growthPct = firstPreset.growth;
      amountInput.value = state.amount;
      growthRange.value = state.growthPct;
      renderPresets();
      updateWealthView();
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

  yearSelect.addEventListener('change', () => {
    state.year = yearSelect.value;
    updateWealthView();
  });

  growthRange.addEventListener('input', () => {
    state.growthPct = Number(growthRange.value) || 0;
    updateWealthView();
  });

  privacyToggle.addEventListener('change', () => {
    state.hideExactAmounts = privacyToggle.checked;
    drawRealWealthCanvas(wealthCanvas, latestResult, state.hideExactAmounts);
  });

  container.querySelector('#downloadWealthPngBtn').addEventListener('click', () => {
    downloadCanvas(wealthCanvas, `trinity9-real-wealth-${state.year}.png`);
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
