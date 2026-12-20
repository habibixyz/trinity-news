import { refreshTelemetry, readCachedTelemetry } from '../scripts/telemetryUpdater.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const force = String(req.query?.force || '') === '1';
  res.setHeader('Cache-Control', force ? 'no-cache' : 'public, max-age=120, s-maxage=300, stale-while-revalidate=600');

  try {
    const data = await refreshTelemetry({ force, maxAgeMs: 300_000 });
    return res.status(200).json(data);
  } catch (err) {
    const fallback = readCachedTelemetry();
    if (fallback) return res.status(200).json(fallback);
    return res.status(500).json({ error: err.message || 'Telemetry unavailable' });
  }
}
