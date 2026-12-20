import { readCachedTelemetry, refreshTelemetry } from '../scripts/telemetryUpdater.js';
import { detectMarketAnomalies, readMarketAnomalies } from '../scripts/anomalyWatcher.js';

/**
 * Serverless GET handler for `/api/anomalies`.
 * Returns active intraday equity (>=4%) and macro/index (>=1.5%) moves with cached fallback.
 */
export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    let telemetry = readCachedTelemetry();
    if (!telemetry) {
      telemetry = await refreshTelemetry({ force: false, maxAgeMs: 300_000 }).catch(() => null);
    }

    const snap = telemetry ? detectMarketAnomalies(telemetry) : readMarketAnomalies();
    const q = req.query || {};
    const limitNum = Number(q.limit);
    const anomalies = (Number.isFinite(limitNum) && limitNum > 0)
      ? (snap.anomalies || []).slice(0, Math.min(25, Math.floor(limitNum)))
      : (snap.anomalies || []);

    return res.status(200).json({
      source: 'TRINITY9 Market Anomaly Watcher',
      url: 'https://www.trinity9.online/api/anomalies',
      updatedAt: snap.updatedAt || null,
      count: anomalies.length,
      totalActive: snap.count ?? anomalies.length,
      anomalies
    });
  } catch {
    const fallback = readMarketAnomalies();
    return res.status(200).json({
      source: 'TRINITY9 Market Anomaly Watcher (cached)',
      url: 'https://www.trinity9.online/api/anomalies',
      updatedAt: fallback.updatedAt || null,
      count: fallback.anomalies?.length || 0,
      totalActive: fallback.count ?? 0,
      anomalies: fallback.anomalies || []
    });
  }
}
