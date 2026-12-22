const ALLOWED_RSS_HOSTS = new Set([
  'www.cnbc.com',
  'search.cnbc.com',
  'feeds.content.dowjones.io',
  'techcrunch.com',
  'www.coindesk.com',
  'cointelegraph.com',
  'decrypt.co',
  'www.livemint.com',
  'economictimes.indiatimes.com',
  'www.thehindubusinessline.com',
  'feeds.bbci.co.uk',
  'feeds.reuters.com',
  'static.cricinfo.com'
]);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export async function fetchAllowedRssFeed(feedUrl) {
  let parsed;
  try {
    parsed = new URL(String(feedUrl || ''));
  } catch {
    throw new Error('Invalid RSS URL');
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_RSS_HOSTS.has(parsed.hostname)) {
    throw new Error(`Disallowed RSS host: ${parsed.hostname}`);
  }
  const res = await fetch(parsed.toString(), {
    signal: AbortSignal.timeout(6500),
    headers: {
      'User-Agent': UA,
      'Accept': 'application/rss+xml, application/xml, text/xml; q=0.9, */*; q=0.8'
    }
  });
  if (!res.ok) throw new Error(`Upstream RSS HTTP ${res.status}`);
  return res.text();
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');

  try {
    const feedUrl = String(req.query?.url || '');
    const xml = await fetchAllowedRssFeed(feedUrl);
    return res.status(200).send(xml);
  } catch (err) {
    return res.status(400).send(`<?xml version="1.0"?><error>${String(err.message || 'RSS fetch error')}</error>`);
  }
}
