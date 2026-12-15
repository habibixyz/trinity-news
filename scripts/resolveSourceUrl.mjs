/**
 * Resolves headline / Google News RSS links into direct publisher article URLs
 * using Bing News RSS (which includes canonical `url=` query parameters without
 * triggering anti-bot interstitials).
 */

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'as', 'by', 'is', 'are',
  'was', 'were', 'be', 'been', 'with', 'from', 'that', 'this', 'its', 'it', 'over', 'into',
  'after', 'amid', 'new', 'how', 'why', 'what', 'who', 'can', 'will', 'more', 'most', 'says'
]);

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/&amp;|&apos;|&#39;|&quot;/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOP_WORDS.has(w));
}

function cleanText(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function unwrapBingLink(rawLink) {
  const cleaned = String(rawLink || '').replace(/&amp;/g, '&').trim();
  try {
    const u = new URL(cleaned);
    if (u.hostname.includes('bing.com') && u.searchParams.get('url')) {
      return u.searchParams.get('url');
    }
  } catch { }
  return cleaned;
}

function scoreTitleSimilarity(targetTitle, candidateTitle, preferredPublisher = '') {
  const tSet = new Set(tokenize(targetTitle));
  const cSet = new Set(tokenize(candidateTitle));
  if (!tSet.size || !cSet.size) return { score: 0, shared: 0 };

  let shared = 0;
  for (const t of tSet) {
    if (cSet.has(t)) shared++;
  }
  const containment = shared / Math.min(tSet.size, cSet.size);
  const jaccard = shared / (tSet.size + cSet.size - shared);
  let score = containment * 0.68 + jaccard * 0.32;

  if (preferredPublisher) {
    const pLow = preferredPublisher.toLowerCase();
    const cLow = candidateTitle.toLowerCase();
    if (pLow && cLow.includes(pLow)) score += 0.05;
  }
  return { score, shared };
}

export async function lookupDirectNewsSource(headline, { preferredPublisher = '', regionHint = '' } = {}) {
  const cleanQ = String(headline || '').replace(/[^\w\s₹$%.-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleanQ || cleanQ.length < 12) return null;

  const isIndia = /india|nifty|sensex|rbi|modi|gail|dalal|sebi|rupee|mumbai|delhi|bse|nse|ipl|bcci|l&t/i.test(cleanQ + ' ' + regionHint);
  const mkt = isIndia ? 'en-in' : 'en-us';

  const queries = [
    preferredPublisher ? `${cleanQ.split(/\s+/).slice(0, 8).join(' ')} ${preferredPublisher.replace(/\s+on\s+MSN$/i, '')}` : cleanQ.slice(0, 110),
    tokenize(cleanQ).slice(0, 7).join(' ')
  ].filter(Boolean);

  for (const q of queries) {
    try {
      const rssUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&mkt=${mkt}`;
      const res = await fetch(rssUrl, {
        signal: AbortSignal.timeout(5500),
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) TRINITY/3.2' }
      });
      if (!res.ok) continue;
      const xml = await res.text();
      const rawItems = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
      let best = null;

      for (const raw of rawItems.slice(0, 8)) {
        const ttl = cleanText(raw.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '');
        const rawLnk = raw.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '';
        const directUrl = unwrapBingLink(rawLnk);
        const desc = cleanText(raw.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || '');
        const srcTag = cleanText(raw.match(/<News:Source>([\s\S]*?)<\/News:Source>/i)?.[1] || '');
        const pubDate = cleanText(raw.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || '');

        if (!ttl || !/^https?:\/\//i.test(directUrl) || /bing\.com|news\.google\.com/i.test(directUrl)) continue;

        const { score, shared } = scoreTitleSimilarity(cleanQ, ttl, preferredPublisher);
        if (shared < 3 || score < 0.5) continue;

        // Slight preference for direct publisher sites vs aggregators when relevance ties
        let domainBonus = 0;
        let host = '';
        try { host = new URL(directUrl).hostname.toLowerCase(); } catch { }
        if (host && !host.includes('msn.com')) domainBonus += 0.08;
        if (preferredPublisher && srcTag && srcTag.toLowerCase().includes(preferredPublisher.toLowerCase().split(' ')[0])) {
          domainBonus += 0.06;
        }
        const rankScore = score + domainBonus;

        const rawPub = srcTag.replace(/\s+on\s+MSN$/i, '').trim();
        const isMsnHost = host.includes('msn.com');
        const displayPub = (isMsnHost && rawPub && !/^msn$/i.test(rawPub))
          ? `${rawPub} (via MSN)`
          : (rawPub || preferredPublisher || host.replace(/^www\./, ''));

        if (!best || rankScore > best.rankScore) {
          best = {
            publisher: displayPub,
            url: directUrl,
            snippet: desc,
            pubDate,
            matchConfidence: Number(score.toFixed(2)),
            rankScore
          };
        }
      }

      if (best) {
        return {
          publisher: best.publisher,
          url: best.url,
          snippet: best.snippet,
          pubDate: best.pubDate,
          matchConfidence: best.matchConfidence
        };
      }
    } catch { }
  }
  return null;
}

export async function resolveDirectPublisherUrl(inputUrl, headline = '', preferredPublisher = '') {
  const raw = String(inputUrl || '').trim();
  if (raw && /^https?:\/\//i.test(raw) && !/news\.google\.com|bing\.com/i.test(raw)) {
    return { publisher: preferredPublisher, url: raw };
  }
  if (!headline) return { publisher: preferredPublisher, url: raw };
  const direct = await lookupDirectNewsSource(headline, { preferredPublisher });
  if (direct?.url) return direct;
  return { publisher: preferredPublisher, url: raw };
}
