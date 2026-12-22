import { fetchLiveChartSeries } from '../scripts/telemetryUpdater.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const symbol = String(req.query?.symbol || 'SENSEX');
  const tf = String(req.query?.tf || '1M').toUpperCase();
  const cacheHeader = tf === '1D'
    ? 'public, max-age=30, s-maxage=90, stale-while-revalidate=180'
    : 'public, max-age=60, s-maxage=300, stale-while-revalidate=600';
  res.setHeader('Cache-Control', cacheHeader);

  try {
    const data = await fetchLiveChartSeries(symbol, tf);
    return res.status(200).json(data);
  } catch (err) {
    return res.status(200).json({ symbol: req.query?.symbol || '', candles: [], error: err.message });
  }
}
