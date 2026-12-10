import { refreshTelemetry, readCachedTelemetry } from '../scripts/telemetryUpdater.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');

  try {
    const force = String(req.query?.force || '') === '1';
    const data = await refreshTelemetry({ force, maxAgeMs: 60_000 });
    return res.status(200).json(data);
  } catch (err) {
    const fallback = readCachedTelemetry();
    if (fallback) return res.status(200).json(fallback);
    return res.status(500).json({ error: err.message || 'Telemetry unavailable' });
  }
}
