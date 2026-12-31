/**
 * TRINITY9 Global Cross-Border FX & Hidden Bank-Fee Engine
 * Pure, testable calculations and corridor recommendations with transparent assumptions.
 */

export const FX_CURRENCY_META = {
  USD: { name: 'US Dollar', symbol: '$', flag: 'US', decimals: 2 },
  INR: { name: 'Indian Rupee', symbol: '₹', flag: 'IN', decimals: 2 },
  EUR: { name: 'Euro', symbol: '€', flag: 'EU', decimals: 2 },
  GBP: { name: 'British Pound', symbol: '£', flag: 'GB', decimals: 2 },
  AED: { name: 'UAE Dirham', symbol: 'AED ', flag: 'AE', decimals: 2 },
  SGD: { name: 'Singapore Dollar', symbol: 'S$', flag: 'SG', decimals: 2 },
  AUD: { name: 'Australian Dollar', symbol: 'A$', flag: 'AU', decimals: 2 },
  CAD: { name: 'Canadian Dollar', symbol: 'C$', flag: 'CA', decimals: 2 },
  JPY: { name: 'Japanese Yen', symbol: '¥', flag: 'JP', decimals: 0 },
  CHF: { name: 'Swiss Franc', symbol: 'CHF ', flag: 'CH', decimals: 2 },
  SAR: { name: 'Saudi Riyal', symbol: 'SAR ', flag: 'SA', decimals: 2 },
  PHP: { name: 'Philippine Peso', symbol: '₱', flag: 'PH', decimals: 2 },
  MYR: { name: 'Malaysian Ringgit', symbol: 'RM ', flag: 'MY', decimals: 2 },
  HKD: { name: 'Hong Kong Dollar', symbol: 'HK$', flag: 'HK', decimals: 2 },
  NZD: { name: 'New Zealand Dollar', symbol: 'NZ$', flag: 'NZ', decimals: 2 },
  THB: { name: 'Thai Baht', symbol: '฿', flag: 'TH', decimals: 2 },
  MXN: { name: 'Mexican Peso', symbol: 'MX$', flag: 'MX', decimals: 2 },
  BRL: { name: 'Brazilian Real', symbol: 'R$', flag: 'BR', decimals: 2 },
  ZAR: { name: 'South African Rand', symbol: 'R ', flag: 'ZA', decimals: 2 },
  KRW: { name: 'South Korean Won', symbol: '₩', flag: 'KR', decimals: 0 }
};

export const FX_PRESETS = [
  { label: 'Remote USD -> INR', from: 'USD', to: 'INR', amount: 3000, rateOffsetPct: -3.5, upfrontFee: 25, note: 'Typical bank/PayPal freelance wire' },
  { label: 'Dubai AED -> INR', from: 'AED', to: 'INR', amount: 5000, rateOffsetPct: -2.8, upfrontFee: 25, note: 'UAE exchange / bank app transfer' },
  { label: 'UK GBP -> EUR', from: 'GBP', to: 'EUR', amount: 2500, rateOffsetPct: -3.2, upfrontFee: 15, note: 'High-street bank cross-border wire' },
  { label: 'US USD -> EUR', from: 'USD', to: 'EUR', amount: 5000, rateOffsetPct: -3.1, upfrontFee: 30, note: 'US bank SWIFT outgoing wire' },
  { label: 'SG SGD -> USD', from: 'SGD', to: 'USD', amount: 4000, rateOffsetPct: -2.6, upfrontFee: 20, note: 'Cross-border SaaS / vendor invoice' }
];

export function formatFxMoney(value, code = 'USD') {
  const cfg = FX_CURRENCY_META[code] || { symbol: `${code} `, decimals: 2 };
  const num = Number(value);
  if (!Number.isFinite(num)) return `${cfg.symbol}0`;
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  const dec = abs >= 1000 && cfg.decimals === 2 && code === 'INR' ? 0 : cfg.decimals;
  if (code === 'INR') {
    return `${sign}₹${abs.toLocaleString('en-IN', { maximumFractionDigits: dec })}`;
  }
  return `${sign}${cfg.symbol}${abs.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
}

export function formatExchangeRate(rate, toCode = 'INR') {
  const n = Number(rate);
  if (!Number.isFinite(n) || n <= 0) return '--';
  if (n >= 100) return n.toFixed(2);
  if (n >= 10 || toCode === 'INR') return n.toFixed(4);
  return n.toFixed(4);
}

/**
 * Compute live cross rate: how many units of `toCode` equal 1 unit of `fromCode`.
 */
export function getCrossRate(fxPerUsd, fromCode, toCode) {
  if (!fxPerUsd || typeof fxPerUsd !== 'object') return null;
  if (fromCode === toCode) return 1;
  const fromUsd = Number(fxPerUsd[fromCode]);
  const toUsd = Number(fxPerUsd[toCode]);
  if (!Number.isFinite(fromUsd) || fromUsd <= 0 || !Number.isFinite(toUsd) || toUsd <= 0) return null;
  return toUsd / fromUsd;
}

/**
 * Classify markup tier cleanly for visual Reality Meter.
 */
export function getMarkupTier(markupPct) {
  const pct = Number(markupPct);
  if (!Number.isFinite(pct) || pct <= 0.5) {
    return { id: 'great', label: 'Good Rate (<0.5%)', pos: true };
  }
  if (pct <= 1.5) {
    return { id: 'fair', label: 'Moderate Fee (0.5%–1.5%)', pos: false };
  }
  return { id: 'high', label: 'High Hidden Fee (>1.5%)', pos: false };
}

/**
 * Evaluate hidden FX spread + upfront transfer fee against live mid-market spot.
 */
export function computeTransferCheck({
  amount,
  fromCode,
  toCode,
  inputMode = 'rate',
  quotedRate,
  quotedReceive,
  upfrontFee = 0,
  fxPerUsd
}) {
  if (!fromCode || !toCode || fromCode === toCode) {
    return { valid: false, reason: 'Select two different currencies to compare an exchange spread.' };
  }

  const sendAmt = Number(amount);
  if (!Number.isFinite(sendAmt) || sendAmt <= 0) {
    return { valid: false, reason: 'Enter a transfer amount greater than 0.' };
  }

  const feeFrom = Math.max(0, Number(upfrontFee) || 0);
  const midMarketRate = getCrossRate(fxPerUsd, fromCode, toCode);
  if (!midMarketRate) {
    return { valid: false, reason: 'Live mid-market FX rate unavailable for this currency pair.' };
  }

  const midMarketReceive = sendAmt * midMarketRate;
  let actualReceive = 0;
  let usedRate = midMarketRate;
  let wireFeeTo = 0;
  let rateSpreadTo = 0;

  if (inputMode === 'receive') {
    const netRec = Number(quotedReceive);
    if (!Number.isFinite(netRec) || netRec < 0) {
      return { valid: false, reason: 'Enter a valid non-negative payout amount received.' };
    }
    actualReceive = netRec;
    usedRate = actualReceive / sendAmt;
    rateSpreadTo = Math.max(0, midMarketReceive - actualReceive);
  } else {
    const offeredRate = Number(quotedRate);
    if (!Number.isFinite(offeredRate) || offeredRate <= 0) {
      return { valid: false, reason: 'Enter an offered exchange rate greater than 0.' };
    }
    if (feeFrom >= sendAmt) {
      return {
        valid: false,
        reason: `Upfront fee (${formatFxMoney(feeFrom, fromCode)}) meets or exceeds transfer amount (${formatFxMoney(sendAmt, fromCode)}).`
      };
    }
    usedRate = offeredRate;
    const netSend = sendAmt - feeFrom;
    actualReceive = netSend * offeredRate;
    wireFeeTo = feeFrom * midMarketRate;
    rateSpreadTo = netSend * (midMarketRate - offeredRate);
  }

  const effectiveRate = sendAmt > 0 ? actualReceive / sendAmt : 0;
  const hiddenCostTo = midMarketReceive - actualReceive;
  const hiddenCostFrom = midMarketRate > 0 ? hiddenCostTo / midMarketRate : 0;
  const hiddenCostUsd = Number(fxPerUsd?.[toCode]) > 0 ? hiddenCostTo / Number(fxPerUsd[toCode]) : null;
  const sendUsd = Number(fxPerUsd?.[fromCode]) > 0 ? sendAmt / Number(fxPerUsd[fromCode]) : null;
  const markupPct = midMarketReceive > 0 ? (hiddenCostTo / midMarketReceive) * 100 : 0;

  const positiveSpread = Math.max(0, rateSpreadTo);
  const positiveFee = Math.max(0, wireFeeTo);
  const totalComponentCost = positiveSpread + positiveFee;
  const spreadSharePct = totalComponentCost > 0 ? (positiveSpread / totalComponentCost) * 100 : 100;
  const feeSharePct = totalComponentCost > 0 ? (positiveFee / totalComponentCost) * 100 : 0;

  return {
    valid: true,
    amount: sendAmt,
    fromCode,
    toCode,
    inputMode,
    upfrontFeeFrom: inputMode === 'rate' ? feeFrom : 0,
    midMarketRate,
    inverseMidRate: 1 / midMarketRate,
    midMarketReceive,
    actualReceive,
    effectiveRate,
    hiddenCostTo,
    hiddenCostFrom,
    hiddenCostUsd,
    sendUsd,
    markupPct,
    rateSpreadTo,
    wireFeeTo,
    spreadSharePct,
    feeSharePct,
    tier: getMarkupTier(markupPct),
    annual12xTo: hiddenCostTo * 12,
    annual12xFrom: hiddenCostFrom * 12
  };
}

/**
 * Evaluate annual foreign transaction markup on international card/SaaS/travel spending.
 */
export function computeCardSpendCheck({ spendAmount, currencyCode, cardFeePct = 3.5, spendCadence = 'monthly', fxPerUsd }) {
  const amt = Math.max(0, Number(spendAmount) || 0);
  const feePct = Math.max(0, Math.min(15, Number(cardFeePct) || 0));
  const annualSpend = spendCadence === 'yearly' ? amt : amt * 12;
  const annualFeeLoss = annualSpend * (feePct / 100);
  const monthlyFeeLoss = annualFeeLoss / 12;
  const perUsd = Number(fxPerUsd?.[currencyCode]);
  const annualLossUsd = Number.isFinite(perUsd) && perUsd > 0 ? annualFeeLoss / perUsd : null;

  return {
    valid: amt > 0,
    currencyCode,
    spendCadence,
    spendAmount: amt,
    cardFeePct: feePct,
    annualSpend,
    annualFeeLoss,
    monthlyFeeLoss,
    annualLossUsd
  };
}

/**
 * Suggest practical lower-cost transfer / negotiation actions based on corridor & estimated savings.
 */
export function getRecommendedFixes({ fromCode, toCode, sendUsd = 0, midMarketReceive = 0, actualReceive = 0, midMarketRate = 0 }) {
  const fixes = [];
  const estSavings = (typicalPct, flatUsd = 0) => {
    if (!midMarketReceive || midMarketReceive <= 0) return null;
    const flatInTo = flatUsd > 0 && sendUsd > 0 ? (flatUsd / sendUsd) * midMarketReceive : 0;
    const estReceive = Math.max(0, midMarketReceive * (1 - typicalPct) - flatInTo);
    const gainVsBank = estReceive - actualReceive;
    return {
      estReceive,
      gainVsBank,
      hasGain: gainVsBank > (midMarketRate || 1)
    };
  };

  if (toCode === 'INR' && ['USD', 'EUR', 'GBP', 'AED', 'AUD', 'SGD', 'CAD'].includes(fromCode)) {
    fixes.push({
      id: 'skydo',
      name: 'Skydo (Freelancers & Agencies)',
      fit: 'Best for getting paid into India',
      howItSaves: 'Gives you the real exchange rate with zero hidden markup, one flat fee, and automatic tax proof PDFs (FIRA).',
      typicalFeeNote: 'Flat ~US$19–$29 fee (check live fee before signing up).',
      estimate: estSavings(0, (sendUsd || 0) > 2000 ? 29 : 19),
      url: 'https://www.skydo.com/'
    });
  }

  fixes.push({
    id: 'wise',
    name: 'Wise',
    fit: 'Simple global benchmark',
    howItSaves: 'Uses the real exchange rate (same as Google/bank-to-bank) and shows its small fee upfront.',
    typicalFeeNote: 'Usually ~0.45%–0.65% on major currencies; confirm live checkout price.',
    estimate: estSavings(0.0055, 0),
    url: 'https://wise.com/'
  });

  if (['USD', 'EUR', 'GBP', 'AUD', 'SGD', 'CAD'].includes(fromCode)) {
    fixes.push({
      id: 'revolut',
      name: 'Revolut',
      fit: 'Great for UK, Europe, US, SG & travelers',
      howItSaves: 'Lets you exchange currencies on weekdays near the real rate inside their multi-currency app and card.',
      typicalFeeNote: '0%–0.5% on weekdays depending on plan (small weekend fee applies).',
      estimate: estSavings(0.004, 0),
      url: 'https://www.revolut.com/'
    });
  }

  if (toCode === 'INR' || toCode === 'PHP' || toCode === 'MXN' || toCode === 'BRL') {
    fixes.push({
      id: 'remitly',
      name: 'Remitly',
      fit: 'Popular for sending money home to family',
      howItSaves: 'Sends straight to bank accounts or UPI/local wallets. Just compare their offered rate against the real rate above.',
      typicalFeeNote: 'Check both first-time promo rates and regular transfer rates.',
      estimate: estSavings(0.009, 0),
      url: 'https://www.remitly.com/'
    });
  }

  if ((sendUsd || 0) >= 2000 || ['USD', 'EUR', 'GBP', 'SGD', 'AUD', 'HKD'].includes(fromCode)) {
    fixes.push({
      id: 'airwallex',
      name: 'Airwallex (Businesses & Teams)',
      fit: 'Built for companies & global agencies',
      howItSaves: 'Hold and pay in multiple currencies directly without your bank forcing expensive conversions every time.',
      typicalFeeNote: 'Typically ~0.5%–1.0% total fee for business accounts.',
      estimate: estSavings(0.007, 0),
      url: 'https://www.airwallex.com/'
    });
  }

  return fixes;
}

/**
 * Pick a sensible initial FX corridor from browser timezone/locale without network calls or tracking.
 */
export function detectRegionalFxDefault(timeZone = '', locale = '') {
  const tz = String(timeZone || '').trim();
  const loc = String(locale || '').trim();

  const regions = [
    {
      match: () => /^asia\/(kolkata|calcutta)/i.test(tz) || /-IN\b/i.test(loc),
      fromCode: 'USD',
      toCode: 'INR',
      amount: 3000,
      upfrontFee: 25,
      rateOffsetPct: -3.5,
      cardCurrency: 'USD',
      cardSpend: 1200
    },
    {
      match: () => /^asia\/dubai/i.test(tz) || /-AE\b/i.test(loc),
      fromCode: 'AED',
      toCode: 'USD',
      amount: 10000,
      upfrontFee: 25,
      rateOffsetPct: -2.8,
      cardCurrency: 'USD',
      cardSpend: 1200
    },
    {
      match: () => /^europe\/london/i.test(tz) || /-GB\b/i.test(loc),
      fromCode: 'GBP',
      toCode: 'EUR',
      amount: 2500,
      upfrontFee: 15,
      rateOffsetPct: -3.2,
      cardCurrency: 'EUR',
      cardSpend: 1200
    },
    {
      match: () => /^asia\/singapore/i.test(tz) || /-SG\b/i.test(loc),
      fromCode: 'SGD',
      toCode: 'USD',
      amount: 4000,
      upfrontFee: 20,
      rateOffsetPct: -2.6,
      cardCurrency: 'USD',
      cardSpend: 1200
    },
    {
      match: () => /^australia\//i.test(tz) || /-AU\b/i.test(loc),
      fromCode: 'AUD',
      toCode: 'USD',
      amount: 4000,
      upfrontFee: 20,
      rateOffsetPct: -3.0,
      cardCurrency: 'USD',
      cardSpend: 1200
    },
    {
      match: () => /^america\/(toronto|vancouver|montreal|edmonton|winnipeg|halifax)/i.test(tz) || /-CA\b/i.test(loc),
      fromCode: 'CAD',
      toCode: 'USD',
      amount: 4000,
      upfrontFee: 20,
      rateOffsetPct: -3.0,
      cardCurrency: 'USD',
      cardSpend: 1200
    },
    {
      match: () => (/^europe\//i.test(tz) && !/^europe\/(london|moscow|istanbul|kiev|kyiv|minsk)/i.test(tz)) || /-(DE|FR|ES|IT|NL|BE|AT|IE|PT|FI|GR)\b/i.test(loc),
      fromCode: 'EUR',
      toCode: 'USD',
      amount: 3000,
      upfrontFee: 20,
      rateOffsetPct: -3.1,
      cardCurrency: 'USD',
      cardSpend: 1200
    }
  ];

  for (const r of regions) {
    if (r.match()) {
      const { match: _m, ...cfg } = r;
      return cfg;
    }
  }

  return {
    fromCode: 'USD',
    toCode: 'EUR',
    amount: 3000,
    upfrontFee: 25,
    rateOffsetPct: -3.1,
    cardCurrency: 'EUR',
    cardSpend: 1200
  };
}
