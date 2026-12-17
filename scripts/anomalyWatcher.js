import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ANOMALIES_FILE = path.join(ROOT_DIR, 'data', 'market-anomalies.json');
const MAX_ANOMALIES = 25;

function parseChgPct(item) {
  if (Number.isFinite(Number(item?.chgPct))) return Number(item.chgPct);
  if (Number.isFinite(Number(item?.changePct))) return Number(item.changePct);
  const raw = String(item?.change || item?.changeFormatted || '');
  const m = raw.match(/[+-]?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/**
 * Scan live telemetry across Top 100 Equities, World Indices, and Macro Commodities
 * for significant intraday price moves that warrant fast desk coverage or agent attention.
 */
export function detectMarketAnomalies(telemetry = {}, { equityThresholdPct = 4.0, macroThresholdPct = 1.5 } = {}) {
  const detectedAt = telemetry?.updatedAt || new Date().toISOString();
  const anomalies = [];
  const seen = new Set();

  const pushAnomaly = ({ symbol, name, assetClass, deskSlug, chgPct, priceFormatted, threshold, note }) => {
    if (!symbol || !Number.isFinite(chgPct) || Math.abs(chgPct) < threshold || seen.has(symbol)) return;
    seen.add(symbol);
    anomalies.push({
      symbol,
      name: name || symbol,
      assetClass,
      deskSlug,
      direction: chgPct >= 0 ? 'SURGE' : 'DROP',
      changePct: Number(chgPct.toFixed(2)),
      changeFormatted: `${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}%`,
      priceFormatted: priceFormatted || '--',
      severity: Math.abs(chgPct) >= threshold * 2 ? 'HIGH' : 'MODERATE',
      note: note || `${name || symbol} moved ${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}%`,
      detectedAt
    });
  };

  for (const eq of (telemetry?.top100Equities || telemetry?.usEquities || [])) {
    const chg = parseChgPct(eq);
    if (chg === null) continue;
    const isIndia = eq.symbol?.endsWith('.NS') || eq.exchange === 'NSE' || eq.exchange === 'BSE';
    pushAnomaly({
      symbol: eq.symbol,
      name: eq.name,
      assetClass: 'Equity',
      deskSlug: isIndia ? 'indian-markets' : 'stocks-and-equities',
      chgPct: chg,
      priceFormatted: eq.value || (eq.rawPrice ? `$${eq.rawPrice}` : '--'),
      threshold: equityThresholdPct,
      note: `${eq.name || eq.symbol} (${eq.exchange || 'Equity'}) moved ${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`
    });
  }

  for (const idx of (telemetry?.worldIndices || [])) {
    const chg = parseChgPct(idx);
    if (chg === null) continue;
    const isIndiaIdx = idx.symbol === '^BSESN' || idx.symbol === '^NSEI';
    pushAnomaly({
      symbol: idx.symbol,
      name: idx.name,
      assetClass: 'Index',
      deskSlug: isIndiaIdx ? 'indian-markets' : 'stocks-and-equities',
      chgPct: chg,
      priceFormatted: idx.priceFormatted || '--',
      threshold: macroThresholdPct,
      note: `${idx.name} benchmark swung ${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`
    });
  }

  const macro = telemetry?.macro || {};
  if (macro.gold && Number.isFinite(macro.gold.chgPct)) {
    pushAnomaly({
      symbol: 'GOLD',
      name: 'Spot / COMEX Gold',
      assetClass: 'Commodity',
      deskSlug: 'energy-and-commodities',
      chgPct: macro.gold.chgPct,
      priceFormatted: `$${Number(macro.gold.price).toLocaleString('en-US')}`,
      threshold: macroThresholdPct
    });
  }
  if (macro.oil && Number.isFinite(macro.oil.chgPct)) {
    pushAnomaly({
      symbol: 'WTI',
      name: 'WTI Crude Oil',
      assetClass: 'Commodity',
      deskSlug: 'energy-and-commodities',
      chgPct: macro.oil.chgPct,
      priceFormatted: `$${Number(macro.oil.price).toFixed(2)}`,
      threshold: macroThresholdPct * 1.5
    });
  }
  if (telemetry?.cryptoGlobal && Number.isFinite(telemetry.cryptoGlobal.marketCapChange24h)) {
    pushAnomaly({
      symbol: 'CRYPTO_TOTAL',
      name: 'Total Crypto Market Cap',
      assetClass: 'Crypto',
      deskSlug: 'crypto-and-digital-assets',
      chgPct: telemetry.cryptoGlobal.marketCapChange24h,
      priceFormatted: telemetry.cryptoGlobal.totalMarketCap || '--',
      threshold: equityThresholdPct
    });
  }

  anomalies.sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
  return {
    updatedAt: detectedAt,
    count: anomalies.length,
    anomalies: anomalies.slice(0, MAX_ANOMALIES)
  };
}

export function writeMarketAnomalies(snapshot, filePath = ANOMALIES_FILE) {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(snapshot, null, 2), 'utf8');
  } catch { }
  return snapshot;
}

export function readMarketAnomalies(filePath = ANOMALIES_FILE) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch { }
  return { updatedAt: null, count: 0, anomalies: [] };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  try {
    const telemetryPath = path.join(ROOT_DIR, 'data', 'live-telemetry.json');
    const telemetry = JSON.parse(fs.readFileSync(telemetryPath, 'utf8'));
    const snap = writeMarketAnomalies(detectMarketAnomalies(telemetry));
    console.log(`✅ Market anomalies refreshed (${snap.count} triggers active at ${snap.updatedAt}).`);
    for (const a of snap.anomalies.slice(0, 6)) {
      console.log(`  - [${a.severity}] ${a.symbol} (${a.name}): ${a.changeFormatted} @ ${a.priceFormatted}`);
    }
  } catch (err) {
    console.error('❌ Anomaly scan failed:', err.message);
    process.exit(1);
  }
}
