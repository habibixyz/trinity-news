import { readCachedTelemetry, refreshTelemetry } from '../scripts/telemetryUpdater.js';
import { CURRENCY_CONFIG, computeRealWealth, fmtMoney } from '../js/wealthCore.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('Access-Control-Allow-Origin', '*');

  try {
    const q = req.query || {};
    const currency = String(q.currency || 'INR').toUpperCase();
    const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR;
    const amount = q.amount !== undefined ? Number(q.amount) : cfg.defaultAmt;
    const year = String(q.year || '2022');
    const growthPct = q.growthPct !== undefined ? Number(q.growthPct) : 25;

    let telemetry = readCachedTelemetry();
    if (!telemetry) {
      telemetry = await refreshTelemetry({ force: false, maxAgeMs: 300_000 });
    }

    const result = computeRealWealth({ amount, year, growthPct, currency: cfg.code, telemetry });
    return res.status(200).json({
      source: 'TRINITY9 Real Wealth Engine',
      url: 'https://www.trinity9.online/#/wealth',
      telemetryUpdatedAt: telemetry?.updatedAt || null,
      input: {
        amount: result.baseNominal,
        currency: result.currency,
        baseYear: result.baseYear,
        nominalGrowthPct: result.growthPct
      },
      summary: {
        verdict: result.verdict,
        todayNominalFormatted: fmtMoney(result.todayNominal, result.currency),
        goldPowerDeltaPct: Number(result.goldPowerDeltaPct.toFixed(2)),
        goldGramsThen: Number(result.goldGramsThen.toFixed(2)),
        goldGramsNow: Number(result.goldGramsNow.toFixed(2)),
        neededForGoldParityFormatted: fmtMoney(result.neededForGoldParity, result.currency),
        usdDeltaPct: Number(result.usdDeltaPct.toFixed(2)),
        fxRateLocalPerUsd: result.curLocalPerUsd
      },
      benchmarksCompared: result.assets.map(a => ({
        id: a.id,
        label: a.label,
        valueFormatted: fmtMoney(a.value, result.currency),
        returnPct: Number(a.pct.toFixed(2))
      }))
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to compute real wealth comparison' });
  }
}
