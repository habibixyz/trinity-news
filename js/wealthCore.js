/**
 * TRINITY9 — Pure Real Wealth Computation Core (Browser + Node/Vercel Serverless Shared)
 */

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

export const FALLBACK_FX_PER_USD = {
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

// Annual consumer inflation reference series (%) blended with live FRED YoY telemetry for the current year
export const CPI_PROFILE = {
  INR: {
    label: 'India CPI',
    avgRate: 5.5,
    source: 'MOSPI / FRED India CPI',
    byYear: { 2000: 4.0, 2001: 3.8, 2002: 4.3, 2003: 3.8, 2004: 3.8, 2005: 4.2, 2006: 5.8, 2007: 6.4, 2008: 8.3, 2009: 10.9, 2010: 12.0, 2011: 8.9, 2012: 9.3, 2013: 10.9, 2014: 6.4, 2015: 4.9, 2016: 4.9, 2017: 3.3, 2018: 3.9, 2019: 3.7, 2020: 6.6, 2021: 5.1, 2022: 6.7, 2023: 5.7, 2024: 5.0, 2025: 4.2, 2026: 3.5 }
  },
  USD: {
    label: 'US CPI / PCE',
    avgRate: 2.8,
    source: 'BLS / FRED US Core PCE',
    byYear: { 2000: 3.4, 2001: 2.8, 2002: 1.6, 2003: 2.3, 2004: 2.7, 2005: 3.4, 2006: 3.2, 2007: 2.9, 2008: 3.8, 2009: -0.4, 2010: 1.6, 2011: 3.2, 2012: 2.1, 2013: 1.5, 2014: 1.6, 2015: 0.1, 2016: 1.3, 2017: 2.1, 2018: 2.4, 2019: 1.8, 2020: 1.2, 2021: 4.7, 2022: 8.0, 2023: 4.1, 2024: 2.9, 2025: 2.8, 2026: 3.0 }
  },
  EUR: {
    label: 'Eurozone HICP',
    avgRate: 2.4,
    source: 'Eurostat / ECB HICP',
    byYear: { 2000: 2.1, 2001: 2.4, 2002: 2.3, 2003: 2.1, 2004: 2.1, 2005: 2.2, 2006: 2.2, 2007: 2.1, 2008: 3.3, 2009: 0.3, 2010: 1.6, 2011: 2.7, 2012: 2.5, 2013: 1.4, 2014: 0.4, 2015: 0.2, 2016: 0.2, 2017: 1.5, 2018: 1.8, 2019: 1.2, 2020: 0.3, 2021: 2.6, 2022: 8.4, 2023: 5.4, 2024: 2.4, 2025: 2.3, 2026: 2.5 }
  },
  GBP: {
    label: 'UK CPI',
    avgRate: 2.9,
    source: 'ONS / FRED UK CPI',
    byYear: { 2000: 0.8, 2001: 1.2, 2002: 1.3, 2003: 1.4, 2004: 1.3, 2005: 2.1, 2006: 2.3, 2007: 2.3, 2008: 3.6, 2009: 2.2, 2010: 3.3, 2011: 4.5, 2012: 2.8, 2013: 2.6, 2014: 1.5, 2015: 0.0, 2016: 0.7, 2017: 2.7, 2018: 2.5, 2019: 1.8, 2020: 0.9, 2021: 2.6, 2022: 9.1, 2023: 7.3, 2024: 2.5, 2025: 2.8, 2026: 3.1 }
  },
  AED: {
    label: 'UAE CPI',
    avgRate: 2.3,
    source: 'FCSC UAE / US-Pegged Basket',
    byYear: { 2018: 3.1, 2019: -1.9, 2020: -2.1, 2021: 0.2, 2022: 4.8, 2023: 3.1, 2024: 2.2, 2025: 2.3, 2026: 2.4 }
  },
  SGD: {
    label: 'Singapore CPI',
    avgRate: 2.2,
    source: 'MAS / SingStat CPI',
    byYear: { 2018: 0.4, 2019: 0.6, 2020: -0.2, 2021: 2.3, 2022: 6.1, 2023: 4.8, 2024: 2.4, 2025: 2.2, 2026: 2.2 }
  },
  JPY: {
    label: 'Japan CPI',
    avgRate: 1.1,
    source: 'Statistics Bureau of Japan CPI',
    byYear: { 2018: 1.0, 2019: 0.5, 2020: 0.0, 2021: -0.2, 2022: 2.5, 2023: 3.3, 2024: 2.7, 2025: 2.4, 2026: 2.1 }
  },
  AUD: {
    label: 'Australia CPI',
    avgRate: 2.9,
    source: 'ABS Australia CPI',
    byYear: { 2018: 1.9, 2019: 1.6, 2020: 0.8, 2021: 2.9, 2022: 6.6, 2023: 5.6, 2024: 3.2, 2025: 2.7, 2026: 2.6 }
  },
  CAD: {
    label: 'Canada CPI',
    avgRate: 2.6,
    source: 'Statistics Canada CPI',
    byYear: { 2018: 2.3, 2019: 1.9, 2020: 0.7, 2021: 3.4, 2022: 6.8, 2023: 3.9, 2024: 2.4, 2025: 2.3, 2026: 2.4 }
  }
};

function computeCpiCumulative(currency, baseYearNum, curYearNum, telemetry) {
  const prof = CPI_PROFILE[currency] || CPI_PROFILE.USD;
  const wbCur = telemetry?.wealthBenchmarks?.current || {};
  const banks = Array.isArray(telemetry?.centralBanks) ? telemetry.centralBanks : [];
  const parseBankRate = (id) => {
    const b = banks.find(x => x.id === id);
    const m = String(b?.inflationRate || '').match(/(-?\d+(?:\.\d+)?)\s*%/);
    return m ? Number(m[1]) : null;
  };
  let liveYoY = null;
  if (currency === 'INR') liveYoY = wbCur.indiaCpiYoY ?? parseBankRate('rbi');
  else if (currency === 'USD' || currency === 'AED') liveYoY = wbCur.usPceYoY ?? parseBankRate('fed');
  else if (currency === 'EUR') liveYoY = parseBankRate('ecb');
  else if (currency === 'GBP') liveYoY = parseBankRate('boe');

  let mult = 1;
  const span = Math.max(1, curYearNum - baseYearNum);
  for (let y = baseYearNum; y < curYearNum; y++) {
    const isLatest = (y === curYearNum - 1);
    let yrRate = (isLatest && Number.isFinite(liveYoY))
      ? liveYoY
      : (prof.byYear?.[y] ?? prof.avgRate);
    mult *= (1 + (yrRate / 100));
  }
  if (curYearNum === baseYearNum) {
    const r = Number.isFinite(liveYoY) ? liveYoY : prof.avgRate;
    mult = 1 + (r / 100) * 0.5;
  }
  const cumPct = (mult - 1) * 100;
  return {
    mult,
    cumPct,
    label: prof.label,
    source: prof.source,
    latestYoY: Number.isFinite(liveYoY) ? liveYoY : (prof.byYear?.[curYearNum] ?? prof.avgRate),
    annualizedPct: span > 0 ? (Math.pow(mult, 1 / span) - 1) * 100 : prof.avgRate,
    isLiveYoY: Number.isFinite(liveYoY)
  };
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

export function fmtPct(val, showSign = true) {
  if (!Number.isFinite(val)) return '--';
  const sign = showSign && val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}%`;
}

export function computeRealWealth({ amount, year, growthPct, currency, telemetry, mode = 'portfolio' }) {
  const safeMode = mode === 'salary' ? 'salary' : 'portfolio';
  const code = CURRENCY_CONFIG[currency] ? currency : 'INR';
  const cfg = CURRENCY_CONFIG[code];
  const wb = telemetry?.wealthBenchmarks;
  const hist = wb?.history || {};
  const cur = wb?.current || {};

  const availYears = Object.keys(hist)
    .filter(y => Number(y) >= 2000 && Number.isFinite(hist[y]?.goldUsdOz) && Number.isFinite(hist[y]?.sp500))
    .sort();
  const baseYear = hist[year] ? String(year) : (availYears.includes('2022') ? '2022' : availYears[0] || '2022');
  const base = hist[baseYear] || {};

  const safeAmount = Math.max(code === 'JPY' ? 1000 : 100, Number(amount) || cfg.defaultAmt);
  const safeGrowth = Number.isFinite(Number(growthPct)) ? Number(growthPct) : 0;

  const baseNominal = safeAmount;
  const todayNominal = baseNominal * (1 + safeGrowth / 100);

  // Reconcile canonical spot USD/INR first so topbar ticker & calculator match 1:1
  const curUsdInr = telemetry?.macro?.usdInr || cur.fxPerUsd?.INR || cur.usdInr || FALLBACK_FX_PER_USD.INR;
  const baseUsdInr = base.fxPerUsd?.INR || base.usdInr || 75.0;

  const curLocalPerUsd = code === 'INR'
    ? curUsdInr
    : (cur.fxPerUsd?.[code] || FALLBACK_FX_PER_USD[code] || 1);
  const baseLocalPerUsd = code === 'INR'
    ? baseUsdInr
    : (base.fxPerUsd?.[code] || (code === 'AED' ? 3.6725 : curLocalPerUsd));
  const isFallbackFx = code === 'INR'
    ? !(telemetry?.macro?.usdInr || cur.fxPerUsd?.INR || cur.usdInr)
    : !cur.fxPerUsd?.[code];

  const curGoldUsdOz = telemetry?.macro?.gold?.price || cur.goldUsdOz || 3800;
  const baseGoldUsdOz = base.goldUsdOz || 1800;

  const curGoldPerGram = (curGoldUsdOz / 31.1035) * curLocalPerUsd;
  const baseGoldPerGram = (baseGoldUsdOz / 31.1035) * baseLocalPerUsd;

  const goldGramsThen = baseGoldPerGram > 0 ? baseNominal / baseGoldPerGram : 0;
  const goldGramsNow = curGoldPerGram > 0 ? todayNominal / curGoldPerGram : 0;
  const goldPowerDeltaPct = goldGramsThen > 0 ? ((goldGramsNow - goldGramsThen) / goldGramsThen) * 100 : 0;

  const neededForGoldParity = goldGramsThen * curGoldPerGram;
  const shortfallOrSurplus = todayNominal - neededForGoldParity;

  const usdThen = baseLocalPerUsd > 0 ? (baseNominal / baseLocalPerUsd) : baseNominal;
  const usdNow = curLocalPerUsd > 0 ? (todayNominal / curLocalPerUsd) : todayNominal;
  const usdDeltaPct = usdThen > 0 ? ((usdNow - usdThen) / usdThen) * 100 : 0;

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

  const curYearNum = new Date().getFullYear();
  const cpiInfo = computeCpiCumulative(code, Number(baseYear) || 2022, curYearNum, telemetry);
  const cpiMult = cpiInfo.mult;
  const cpiEquivalentNeeded = baseNominal * cpiMult;
  const cpiRealDeltaPct = cpiMult > 0 ? ((userMult / cpiMult) - 1) * 100 : safeGrowth;
  const cpiShortfallOrSurplus = todayNominal - cpiEquivalentNeeded;

  const modeNoun = safeMode === 'salary' ? 'salary' : 'savings/portfolio';
  const assets = [
    { id: 'user', label: `Your ${safeMode === 'salary' ? 'Salary' : 'Portfolio'} (${fmtPct(safeGrowth)})`, value: baseNominal * userMult, pct: (userMult - 1) * 100, isUser: true, accent: '#1d9bf0' },
    { id: 'cpi', label: `${cpiInfo.label} Parity (Everyday Costs)`, value: cpiEquivalentNeeded, pct: cpiInfo.cumPct, isCpi: true, accent: '#a855f7' },
    { id: 'gold', label: '24K Physical Gold', value: baseNominal * goldMult, pct: (goldMult - 1) * 100, accent: '#f59e0b' },
    indMult !== null ? { id: 'nifty', label: indLabel, value: baseNominal * indMult, pct: (indMult - 1) * 100, accent: '#00ba7c' } : null,
    { id: 'sp500', label: `S&P 500${adjLabel}`, value: baseNominal * spMult, pct: (spMult - 1) * 100, accent: '#06b6d4' },
    { id: 'nasdaq', label: `Nasdaq Composite${adjLabel}`, value: baseNominal * qqqMult, pct: (qqqMult - 1) * 100, accent: '#8b5cf6' },
    btcMult !== null ? { id: 'btc', label: `Bitcoin (BTC)${adjLabel}`, value: baseNominal * btcMult, pct: (btcMult - 1) * 100, accent: '#f97316' } : null,
    { id: 'fd', label: cfg.safeLabel, value: baseNominal * cashMult, pct: (cashMult - 1) * 100, accent: '#64748b' }
  ].filter(Boolean).sort((a, b) => b.value - a.value);

  let verdict = 'BARELY KEEPING PACE WITH INFLATION';
  let verdictTone = 'neutral';
  if (cpiRealDeltaPct >= 2 && goldPowerDeltaPct >= 0) {
    verdict = 'BEATING BOTH CPI & GOLD';
    verdictTone = 'positive';
  } else if (cpiRealDeltaPct >= 2) {
    verdict = 'BEAT CPI INFLATION · TRAILED GOLD';
    verdictTone = 'neutral';
  } else if (cpiRealDeltaPct <= -3) {
    verdict = 'LOSING CPI PURCHASING POWER';
    verdictTone = 'negative';
  }

  const cpiWord = cpiRealDeltaPct >= 0
    ? `${fmtPct(cpiRealDeltaPct)} ahead of household inflation (${cpiInfo.label})`
    : `${fmtPct(cpiRealDeltaPct)} behind household inflation (${cpiInfo.label})`;
  const goldWord = goldPowerDeltaPct >= 0
    ? `gained ${fmtPct(goldPowerDeltaPct, false)} in 24K Gold weight`
    : `fell ${Math.abs(goldPowerDeltaPct).toFixed(1)}% measured in 24K Gold`;
  const plainSummary = `Your ${modeNoun} grew ${fmtPct(safeGrowth)} nominally since Jan ${baseYear}—putting you ${cpiWord}, while your purchasing power ${goldWord}.`;

  const updatedMs = telemetry?.updatedAt ? new Date(telemetry.updatedAt).getTime() : 0;
  const isTelemetryStale = !updatedMs || (Date.now() - updatedMs > 30 * 60_000);

  return {
    mode: safeMode,
    currency: code,
    currencySymbol: cfg.symbol,
    baseYear,
    availYears,
    baseNominal,
    todayNominal,
    growthPct: safeGrowth,
    cpiLabel: cpiInfo.label,
    cpiSource: cpiInfo.source,
    cpiLatestYoY: cpiInfo.latestYoY,
    cpiIsLiveYoY: cpiInfo.isLiveYoY,
    cpiCumInflationPct: cpiInfo.cumPct,
    cpiEquivalentNeeded,
    cpiRealDeltaPct,
    cpiShortfallOrSurplus,
    goldGramsThen,
    goldGramsNow,
    goldPowerDeltaPct,
    neededForGoldParity,
    shortfallOrSurplus,
    usdThen,
    usdNow,
    usdDeltaPct,
    curGoldPerGram,
    curGoldUsdOz,
    curUsdInr,
    curLocalPerUsd,
    baseLocalPerUsd,
    fxDeltaPct: baseLocalPerUsd > 0 ? ((curLocalPerUsd - baseLocalPerUsd) / baseLocalPerUsd) * 100 : 0,
    isFallbackFx,
    telemetryUpdatedAt: telemetry?.updatedAt || null,
    historyUpdatedAt: wb?.historyUpdatedAt || null,
    isTelemetryStale,
    plainSummary,
    assets,
    verdict,
    verdictTone
  };
}
