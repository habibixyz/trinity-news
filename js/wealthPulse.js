/**
 * TRINITY9 — Real Wealth Check + Morning Market Status Card
 *
 * Interactive client-side purchasing power calculator (priced in Gold, USD,
 * NIFTY 50, S&P 500, Nasdaq & Bitcoin using live Yahoo/FRED/CoinGecko telemetry)
 * plus a 1-click Canvas PNG Morning Market Card generator for social sharing.
 */

import { renderWealthBooksShelf } from './amazonPicks.js';
import {
  CURRENCY_CODES,
  CURRENCY_CONFIG,
  FALLBACK_FX_PER_USD,
  fmtMoney,
  fmtPct,
  computeRealWealth
} from './wealthCore.js';

export { CURRENCY_CODES, CURRENCY_CONFIG, fmtMoney, computeRealWealth };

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

export function drawRealWealthCanvas(canvas, result, hideExactAmounts = true) {
  if (!canvas || !result) return;
  const W = 1200;
  const H = 675;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Pitch-black matte background matching terminal aesthetic
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#2f3336';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);

  // Subtle top accent bar
  ctx.fillStyle = '#1d9bf0';
  ctx.fillRect(0, 0, W, 5);

  const modeBadge = result.mode === 'salary' ? 'SALARY PURCHASING POWER CHECK' : 'SAVINGS & PORTFOLIO BENCHMARK CHECK';

  // Header brand + badge
  ctx.fillStyle = '#e7e9ea';
  ctx.font = '900 30px Georgia, serif';
  ctx.fillText('TRINITY9', 56, 60);

  ctx.fillStyle = '#1d9bf0';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText(modeBadge, 228, 58);

  // Right status pill
  const pillColor = result.verdictTone === 'positive' ? '#00ba7c' : (result.verdictTone === 'negative' ? '#ef4444' : '#f59e0b');
  roundRect(ctx, W - 400, 32, 344, 36, 18);
  ctx.fillStyle = '#090a0c';
  ctx.fill();
  ctx.strokeStyle = pillColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = pillColor;
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(result.verdict, W - 228, 54);
  ctx.textAlign = 'left';

  // Subtitle
  const baseAmtTxt = hideExactAmounts ? 'Exact amount hidden' : `${fmtMoney(result.baseNominal, result.currency, true)} baseline`;
  ctx.fillStyle = '#8b98a5';
  ctx.font = '600 16px Inter, sans-serif';
  ctx.fillText(`Since Jan ${result.baseYear}  •  ${result.currency}  •  Nominal: ${fmtPct(result.growthPct)}  •  ${baseAmtTxt}`, 56, 110);

  // Primary CPI Headline
  const cpiSigned = fmtPct(result.cpiRealDeltaPct);
  ctx.fillStyle = result.cpiRealDeltaPct >= 0 ? '#00ba7c' : '#ef4444';
  ctx.font = '800 50px Inter, sans-serif';
  ctx.fillText(`${cpiSigned} vs ${result.cpiLabel}`, 56, 174);

  ctx.fillStyle = '#e7e9ea';
  ctx.font = '500 17px Inter, sans-serif';
  const goldSigned = fmtPct(result.goldPowerDeltaPct);
  const subDesc = hideExactAmounts
    ? `Cumulative inflation: +${result.cpiCumInflationPct.toFixed(1)}%  •  Gold purchasing power: ${goldSigned}`
    : `Inflation parity: ${fmtMoney(result.cpiEquivalentNeeded, result.currency, true)}  •  Gold: ${result.goldGramsNow.toFixed(1)}g vs ${result.goldGramsThen.toFixed(1)}g (${goldSigned})`;
  ctx.fillText(subDesc, 56, 210);

  // Three symmetrical summary pills
  const drawStatPill = (x, y, w, h, label, value, toneColor = '#e7e9ea') => {
    roundRect(ctx, x, y, w, h, 10);
    ctx.fillStyle = '#090a0c';
    ctx.fill();
    ctx.strokeStyle = '#202327';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#71767b';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillText(label, x + 20, y + 28);
    ctx.fillStyle = toneColor;
    ctx.font = '800 22px Inter, sans-serif';
    ctx.fillText(value, x + 20, y + 66);
  };

  drawStatPill(
    56, 240, 350, 92,
    `CPI REAL POWER (${result.cpiLabel.toUpperCase()})`,
    `${cpiSigned} (${result.cpiRealDeltaPct >= 0 ? 'Ahead' : 'Behind'})`,
    result.cpiRealDeltaPct >= 0 ? '#00ba7c' : '#ef4444'
  );

  drawStatPill(
    424, 240, 360, 92,
    '24K GOLD PURCHASING POWER',
    `${goldSigned} (${fmtMoney(result.curGoldPerGram, result.currency)}/g)`,
    result.goldPowerDeltaPct >= 0 ? '#00ba7c' : '#f59e0b'
  );

  const fxDisplayRate = result.curLocalPerUsd >= 50 ? result.curLocalPerUsd.toFixed(2) : result.curLocalPerUsd.toFixed(3);
  drawStatPill(
    802, 240, 342, 92,
    result.currency === 'USD' ? 'GLOBAL RESERVE CURRENCY' : `USD POWER (1$ = ${fxDisplayRate} ${result.currency})`,
    result.currency === 'USD' ? `$${Math.round(result.curGoldUsdOz)}/oz Gold` : `${fmtPct(result.usdDeltaPct)} vs USD`,
    result.currency !== 'USD' && result.usdDeltaPct < 0 ? '#ef4444' : '#e7e9ea'
  );

  // Benchmark bars panel
  roundRect(ctx, 56, 356, W - 112, 256, 10);
  ctx.fillStyle = '#090a0c';
  ctx.fill();
  ctx.strokeStyle = '#202327';
  ctx.stroke();

  ctx.fillStyle = '#71767b';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillText(`JAN ${result.baseYear} TO TODAY — CPI INFLATION & BENCHMARK COMPARISON (${result.currency})`, 80, 386);

  const topAssets = result.assets.slice(0, 5);
  const maxPct = Math.max(25, ...topAssets.map(a => Math.abs(a.pct)));
  let rowY = 424;
  for (const asset of topAssets) {
    ctx.fillStyle = asset.isUser ? '#1d9bf0' : '#e7e9ea';
    ctx.font = `${asset.isUser ? '700' : '600'} 15px Inter, sans-serif`;
    ctx.fillText(asset.label, 80, rowY);

    const barX = 415;
    const barMaxW = hideExactAmounts ? 585 : 455;
    const barW = Math.max(12, Math.min(barMaxW, (Math.max(0, asset.pct) / maxPct) * barMaxW));
    roundRect(ctx, barX, rowY - 13, barMaxW, 16, 8);
    ctx.fillStyle = '#16181c';
    ctx.fill();

    roundRect(ctx, barX, rowY - 13, barW, 16, 8);
    ctx.fillStyle = asset.accent;
    ctx.fill();

    ctx.textAlign = 'right';
    ctx.fillStyle = asset.pct >= 0 ? '#e7e9ea' : '#ef4444';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    const rightTxt = hideExactAmounts
      ? fmtPct(asset.pct)
      : `${fmtMoney(asset.value, result.currency, true)} (${fmtPct(asset.pct)})`;
    ctx.fillText(rightTxt, W - 80, rowY);
    ctx.textAlign = 'left';

    rowY += 38;
  }

  // Footer watermark
  ctx.fillStyle = '#71767b';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText(`trinity9.online/#/wealth  •  Live FX, Gold & FRED CPI (${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })})`, 56, H - 24);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8b98a5';
  ctx.fillText('Informational only · Not financial advice', W - 56, H - 24);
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
    mode: 'salary', // 'salary' | 'portfolio'
    currency: initCurrency,
    amount: initPreset.amount,
    year: initPreset.year || '2022',
    growthPct: initPreset.growth,
    hideExactAmounts: true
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
      <div class="section-head" style="margin-bottom:1.4rem;">
        <div>
          <div class="wealth-kicker">TRINITY9 PURCHASING POWER LAB &bull; 9 CURRENCIES &bull; LIVE FX &amp; CPI</div>
          <h1 class="section-title" style="margin-top:0.25rem;">Real Wealth &amp; Inflation Check</h1>
          <p class="section-subtitle">Separate salary growth from invested capital—see how your numbers held up against household inflation (CPI), 24K Gold, USD &amp; market benchmarks.</p>
        </div>
        <div class="wealth-head-actions">
          <a href="#/data" class="btn-scrape-now">World Money Flow &rarr;</a>
          <a href="#/" class="btn-scrape-now">&larr; Cover</a>
        </div>
      </div>

      <div class="wealth-two-col">
        <!-- LEFT PANEL: INTERACTIVE PURCHASING POWER CALCULATOR -->
        <section class="wealth-panel" aria-label="Real Wealth Purchasing Power Calculator">
          <div class="wealth-panel-header">
            <div>
              <h2 class="wealth-panel-title">1. Choose What You Are Comparing</h2>
              <p class="wealth-panel-sub" id="wealthModeSub">Salary compares recurring annual pay against everyday CPI inflation &amp; Gold purchasing power.</p>
            </div>
            <div class="wealth-fx-badge" id="wealthFxPill">Syncing FX...</div>
          </div>

          <div class="wealth-mode-bar" role="tablist" aria-label="Comparison Mode">
            <button type="button" class="wealth-mode-btn active" data-mode="salary" role="tab" aria-selected="true">
              <span class="wealth-mode-title">Salary / Income</span>
              <span class="wealth-mode-desc">Recurring annual pay vs costs</span>
            </button>
            <button type="button" class="wealth-mode-btn" data-mode="portfolio" role="tab" aria-selected="false">
              <span class="wealth-mode-title">Savings / Portfolio</span>
              <span class="wealth-mode-desc">Lump sum vs invested assets</span>
            </button>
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
              <span id="wealthAmountLabel">Annual Salary in Jan <strong id="wealthAmtYrLbl">${esc(state.year)}</strong> (<span id="wealthCurrLabel">${esc(initCfg.symbol.trim())}</span>)</span>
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
              <span><span id="wealthGrowthPrompt">Your Salary Raise</span> Since <strong id="wealthSinceYrLabel">${esc(state.year)}</strong>: <strong id="wealthGrowthVal">${fmtPct(state.growthPct)}</strong></span>
              <input type="range" id="wealthGrowthRange" min="-50" max="300" step="1" value="${state.growthPct}">
            </label>
          </div>

          <div id="wealthResultsArea"></div>
          <div id="wealthBenchmarksGuide"></div>
        </section>

        <!-- RIGHT COLUMN: TAKEAWAY, SOURCES & SHARE CARD (BALANCED HEIGHT) -->
        <div class="wealth-col-stack">
          <section class="wealth-panel" id="wealthInterpretationPanel" aria-label="Interpretation and Verified Data Sources">
            <div class="wealth-panel-header">
              <div>
                <h2 class="wealth-panel-title">2. What This Result Means &amp; Verified Sources</h2>
                <p class="wealth-panel-sub">Plain-English interpretation, calculation assumptions, and live data freshness.</p>
              </div>
              <span class="wealth-status-pill" id="wealthSyncStatusPill">LIVE TELEMETRY</span>
            </div>

            <div id="wealthInterpretationBody"></div>
          </section>

          <section class="wealth-panel" aria-label="Privacy-First Share Card">
            <div class="wealth-panel-header" style="margin-bottom:0.7rem;">
              <div>
                <h2 class="wealth-panel-title">3. Privacy-First Share Card</h2>
                <p class="wealth-panel-sub">Export a clean summary PNG with exact numbers hidden by default.</p>
              </div>
            </div>
            <div class="wealth-share-box" style="margin-top:0;padding-top:0;border-top:none;">
              <div class="wealth-share-head">
                <label class="wealth-privacy-toggle">
                  <input type="checkbox" id="wealthPrivacyToggle" checked>
                  <span id="wealthPrivacyText">Privacy ON by default — hide exact ${esc(initCfg.symbol.trim())} amount on PNG card (shows Mode, Year &amp; % ratios only)</span>
                </label>
                <div class="wealth-share-disclosure" id="wealthShareDisclosure">
                  Export preview includes: comparison mode, base year, nominal %, CPI real %, Gold ratio %, and top benchmark %. Exact amounts remain private unless unchecked.
                </div>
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
        </div>
      </div>

      ${renderWealthBooksShelf()}
    </div>
  `;

  const presetsEl = container.querySelector('#wealthPresetsRow');
  const amountInput = container.querySelector('#wealthAmountInput');
  const amountLabel = container.querySelector('#wealthAmountLabel');
  const modeSubEl = container.querySelector('#wealthModeSub');
  const growthPromptEl = container.querySelector('#wealthGrowthPrompt');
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
  const currLabel = container.querySelector('#wealthCurrLabel');
  const fxPillEl = container.querySelector('#wealthFxPill');
  const privacyTextEl = container.querySelector('#wealthPrivacyText');
  const resultsArea = container.querySelector('#wealthResultsArea');
  const guideEl = container.querySelector('#wealthBenchmarksGuide');
  const interpBodyEl = container.querySelector('#wealthInterpretationBody');
  const syncStatusPillEl = container.querySelector('#wealthSyncStatusPill');
  const privacyToggle = container.querySelector('#wealthPrivacyToggle');
  const wealthCanvas = container.querySelector('#wealthShareCanvas');

  let latestResult = null;

  function renderPresets() {
    const cfg = CURRENCY_CONFIG[state.currency] || CURRENCY_CONFIG.INR;
    presetsEl.innerHTML = cfg.presets.map((p, idx) => {
      const displayLbl = state.mode === 'salary'
        ? p.label.replace(/Savings|Portfolio|Target|Goal|Super|TFSA|CPF\/Sav|Nest Egg/gi, 'Income')
        : p.label.replace(/Salary|Starter|Mid-Career|Career/gi, 'Capital');
      return `<button type="button" class="wealth-preset-chip ${Number(state.amount) === p.amount ? 'active' : ''}" data-idx="${idx}">${esc(displayLbl)}</button>`;
    }).join('');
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
    const isSalary = state.mode === 'salary';

    if (modeSubEl) {
      modeSubEl.textContent = isSalary
        ? 'Salary mode measures recurring pay changes against everyday consumer inflation (CPI), plus 1-year Gold/asset opportunity cost.'
        : 'Portfolio mode compares a single lump sum invested in Jan ' + state.year + ' against Gold, Equities, Bitcoin & Safe Deposits.';
    }
    if (amountLabel) {
      amountLabel.innerHTML = `${isSalary ? 'Annual Salary' : 'Invested Lump Sum'} in Jan <strong>${esc(state.year)}</strong> (<span id="wealthCurrLabel">${esc(cfg.symbol.trim())}</span>)`;
    }
    if (growthPromptEl) {
      growthPromptEl.textContent = isSalary ? 'Your Salary Raise' : 'Your Portfolio Return';
    }
    growthVal.textContent = fmtPct(state.growthPct);
    sinceYrLabel.textContent = state.year;
    if (currLabel) currLabel.textContent = cfg.symbol.trim();
    if (privacyTextEl) {
      privacyTextEl.textContent = `Privacy ON by default — hide exact ${cfg.symbol.trim()} amount on PNG card (shows Mode, Year & % ratios only)`;
    }

    latestResult = computeRealWealth({
      amount: state.amount,
      year: state.year,
      growthPct: state.growthPct,
      currency: state.currency,
      telemetry,
      mode: state.mode
    });

    if (fxPillEl) {
      if (state.currency === 'USD') {
        fxPillEl.textContent = `Gold $${Math.round(latestResult.curGoldUsdOz)}/oz · ${latestResult.isFallbackFx ? 'Fallback' : 'Live'}`;
      } else {
        const dec = latestResult.curLocalPerUsd >= 50 ? 2 : 3;
        fxPillEl.textContent = `1 USD = ${latestResult.curLocalPerUsd.toFixed(dec)} ${state.currency}`;
      }
    }

    if (syncStatusPillEl) {
      if (latestResult.isTelemetryStale || latestResult.isFallbackFx) {
        syncStatusPillEl.textContent = latestResult.telemetryUpdatedAt ? 'CACHED TELEMETRY' : 'FALLBACK RATES';
        syncStatusPillEl.className = 'wealth-status-pill is-stale';
      } else {
        syncStatusPillEl.textContent = 'LIVE SYNCED';
        syncStatusPillEl.className = 'wealth-status-pill is-live';
      }
    }

    const maxBarPct = Math.max(25, ...latestResult.assets.map(a => Math.abs(a.pct)));
    const verdictCls = latestResult.verdictTone === 'positive' ? 'is-pos' : (latestResult.verdictTone === 'negative' ? 'is-neg' : 'is-warn');
    const fxSpotStr = latestResult.curLocalPerUsd >= 50 ? latestResult.curLocalPerUsd.toFixed(2) : latestResult.curLocalPerUsd.toFixed(3);

    resultsArea.innerHTML = `
      <div class="wealth-verdict-banner ${verdictCls}">
        <span class="wealth-verdict-pill">${esc(latestResult.verdict)}</span>
        <span class="wealth-verdict-copy">
          ${fmtMoney(latestResult.baseNominal, state.currency, true)} (Jan ${esc(latestResult.baseYear)}) &rarr; ${fmtMoney(latestResult.todayNominal, state.currency, true)} today (${fmtPct(latestResult.growthPct)} nominal)
        </span>
      </div>

      <div class="wealth-metrics-grid">
        <div class="wealth-metric-card">
          <div class="wealth-metric-label">VS HOUSEHOLD INFLATION (${esc(latestResult.cpiLabel.toUpperCase())})</div>
          <div class="wealth-metric-val ${latestResult.cpiRealDeltaPct >= 0 ? 'pos' : 'neg'}">${fmtPct(latestResult.cpiRealDeltaPct)}</div>
          <div class="wealth-metric-sub">Basket costs +${latestResult.cpiCumInflationPct.toFixed(1)}% more since Jan ${esc(latestResult.baseYear)} (parity: <strong>${fmtMoney(latestResult.cpiEquivalentNeeded, state.currency, true)}</strong>)</div>
        </div>
        <div class="wealth-metric-card">
          <div class="wealth-metric-label">VS 24K PHYSICAL GOLD</div>
          <div class="wealth-metric-val ${latestResult.goldPowerDeltaPct >= 0 ? 'pos' : 'neg'}">${fmtPct(latestResult.goldPowerDeltaPct)}</div>
          <div class="wealth-metric-sub">Buys <strong>${latestResult.goldGramsNow.toFixed(1)}g</strong> today vs <strong>${latestResult.goldGramsThen.toFixed(1)}g</strong> in ${esc(latestResult.baseYear)}</div>
        </div>
        <div class="wealth-metric-card">
          <div class="wealth-metric-label">${state.currency === 'USD' ? 'LIVE GOLD SPOT BENCHMARK' : 'VS US DOLLAR (FX)'}</div>
          <div class="wealth-metric-val ${state.currency !== 'USD' && latestResult.usdDeltaPct < 0 ? 'neg' : 'pos'}">
            ${state.currency === 'USD' ? `$${Math.round(latestResult.curGoldPerGram)}/g` : fmtPct(latestResult.usdDeltaPct)}
          </div>
          <div class="wealth-metric-sub">
            ${state.currency === 'USD'
        ? `Spot: ${fmtMoney(latestResult.curGoldUsdOz, 'USD')}/oz`
        : `${fmtMoney(latestResult.usdNow, 'USD', true)} today vs ${fmtMoney(latestResult.usdThen, 'USD', true)} in ${esc(latestResult.baseYear)} (1$ = ${fxSpotStr} ${state.currency})`}
          </div>
        </div>
      </div>

      <div class="wealth-bars-card">
        <div class="wealth-bars-title">${isSalary
        ? `CPI Cost Parity vs Saving 1 Year of Your Jan ${esc(latestResult.baseYear)} Pay in Assets (${state.currency}):`
        : `CPI Cost Parity vs Investing ${fmtMoney(latestResult.baseNominal, state.currency, true)} in Jan ${esc(latestResult.baseYear)} (${state.currency}):`}</div>
        <div class="wealth-bars-list">
          ${latestResult.assets.map(a => {
          const width = Math.max(4, Math.min(100, (Math.max(0, a.pct) / maxBarPct) * 100));
          return `
              <div class="wealth-bar-row ${a.isUser ? 'is-user' : ''}${a.isCpi ? ' is-cpi' : ''}">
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

    if (guideEl) {
      guideEl.innerHTML = `
        <div class="wealth-explain-grid" style="margin-top:0.9rem;margin-bottom:0;">
          <div class="wealth-explain-card">
            <div class="wealth-explain-head"><span class="wealth-dot" style="background:#a855f7;"></span><strong>Household Inflation (${esc(latestResult.cpiLabel)})</strong></div>
            <p>Measures everyday goods, rent, food &amp; services (${latestResult.cpiLatestYoY != null ? `${latestResult.cpiLatestYoY}% latest YoY` : 'annual avg'}). Does <em>not</em> track asset prices like stocks or property.</p>
          </div>
          <div class="wealth-explain-card">
            <div class="wealth-explain-head"><span class="wealth-dot" style="background:#f59e0b;"></span><strong>24K Physical Gold</strong></div>
            <p>Tracks global safe-haven store of value &amp; currency debasement (${fmtMoney(latestResult.curGoldPerGram, state.currency)}/g spot). Generates zero cash yield and swings sharply in the short run.</p>
          </div>
          <div class="wealth-explain-card">
            <div class="wealth-explain-head"><span class="wealth-dot" style="background:#00ba7c;"></span><strong>Equities &amp; Bitcoin</strong></div>
            <p>Price-index benchmarks converted to ${esc(state.currency)} using historical vs live FX rates. Exclude dividends, taxes, brokerage fees, and drawdowns along the path.</p>
          </div>
          <div class="wealth-explain-card">
            <div class="wealth-explain-head"><span class="wealth-dot" style="background:#64748b;"></span><strong>Safe Rate (${esc(cfg.safeLabel)})</strong></div>
            <p>Assumes fixed annual compounding for cash/treasuries as a baseline. Real post-tax bank/bond yields vary by tax bracket and central bank cycles.</p>
          </div>
        </div>
      `;
    }

    if (interpBodyEl) {
      const syncedTxt = latestResult.telemetryUpdatedAt
        ? new Date(latestResult.telemetryUpdatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        : 'Waiting for telemetry sync';
      const staleNote = (latestResult.isTelemetryStale || latestResult.isFallbackFx)
        ? `<div class="wealth-stale-warn">Note: Using ${latestResult.isFallbackFx ? 'fallback FX seed' : 'cached telemetry (>30m old)'}. Click Refresh on World Money Flow or reload to fetch latest quotes.</div>`
        : '';

      interpBodyEl.innerHTML = `
        <div class="wealth-plain-summary">
          <div class="wealth-plain-kicker">PLAIN-ENGLISH SUMMARY &bull; ${isSalary ? 'SALARY MODE' : 'PORTFOLIO MODE'}</div>
          <p class="wealth-plain-text">${esc(latestResult.plainSummary)}</p>
          <p class="wealth-plain-sub">
            ${isSalary
          ? 'Salaries fund ongoing living costs each month—they do not compound automatically like lump-sum capital. Keeping up with CPI inflation protects day-to-day lifestyle, while Gold/Equity bars show what invested savings could have done over the same window.'
          : 'Compares a one-time Jan ' + esc(latestResult.baseYear) + ' lump sum against holding CPI consumer purchasing power, physical Gold, equity indices, Bitcoin, or a low-risk local fixed deposit.'}
          </p>
        </div>

        <div class="wealth-audit-box">
          <div class="wealth-audit-title">VERIFIED BENCHMARKS, SOURCES &amp; ASSUMPTIONS</div>
          ${staleNote}
          <div class="wealth-audit-grid">
            <div><span>Comparison Window</span><strong>Jan ${esc(latestResult.baseYear)} &rarr; ${syncedTxt}</strong></div>
            <div><span>Reconciled FX Spot</span><strong>1 USD = ${fxSpotStr} ${esc(state.currency)} ${latestResult.isFallbackFx ? '(Fallback)' : '(Telemetry)'}</strong></div>
            <div><span>Inflation Data</span><strong>${esc(latestResult.cpiSource)} (${latestResult.cpiIsLiveYoY ? 'Live FRED YoY' : 'Historical Ref'})</strong></div>
            <div><span>Price Feeds</span><strong>Yahoo Finance FX/Equities/Gold &bull; CoinGecko</strong></div>
            <div><span>Currency Basis</span><strong>All global benchmarks FX-adjusted to ${esc(state.currency)}</strong></div>
            <div><span>Calculation Mode</span><strong>${isSalary ? 'Recurring pay vs CPI + lump-sum opportunity cost' : 'Jan ' + esc(latestResult.baseYear) + ' lump-sum total price multiple'}</strong></div>
          </div>
          <div class="wealth-disclaimer-note">
            Informational comparison built from live market telemetry—not personal financial, tax, or investment advice.
          </div>
        </div>
      `;
    }

    drawRealWealthCanvas(wealthCanvas, latestResult, state.hideExactAmounts);
  }

  function buildWealthShareText() {
    if (!latestResult) return '';
    const line1 = `My TRINITY9 ${latestResult.mode === 'salary' ? 'Salary' : 'Portfolio'} Purchasing Power Check (${latestResult.currency} · since Jan ${latestResult.baseYear}):`;
    const line2 = `• Nominal growth: ${fmtPct(latestResult.growthPct)}`;
    const line3 = `• vs Household Inflation (${latestResult.cpiLabel}): ${fmtPct(latestResult.cpiRealDeltaPct)}`;
    const line4 = `• vs 24K Gold: ${fmtPct(latestResult.goldPowerDeltaPct)}`;
    return `${line1}\n${line2}\n${line3}\n${line4}\n\nCheck yours (exact amounts private): https://www.trinity9.online/wealth.html`;
  }

  function downloadCanvas(canvasEl, filename) {
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvasEl.toDataURL('image/png');
    link.click();
    showToast?.(`Downloaded ${filename}`);
  }

  // Event bindings
  container.querySelectorAll('.wealth-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.mode === 'portfolio' ? 'portfolio' : 'salary';
      if (state.mode === nextMode) return;
      state.mode = nextMode;
      container.querySelectorAll('.wealth-mode-btn').forEach(b => {
        const active = b.dataset.mode === nextMode;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderPresets();
      updateWealthView();
    });
  });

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
    downloadCanvas(wealthCanvas, `trinity9-real-wealth-${state.mode}-${state.currency.toLowerCase()}-${state.year}.png`);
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

  renderPresets();
  updateWealthView();
}
