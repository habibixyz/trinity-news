import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { lookupDirectNewsSource } from './resolveSourceUrl.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_PATH = path.join(ROOT_DIR, 'data', 'daily-edition.json');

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

function cleanRssTitle(raw) {
  return String(raw || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/\s+[-|—]\s+[^-|—]+$/, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]*>/g, '')
    .trim();
}

function scoreMatch(targetText, candidateTitle, targetIso, candidatePubDate) {
  const tTokens = new Set(tokenize(targetText));
  const cTokens = new Set(tokenize(candidateTitle));
  if (tTokens.size === 0 || cTokens.size === 0) return { score: 0, shared: 0 };

  let shared = 0;
  for (const t of tTokens) {
    if (cTokens.has(t)) shared++;
  }
  const containment = shared / Math.min(tTokens.size, cTokens.size);
  const jaccard = shared / (tTokens.size + cTokens.size - shared);
  let score = containment * 0.65 + jaccard * 0.35;

  if (targetIso && candidatePubDate) {
    const tMs = new Date(targetIso).getTime();
    const cMs = new Date(candidatePubDate).getTime();
    if (Number.isFinite(tMs) && Number.isFinite(cMs)) {
      const diffDays = Math.abs(tMs - cMs) / 86400000;
      if (diffDays <= 4) score += 0.1;
      else if (diffDays > 21) score -= 0.15;
    }
  }
  return { score, shared };
}

async function queryGoogleNews(query, locale = 'US') {
  const cfg = locale === 'IN' ? 'hl=en-IN&gl=IN&ceid=IN:en' : 'hl=en-US&gl=US&ceid=US:en';
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&${cfg}`;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) TRINITY/3.1' }
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    return items.slice(0, 8).map(raw => {
      const ttlM = raw.match(/<title>([\s\S]*?)<\/title>/i);
      const lnkM = raw.match(/<link>([\s\S]*?)<\/link>/i);
      const srcM = raw.match(/<source(?:\s+url=["']([^"']+)["'])?[^>]*>([\s\S]*?)<\/source>/i);
      const pubM = raw.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const rawTtl = ttlM ? ttlM[1] : '';
      return {
        title: cleanRssTitle(rawTtl),
        link: lnkM ? lnkM[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1').replace(/&amp;/g, '&').trim() : '',
        publisher: srcM && srcM[2] ? srcM[2].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1').trim() : '',
        publisherRoot: srcM && srcM[1] ? srcM[1].trim() : '',
        pubDate: pubM ? pubM[1].trim() : ''
      };
    }).filter(x => x.title && x.link);
  } catch {
    return [];
  }
}

async function findVerifiedSourceForArticle(a) {
  const baseQuery = String(a.verifiedSourceEvent || a.title || '').replace(/[^\w\s₹$%.-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!baseQuery || baseQuery.length < 12) return null;

  // 1. Try direct canonical publisher lookup via Bing News RSS first
  const direct = await lookupDirectNewsSource(baseQuery, {
    preferredPublisher: a.sourceAttribution?.publisher || '',
    regionHint: `${a.categorySlug || ''} ${a.region || ''}`
  });
  if (direct && direct.url && !/news\.google\.com/i.test(direct.url)) {
    return {
      publisher: direct.publisher || a.sourceAttribution?.publisher || 'Verified Publisher',
      url: direct.url,
      publisherHome: a.sourceAttribution?.publisherHome || undefined,
      isDirect: true
    };
  }

  // Keep existing publisherHome if already present, only query Google News RSS if URL missing
  if (a.sourceAttribution?.url && a.sourceAttribution?.publisher) {
    return null;
  }

  const isIndia = /india|nifty|sensex|rbi|modi|gail|dalal|sebi|rupee|mumbai|delhi|bse|nse|ipl|bcci/i.test(baseQuery + ' ' + (a.categorySlug || ''));
  let candidates = await queryGoogleNews(baseQuery.slice(0, 120), isIndia ? 'IN' : 'US');
  if (candidates.length === 0) {
    const shortQ = tokenize(baseQuery).slice(0, 7).join(' ');
    if (shortQ) candidates = await queryGoogleNews(shortQ, isIndia ? 'IN' : 'US');
  }

  let best = null;
  for (const c of candidates) {
    const { score, shared } = scoreMatch(baseQuery, c.title, a.publishedIso, c.pubDate);
    if (shared >= 3 && score >= 0.52 && (!best || score > best.score)) {
      best = { ...c, score, shared };
    }
  }
  if (!best) return null;
  return {
    publisher: best.publisher || 'Verified Wire Report',
    url: best.link,
    publisherHome: best.publisherRoot || undefined,
    isDirect: !/news\.google\.com/i.test(best.link)
  };
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const limitArg = args.find(x => x.startsWith('--limit='));
  const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : Infinity;

  const articles = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const targets = articles
    .map((a, idx) => ({ a, idx }))
    .filter(({ a }) => !a.sourceAttribution?.url || !a.sourceAttribution?.publisher || /news\.google\.com/i.test(a.sourceAttribution?.url || ''))
    .slice(0, limit);

  console.log(`🔎 Resolving direct publisher URLs for ${targets.length} articles (total: ${articles.length})...`);

  let upgradedDirect = 0;
  let keptFallback = 0;
  const CONCURRENCY = 12;

  for (let i = 0; i < targets.length; i += CONCURRENCY) {
    const batch = targets.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(async ({ a, idx }) => {
      const found = await findVerifiedSourceForArticle(a);
      if (found) {
        if (found.isDirect) upgradedDirect++;
        else keptFallback++;
        if (dryRun) {
          console.log(`  ✓ [${idx}] ${a.slug.slice(0, 34)} -> ${found.publisher} | ${found.url.slice(0, 72)}`);
        } else {
          articles[idx].sourceAttribution = {
            publisher: found.publisher,
            url: found.url,
            publisherHome: found.publisherHome || articles[idx].sourceAttribution?.publisherHome
          };
        }
      } else if (dryRun) {
        console.log(`  · [${idx}] ${a.slug.slice(0, 34)} -> kept existing (${a.sourceAttribution?.publisher || 'none'})`);
      }
    }));
    if (!dryRun && (i + CONCURRENCY) % 120 === 0) {
      console.log(`  ...processed ${Math.min(i + CONCURRENCY, targets.length)}/${targets.length} (direct URLs: ${upgradedDirect})`);
    }
  }

  console.log(`\n📊 Direct URL Upgrade Summary: ${upgradedDirect}/${targets.length} resolved to direct publisher URLs, ${keptFallback} fallback.`);
  if (!dryRun && (upgradedDirect > 0 || keptFallback > 0)) {
    fs.writeFileSync(DATA_PATH, JSON.stringify(articles, null, 2), 'utf8');
    console.log(`💾 Saved direct sourceAttribution URLs to ${DATA_PATH}`);
  }
}

main().catch(err => {
  console.error('❌ Backfill failed:', err);
  process.exit(1);
});
