import { fetchLiveChartSeries } from '../scripts/telemetryUpdater.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');

  try {
    const symbol = String(req.query?.symbol || 'SENSEX');
    const tf = String(req.query?.tf || '1M');
    const data = await fetchLiveChartSeries(symbol, tf);
    return res.status(200).json(data);
  } catch (err) {
    return res.status(200).json({ symbol: req.query?.symbol || '', candles: [], error: err.message });
  }
}
