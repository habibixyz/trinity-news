/**
 * TRINITY9 — Autonomous Daily Edition Generator & Real-World News Synthesizer
 *
 * Pipeline:
 * 1. Fetches RSS/wire feeds across 17 configured news & market desks.
 * 2. Preserves primary publisher attribution (`sourceAttribution.publisher` + canonical URL).
 * 3. Pairs verified news events with live market telemetry snapshots where relevant.
 * 4. Runs `verifyArticleClaimsAndSource` before publishing: enforces direct publisher links,
 *    minimum depth, topic-entity grounding, anti-copy-paste checks, and local number matching.
 * 5. Writes sourced rolling archive (`data/daily-edition.json`), index, metadata, static HTML, and sitemaps.
 *
 * Usage:
 *   npm run generate
 *   npm run generate:trending
 *   node scripts/generate-daily-edition.js --seo-only
 *   node scripts/generate-daily-edition.js --fast
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveEditorialImage, resolveSmartEditorialImage, resolveArticleImageSet } from './editorialImages.js';
import { matchAmazonPick, renderAmazonPartnerCard } from '../js/amazonPicks.js';
import { lookupDirectNewsSource } from './resolveSourceUrl.mjs';
import {
  loadEditorialMemory,
  saveEditorialMemory,
  getSourceScoreAdjustment,
  buildAdaptiveLessonPrompt,
  recordEditorialOutcomes,
  distillKnowledgeFromRun
} from './editorialMemory.js';
import { detectMarketAnomalies, writeMarketAnomalies } from './anomalyWatcher.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Helper to parse command line args
function parseArgs() {
  const args = {};
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--')) {
      const [key, value] = arg.slice(2).split('=');
      args[key] = value !== undefined ? value : true;
    }
  }
  return args;
}

// Read .env if present without external dependencies
function loadEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        const [k, ...v] = trimmed.split('=');
        if (k && v.length) {
          process.env[k.trim()] = v.join('=').trim().replace(/^["']|["']$/g, '');
        }
      }
    }
  }
}

loadEnv();
const cliArgs = parseArgs();
const IS_FAST_MODE = !!cliArgs.fast;
const IS_TRENDING_ONLY = !!cliArgs['trending-only'];

// Find Gemini API Key
function getApiKey() {
  if (cliArgs.key) return String(cliArgs.key).trim();
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here') {
    return process.env.GEMINI_API_KEY.trim();
  }
  try {
    const configPath = path.join(ROOT_DIR, 'js', 'config.js');
    if (fs.existsSync(configPath)) {
      const content = fs.readFileSync(configPath, 'utf8');
      const match = content.match(/GEMINI_API_KEY:\s*['"]([^'"]+)['"]/);
      if (match && match[1] && !match[1].includes('YOUR_') && match[1].length > 10) {
        return match[1].trim();
      }
    }
  } catch { }
  return null;
}

// Strip external publisher names, CDATA wrappers, and bylines
function cleanHeadline(title) {
  if (!title) return 'Trinity News Update';
  let clean = title
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/\s*-\s*(News18|Livemint|Mint|Hindustan Times|HT|Decrypt|Variety|Koimoi|Car and Driver|Bike EXIF|HollywoodLife|MarketWatch|TechCrunch|Ars Technica|Reuters|Bloomberg|CNBC|CNN|BBC|AP|AFP|[A-Za-z0-9\.]+\.(com|in|org|co))$/i, '')
    .replace(/\s*\|\s*[A-Za-z0-9\.\s]+$/, '')
    .replace(/\s*—\s*[A-Za-z0-9\.\s]+$/, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]*>/g, '')
    .trim();
  return clean;
}

function extractPublisherInfo(rawItem, rawTitle, itemLink) {
  const sourceMatch = rawItem.match(/<source(?:\s+url=["']([^"']+)["'])?[^>]*>([\s\S]*?)<\/source>/i);
  const tagUrl = sourceMatch && sourceMatch[1] ? sourceMatch[1].replace(/&amp;/g, '&').trim() : '';
  const tagName = sourceMatch && sourceMatch[2]
    ? sourceMatch[2].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1').replace(/<[^>]*>/g, '').trim()
    : '';

  let trailingPub = '';
  const stripped = String(rawTitle || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1').replace(/<[^>]*>/g, '').trim();
  const dashMatch = stripped.match(/\s+[-|—]\s+([A-Za-z0-9][A-Za-z0-9\s.&'/-]{1,40})$/);
  if (dashMatch && dashMatch[1] && !/^\d+$/.test(dashMatch[1].trim())) {
    trailingPub = dashMatch[1].trim();
  }

  let linkHost = '';
  try {
    if (itemLink) {
      const u = new URL(itemLink);
      if (!u.hostname.includes('news.google.com')) {
        linkHost = u.hostname.replace(/^www\./i, '');
      }
    }
  } catch { }

  const publisher = tagName || trailingPub || linkHost || '';
  const url = (itemLink && !itemLink.includes('news.google.com'))
    ? itemLink
    : (tagUrl || itemLink || '');

  return { publisher, url };
}

function cleanHtml(str) {
  if (!str) return '';
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<a[\s\S]*?<\/a>/gi, '') // Strip complete anchor links
    .replace(/<[^>]*>/g, ' ') // Strip all HTML tags
    .replace(/https?:\/\/[^\s"'<>]+/gi, '') // Strip raw URLs
    .replace(/\s+/g, ' ')
    .trim();
}

function injectInlineFigures(html, inlineImages) {
  if (!html || !Array.isArray(inlineImages) || inlineImages.length === 0) return html;
  const makeFigure = (img) => `
<figure class="article-inline-figure">
  <img src="${img.url}" alt="${xmlEscape(img.caption || '')}" width="1200" height="675" loading="lazy" referrerpolicy="no-referrer">
  <figcaption>${xmlEscape(img.caption || 'TRINITY9 Editorial Archive')}</figcaption>
</figure>`;

  let result = html;
  let inserted = 0;
  result = result.replace(/(<\/h[23]>\s*<p>[\s\S]*?<\/p>)/gi, (match) => {
    if (inserted < inlineImages.length) {
      const fig = makeFigure(inlineImages[inserted]);
      inserted++;
      return `${match}\n${fig}`;
    }
    return match;
  });

  return result;
}

function sanitizeArticleContent(html) {
  if (!html) return '';
  return html
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<a[\s\S]*?<\/a>/gi, '')
    .replace(/<a[^>]*>/gi, '')
    .replace(/<\/a>/gi, '')
    .replace(/href=["'][^"']*["']/gi, '')
    .replace(/target=["'][^"']*["']/gi, '')
    .replace(/https?:\/\/[^\s"'<>]+/gi, '')
    .replace(/<font[^>]*>/gi, '')
    .replace(/<\/font>/gi, '')
    .replace(/<p>\s*<\/p>/gi, '')
    .trim();
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-')
    .slice(0, 75)
    .replace(/^-+|-+$/g, '');
}

function hasValidSourceAttribution(article) {
  const url = String(article?.sourceAttribution?.url || '').trim();
  return Boolean(
    article?.sourceAttribution?.publisher
    && /^https?:\/\//i.test(url)
    && !/news\.google\.com/i.test(url)
  );
}

const CSS_OR_HTML_GARBAGE_RX = /(?:\{[^}]*:[^}]*\}|@media\s*\(|font-family\s*:|background-color\s*:|var\(--|<script\b|<style\b)/i;

function hasUsableSourceContext(item) {
  const url = String(item?.sourceUrl || item?.link || '').trim();
  if (!url || !/^https?:\/\//i.test(url) || /news\.google\.com/i.test(url)) return false;
  const ctx = cleanHtml(item?.fullContext || item?.snippet || '');
  if (!ctx || ctx.length < 80 || CSS_OR_HTML_GARBAGE_RX.test(ctx)) return false;
  return countPlainWords(ctx) >= 12;
}

// 17 Configured News & Market Intelligence Desks
const DESKS = [
  {
    name: 'Trending & Market Movers',
    slug: 'trending',
    feedUrls: [
      'https://feeds.content.dowjones.io/public/rss/mw_topstories',
      'https://feeds.bbci.co.uk/news/business/rss.xml',
      'https://techcrunch.com/feed/',
      'https://www.livemint.com/rss/markets',
      'https://decrypt.co/feed'
    ],
    query: 'trending+stocks+wall+street+earnings+breaking+market',
    author: {
      name: 'Sterling Vance',
      role: 'Chief Global Markets Strategist',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'Global Trading Desks',
    isTrendingDesk: true,
    articleCount: IS_FAST_MODE ? 1 : 2
  },
  {
    name: 'AI & Frontier Tech',
    slug: 'ai-and-frontier-tech',
    feedUrls: [
      'https://techcrunch.com/category/artificial-intelligence/feed/',
      'https://techcrunch.com/feed/',
      'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml',
      'https://feeds.bbci.co.uk/news/technology/rss.xml',
      'https://feeds.arstechnica.com/arstechnica/index'
    ],
    query: 'nvidia+artificial+intelligence+chips+openai+anthropic+semiconductor+capex',
    author: {
      name: 'Dr. Aris Thorne',
      role: 'Director of Quantitative Compute & Frontier Assets',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'Silicon Valley / Austin',
    articleCount: IS_FAST_MODE ? 1 : 2
  },
  {
    name: 'Stocks & Equities',
    slug: 'stocks-and-equities',
    feedUrls: [
      'https://search.cnbc.com/rs/search/combinedlist/view.xml?partnerId=wrss01&id=10000664',
      'https://feeds.content.dowjones.io/public/rss/mw_topstories',
      'https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&company=&dateb=&owner=include&count=20&output=atom',
      'https://www.livemint.com/rss/markets'
    ],
    query: 'wall+street+sp500+nasdaq+stocks+earnings+nyse+equities',
    author: {
      name: 'Marcus Vance',
      role: 'Managing Editor, Institutional Capital',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'Wall Street / New York',
    articleCount: IS_FAST_MODE ? 1 : 2
  },
  {
    name: 'Macro & Banking',
    slug: 'macro-and-banking',
    feedUrls: [
      'https://www.federalreserve.gov/feeds/press_all.xml',
      'https://search.cnbc.com/rs/search/combinedlist/view.xml?partnerId=wrss01&id=20910258',
      'https://feeds.bbci.co.uk/news/business/rss.xml',
      'https://feeds.content.dowjones.io/public/rss/mw_topstories'
    ],
    query: 'federal+reserve+inflation+treasury+yields+macro+gdp',
    author: {
      name: 'Elena Rostova',
      role: 'Senior Sovereign Debt & Macro Strategist',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1501167786227-4cba60f6d58f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1444723121867-7a241cacace9?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'Washington / London',
    articleCount: IS_FAST_MODE ? 1 : 1
  },
  {
    name: 'Indian Markets & Dalal St',
    slug: 'indian-markets',
    feedUrls: [
      'https://www.livemint.com/rss/markets',
      'https://www.rbi.org.in/pressreleases_rss.xml',
      'https://www.livemint.com/rss/companies',
      'https://www.livemint.com/rss/money'
    ],
    query: 'nifty+50+sensex+rbi+dalal+street+fii',
    author: {
      name: 'Kavita Subramaniam',
      role: 'Chief India Equities Correspondent',
      avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1596176530529-78163a4f7af2?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'Dalal Street / Mumbai',
    articleCount: IS_FAST_MODE ? 1 : 2
  },
  {
    name: 'Crypto & Digital Assets',
    slug: 'crypto-and-digital-assets',
    feedUrls: [
      'https://www.coindesk.com/arc/outboundfeeds/rss/',
      'https://cointelegraph.com/rss',
      'https://decrypt.co/feed'
    ],
    query: 'bitcoin+crypto+ethereum+sec+etf+solana+stablecoin+defi',
    author: {
      name: 'Devon Thorne',
      role: 'Head of Digital Asset Research',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1621416894569-0f39ed31d247?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1518546305927-5a555bb7020d?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'Zug / Singapore',
    articleCount: IS_FAST_MODE ? 1 : 2
  },
  {
    name: 'Energy & Critical Commodities',
    slug: 'energy-and-commodities',
    query: 'crude+oil+energy+commodities+gold+uranium+opec',
    author: {
      name: 'Henrik Lindqvist',
      role: 'Chief Natural Resources Strategist',
      avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1541872703-74c5e44368f9?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'Houston / Oslo',
    articleCount: IS_FAST_MODE ? 1 : 1
  },
  {
    name: 'Private Equity & VC',
    slug: 'private-equity-and-vc',
    feedUrls: [
      'https://techcrunch.com/feed/'
    ],
    query: 'private+equity+venture+capital+funding+acquisition',
    author: {
      name: 'Claire Moreau',
      role: 'Managing Director, Private Capital & Real Assets',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'San Francisco / London',
    articleCount: IS_FAST_MODE ? 1 : 1
  },
  {
    name: 'Global Trade & Geopolitics',
    slug: 'global-trade',
    feedUrls: [
      'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en'
    ],
    query: 'tariffs+trade+supply+chain+geopolitics+sanctions',
    author: {
      name: 'Ambassador Julian Sterling',
      role: 'Global Trade Policy Advisor',
      avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'Brussels / Geneva',
    articleCount: IS_FAST_MODE ? 1 : 1
  },
  {
    name: 'Commercial Real Estate',
    slug: 'commercial-real-estate',
    query: 'commercial+real+estate+reit+data+center+property',
    author: {
      name: 'Julian Ward',
      role: 'Global Real Estate Correspondent',
      avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1577495508048-b635879837f1?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'London / Manhattan',
    articleCount: IS_FAST_MODE ? 1 : 1
  },
  {
    name: 'Banking & Global Fintech',
    slug: 'banking-and-fintech',
    feedUrls: [
      'https://techcrunch.com/category/fintech/feed/',
      'https://feeds.content.dowjones.io/public/rss/mw_topstories',
      'https://www.investing.com/rss/news_95.rss'
    ],
    query: 'jpmorgan+goldman+sachs+banking+fintech+payments+credit',
    author: {
      name: 'Arthur Sterling',
      role: 'Senior Wall Street Correspondent',
      avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1501167786227-4cba60f6d58f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'Wall Street / Charlotte',
    articleCount: IS_FAST_MODE ? 1 : 1
  },
  {
    name: 'Policy & Rate Cuts',
    slug: 'policy-and-ratecuts',
    feedUrls: [
      'https://www.federalreserve.gov/feeds/press_all.xml',
      'https://www.rbi.org.in/pressreleases_rss.xml',
      'https://search.cnbc.com/rs/search/combinedlist/view.xml?partnerId=wrss01&id=20910258',
      'https://www.ecb.europa.eu/rss/press.html'
    ],
    query: 'central+bank+interest+rates+monetary+policy+fomc+rbi+ecb',
    author: {
      name: 'Elena Rostova',
      role: 'Senior Central Bank Correspondent',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80'
    },
    images: [
      'https://images.unsplash.com/photo-1541872703-74c5e44368f9?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&auto=format&fit=crop&q=80'
    ],
    region: 'Frankfurt / Geneva',
    articleCount: IS_FAST_MODE ? 1 : 1
  },
  {
    name: 'India News',
    slug: 'india',
    feedUrls: [
      'https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml',
      'https://indianexpress.com/section/india/feed/',
      'https://www.news18.com/commonfeeds/v1/eng/rss/india.xml'
    ],
    query: 'india+news+delhi+mumbai+parliament+supreme+court',
    author: {
      name: 'Aarav Menon',
      role: 'Senior National Affairs Editor',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'
    },
    images: ['https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=1200&auto=format&fit=crop&q=80'],
    region: 'New Delhi / India',
    articleCount: IS_FAST_MODE ? 1 : 1
  },
  {
    name: 'World & Politics',
    slug: 'world',
    feedUrls: [
      'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en',
      'https://feeds.bbci.co.uk/news/world/rss.xml',
      'https://www.hindustantimes.com/feeds/rss/world-news/rssfeed.xml',
      'https://www.news18.com/commonfeeds/v1/eng/rss/world.xml',
      'https://www.livemint.com/rss/politics',
      'https://www.news18.com/commonfeeds/v1/eng/rss/politics.xml'
    ],
    query: 'world+news+geopolitics+politics+diplomacy+parliament+policy',
    author: {
      name: 'Sonia Verma',
      role: 'World & Political Affairs Editor',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80'
    },
    images: ['https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&auto=format&fit=crop&q=80'],
    region: 'Global / Capitals',
    articleCount: IS_FAST_MODE ? 1 : 1
  },
  {
    name: 'Cricket & Sports',
    slug: 'cricket-and-sports',
    feedUrls: [
      'https://www.espncricinfo.com/rss/content/story/feeds/0.xml',
      'https://feeds.bbci.co.uk/sport/rss.xml',
      'https://www.espn.com/espn/rss/news',
      'https://www.hindustantimes.com/feeds/rss/cricket/rssfeed.xml',
      'https://www.news18.com/commonfeeds/v1/eng/rss/cricket.xml',
      'https://www.news18.com/commonfeeds/v1/eng/rss/sports.xml'
    ],
    query: 'cricket+ipl+icc+football+f1+nba+ufc+sports',
    author: {
      name: 'Vikramaditya Rao',
      role: 'Sports & Cricket Desk Lead',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80'
    },
    images: ['https://images.unsplash.com/photo-1531415074968-036ba1b575da?w=1200&auto=format&fit=crop&q=80'],
    region: 'Stadiums / Global',
    articleCount: IS_FAST_MODE ? 1 : 1
  },
  {
    name: 'Auto & Mobility',
    slug: 'auto',
    feedUrls: [
      'https://www.caranddriver.com/rss/all.xml/',
      'https://www.bikeexif.com/feed',
      'https://www.news18.com/commonfeeds/v1/eng/rss/auto.xml'
    ],
    query: 'automobile+cars+suv+ev+electric+vehicle+launch',
    author: {
      name: 'Kabir Sethi',
      role: 'Automotive & Mobility Editor',
      avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80'
    },
    images: ['https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1200&auto=format&fit=crop&q=80'],
    region: 'Mobility Desk',
    articleCount: IS_FAST_MODE ? 0 : 1
  },
  {
    name: 'Education & Careers',
    slug: 'education-and-careers',
    feedUrls: [
      'https://www.hindustantimes.com/feeds/rss/education/rssfeed.xml',
      'https://www.news18.com/commonfeeds/v1/eng/rss/education-career.xml'
    ],
    query: 'education+exams+university+admissions+careers',
    author: {
      name: 'Ananya Sharma',
      role: 'Education & Careers Correspondent',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
    },
    images: ['https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=1200&auto=format&fit=crop&q=80'],
    region: 'Education Desk',
    articleCount: IS_FAST_MODE ? 0 : 1
  }
];

// Score story editorial importance & reader engagement (prioritizes breaking, numbers, high-impact events, and real photos)
function scoreClickPotential(item, desk = {}, editorialMemory = null) {
  let score = 50;
  const text = `${item.rawHeadline} ${item.snippet || ''}`.toLowerCase();

  // Recency boost (last 3h gets +25, last 24h gets +6)
  const ageHours = Math.max(0, (Date.now() - new Date(item.date).getTime()) / 3600000);
  if (ageHours <= 3) score += 25;
  else if (ageHours <= 6) score += 18;
  else if (ageHours <= 12) score += 12;
  else if (ageHours <= 24) score += 6;
  else if (ageHours > 72) score -= 15; // Deprioritize stale news

  // Real editorial photo boost
  if (item.image) score += 15;

  // Quantitative / concrete data boost (numbers, %, $, Rs, crore)
  if (/\b\d+(\.\d+)?%|\$\d+|rs\s*\d+|\d+\s*(crore|lakh|billion|million|trillion|runs|wickets)/i.test(text)) {
    score += 12;
  }

  // High-signal world, policy, market, and major event terms
  const highSignalTerms = [
    'breaking', 'just in', 'exclusive', 'summit', 'treaty', 'sanctions', 'ceasefire',
    'parliament', 'supreme court', 'election', 'central bank', 'inflation', 'gdp',
    'record', 'surge', 'crash', 'plunge', 'rally', 'soars', 'jumps', 'slumps',
    'wins', 'beats', 'breakthrough', 'regulation', 'earnings', 'launch',
    'trailer', 'box office', 'ipl', 'icc', 'virat', 'rohit', 'dhoni', 'bitcoin',
    'btc', 'ethereum', 'nvidia', 'apple', 'tesla', 'sensex', 'nifty', 'rbi',
    'fed', 'trump', 'modi', 'bollywood', 'hollywood'
  ];
  let termHits = 0;
  for (const term of highSignalTerms) {
    if (text.includes(term)) termHits++;
  }
  score += Math.min(termHits * 6, 30);

  // Penalize sensationalist/fluff phrasing on serious news desks
  const seriousDesks = new Set(['world', 'india', 'politics', 'macro-and-banking', 'policy-and-ratecuts', 'global-trade', 'ai-and-frontier-tech']);
  if (seriousDesks.has(desk.slug) && /\b(shocking|you won't believe|netizens react|goes viral|spotted|oops)\b/i.test(text)) {
    score -= 20;
  }

  score += getSourceScoreAdjustment(editorialMemory, item);

  return score;
}

// Extract clean SEO keywords from headline & desk (merges Gemini domain phrases when provided)
function extractSeoKeywords(headline, deskName, extraPhrases = []) {
  const stopWords = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'after', 'amid', 'amidst', 'says', 'will', 'have', 'has', 'are', 'was', 'were', 'its', 'his', 'her', 'their', 'about', 'what', 'when', 'where', 'which', 'while', 'how', 'why', 'new', 'more', 'than', 'out', 'all', 'not', 'but', 'tests', 'year', 'hits', 'falls', 'rises', 'jumps']);
  const deskKeyMap = {
    'Crypto & Digital Assets': ['cryptocurrency news', 'bitcoin', 'digital assets'],
    'AI & Frontier Tech': ['artificial intelligence', 'AI infrastructure', 'semiconductors'],
    'Stocks & Equities': ['stock market', 'Wall Street', 'equities'],
    'Macro & Banking': ['macroeconomics', 'central banks', 'interest rates'],
    'Banking & Global Fintech': ['global banking', 'fintech', 'institutional finance'],
    'Policy & Rate Cuts': ['monetary policy', 'rate cuts', 'Federal Reserve'],
    'Indian Markets & Dalal St': ['Dalal Street', 'Nifty 50', 'Sensex']
  };
  const basePhrases = Array.isArray(extraPhrases) ? extraPhrases.filter(Boolean).slice(0, 5) : [];
  const words = (headline || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 4 && !stopWords.has(w));
  const merged = [deskName, 'TRINITY9', ...basePhrases, ...(deskKeyMap[deskName] || []), ...words];
  return [...new Set(merged)].slice(0, 12);
}

// Reject affiliate shopping listicles, press releases, crypto promos, lottery spam, horoscopes, and low-value clickbait
function isLowQualityOrSpam(headline, snippet = '') {
  const text = `${headline || ''} ${snippet || ''}`.toLowerCase();
  const blockedPatterns = [
    /\bbest\s+(laptops|tablets|phones|smartphones|earbuds|tvs|watches|cameras|headphones|gadgets|ac|refrigerators)\b/i,
    /\btop\s+\d+\s+(best|cheapest|budget|phones|laptops|deals|tools|apps|coins|cryptos)\b/i,
    /\boptions?\s+for\s+students\b/i,
    /\b(amazon|flipkart|myntra|walmart|best\s+buy)\s+(sale|deal|offer|discount|coupon)/i,
    /\b(promo\s*code|coupon\s*code|affiliate|sponsored\s+content|partner\s+content|advertorial)\b/i,
    /\b(pr\s+newswire|globenewswire|business\s+wire|accesswire|ein\s+presswire)\b/i,
    /\b(flat\s+\d+%\s+off|up\s+to\s+\d+%\s+off|lowest\s+price\s+ever|grab\s+now|buy\s+now)\b/i,
    /\b(crypto\s+presale|token\s+presale|airdrop\s+alert|100x\s+gem|next\s+shiba|price\s+prediction\s+20[3-9]\d)\b/i,
    /\b(lottery\s+result|karunya|win-win|sthree\s+sakthi|akshaya|satta|matka|dream11|fantasy\s+tips|betting\s+odds)\b/i,
    /\b(horoscope\s+today|rashifal|astrology\s+prediction|zodiac\s+signs|tarot\s+reading)\b/i,
    /\b(how\s+to\s+check\s+result|direct\s+link\s+to\s+download|step-by-step\s+guide|click\s+here\s+to)\b/i,
    /\b(bigg\s*boss|pokemon|pikachu|airport\s+look|pics\s+inside|see\s+photos|viral\s+photo|watch\s+viral\s+video|netizens\s+react\s+to)\b/i,
    /\b(rape|raped|gang\s*rape|molest\w*|sexual\s+assault|minor\s+raped|porn\w*|nude|nudity|escort|prostitut\w*|suicide|self-harm|beheaded|stabbed\s+to\s+death|accused\s+shot|horrror)\b/i
  ];
  return blockedPatterns.some(rx => rx.test(text));
}

const EXCLUDED_ARCHIVE_SLUGS = new Set(['entertainment', 'bollywood', 'hollywood', 'paparazzi', 'viral']);

const SYNTHETIC_FILLER_RX = /\b(Capital Allocation & Institutional Flow|Cross-Asset Risk Premia & Liquidity Rails|Reprices? Ahead of (?:Key )?Fiscal|Shift Ahead of Fiscal|Sees High-Conviction Capital Rotation|High-Conviction Policy Realignment|High-Conviction Realignment in Markets|Tier-1 dealer order books|Syndicated liquidity metrics and corporate balance sheet reviews)\b/i;

function countPlainWords(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
}

function isAdSenseUnsafeOrExcluded(article) {
  if (!article) return true;
  if (EXCLUDED_ARCHIVE_SLUGS.has(String(article.categorySlug || '').toLowerCase())) return true;
  const combined = `${article.title || ''} ${article.slug || ''} ${article.subtitle || ''} ${article.verifiedSourceEvent || ''} ${article.content || ''}`;
  if (SYNTHETIC_FILLER_RX.test(combined)) return true;
  if (typeof article.content === 'string' && countPlainWords(article.content) < 160) return true;
  return isLowQualityOrSpam(`${article.title || ''} ${article.slug || ''}`, article.subtitle || '');
}

const DEDUP_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'after', 'amid',
  'ahead', 'says', 'said', 'will', 'new', 'more', 'than', 'what', 'why', 'how', 'when',
  'where', 'are', 'was', 'were', 'has', 'have', 'had', 'its', 'their', 'about', 'under',
  'between', 'report', 'reports', 'news', 'today', 'live', 'update', 'updates', 'amidst'
]);

function extractHeadlineTokens(headline) {
  const words = (headline || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !DEDUP_STOPWORDS.has(w));
  return new Set(words);
}

function isNearDuplicateHeadline(headline, seenTokenSets) {
  const tokens = extractHeadlineTokens(headline);
  if (tokens.size < 2) return false;
  for (const prevTokens of seenTokenSets) {
    if (!prevTokens || prevTokens.size < 2) continue;
    let overlap = 0;
    for (const t of tokens) {
      if (prevTokens.has(t)) overlap++;
    }
    const minSize = Math.min(tokens.size, prevTokens.size);
    const unionSize = tokens.size + prevTokens.size - overlap;
    if (overlap >= 3 && (overlap / minSize >= 0.45 || overlap / unionSize >= 0.36)) {
      return true;
    }
  }
  return false;
}

function isDeskMismatch(desk, headline, snippet) {
  const slug = (desk && desk.slug) || '';
  const text = `${headline || ''} ${snippet || ''}`;
  if (slug === 'india') {
    const hasIndia = /\b(india|indian|delhi|new delhi|mumbai|bengaluru|bangalore|chennai|kolkata|hyderabad|pune|ahmedabad|modi|bjp|congress|rbi|lok sabha|rajya sabha|supreme court|parliament|maharashtra|karnataka|tamil nadu|uttar pradesh|kerala|odisha|gujarat|bihar|assam|rajasthan|punjab|rupee|sebi|isro|nifty|sensex|aadhaar|upi)\b/i.test(text);
    const hasForeignDomestic = /\b(trump|biden|white house|u\.s\.|united states|pentagon|ukraine|zelensky|kyiv|putin|kremlin|gaza|israel|netanyahu|starmer|downing street|xi jinping|european union|brussels|canada|australia)\b/i.test(text);
    if (!hasIndia && hasForeignDomestic) return true;
  }
  if (slug === 'indian-markets') {
    const hasIndianMarket = /\b(india|indian|nse|bse|nifty|sensex|sebi|rbi|rupee|inr|dalal|mumbai|crore|lakh|adani|reliance|tcs|infosys|hdfc|icici|sbi|wipro|tata|maruti|zomato|paytm)\b/i.test(text);
    const hasForeignOnly = /\b(wall street|dow jones|nasdaq|s&p 500|federal reserve|ecb|bank of england)\b/i.test(text);
    if (!hasIndianMarket && hasForeignOnly) return true;
  }
  if (slug === 'crypto-and-digital-assets') {
    const hasCrypto = /\b(bitcoin|btc|ethereum|eth|crypto|cryptocurrency|blockchain|solana|sol|xrp|ripple|stablecoin|usdt|usdc|defi|token|etf|coinbase|binance|kraken|sec|cftc|web3|digital asset)\b/i.test(text);
    if (!hasCrypto) return true;
  }
  if (slug === 'stocks-and-equities') {
    const hasStocks = /\b(stock|stocks|share|shares|equity|equities|wall street|nyse|nasdaq|s&p|dow jones|earnings|revenue|profit|ipo|dividend|buyback|market cap|investor|investors|valuation|analyst|guidance|fed|rally|selloff|sec|quarter|q[1-4]|ceo)\b/i.test(text);
    const hasJobScam = /\b(job scam|graduate scam|dating|lottery|horoscope|recipe|wedding)\b/i.test(text);
    if (!hasStocks || hasJobScam) return true;
  }
  if (slug === 'ai-and-frontier-tech') {
    const hasAiTech = /\b(ai|artificial intelligence|openai|chatgpt|anthropic|claude|gemini|grok|deepseek|llm|nvidia|amd|tsmc|intel|chip|chips|semiconductor|data center|datacenter|cloud|gpu|robot|robotics|quantum|cyber|software|tech|model|agent|compute)\b/i.test(text);
    if (!hasAiTech) return true;
  }
  if (slug === 'global-trade') {
    const hasTradeOrGeo = /\b(trade|tariff|tariffs|sanction|sanctions|geopolitic|diplomacy|diplomatic|summit|nato|european union|eu|brussels|wto|treaty|embargo|export|import|supply chain|ceasefire|missile|nuclear|military|conflict|border|prime minister|president|parliament|china|russia|ukraine|iran|israel|gaza|trump|imf|world bank|shipping|red sea|hormuz|supertanker)\b/i.test(text);
    const isLocalTabloid = /\b(tiger|leopard|cheetah|cricket|bollywood|wedding|horoscope|recipe|raped|murder|laddu|school|exam)\b/i.test(text);
    if (!hasTradeOrGeo || isLocalTabloid) return true;
  }
  if (slug === 'world') {
    const isIndiaDomestic = /\b(uttar pradesh|maharashtra|bihar|karnataka|tamil nadu|kerala|gujarat|odisha|assam|jharkhand|bjp|congress|lok sabha|assembly elections|tiger|leopard)\b/i.test(text) && !/\b(canada|china|u\.s\.|united states|washington|un|nato|brussels|russia)\b/i.test(text);
    if (isIndiaDomestic) return true;
  }
  return false;
}

/**
 * Parse both standard RSS <item> and Atom <entry> (SEC EDGAR, Federal Reserve, etc.) into normalized items.
 */
export function parseFeedXmlEntries(xml = '') {
  const rssItems = String(xml).match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [];
  const atomEntries = String(xml).match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) || [];
  const blocks = [...rssItems, ...atomEntries];

  return blocks.map(raw => {
    const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const rssLinkMatch = raw.match(/<link>([\s\S]*?)<\/link>/i);
    const atomLinkMatch = raw.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/i);
    const descMatch = raw.match(/<(?:description|summary|content)[^>]*>([\s\S]*?)<\/(?:description|summary|content)>/i);
    const pubMatch = raw.match(/<(?:pubDate|updated|published)[^>]*>([\s\S]*?)<\/(?:pubDate|updated|published)>/i);

    const rawTitle = titleMatch ? titleMatch[1] : '';
    const linkRaw = (rssLinkMatch ? rssLinkMatch[1] : (atomLinkMatch ? atomLinkMatch[1] : ''))
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
      .replace(/&amp;/g, '&')
      .trim();

    return {
      raw,
      rawTitle,
      desc: descMatch ? descMatch[1] : '',
      itemLink: linkRaw,
      pubDateStr: pubMatch ? pubMatch[1].replace(/<[^>]*>/g, '').trim() : ''
    };
  });
}

// Scrape helper for any RSS/Atom feed or query (fetches candidate pool & picks highest-importance stories without cross-desk or semantic duplicates)
async function scrapeNewsItems(desk, limit = 6, globalSeenHeadlines = new Set(), globalSeenTokenSets = [], editorialMemory = null, anomalyQueries = []) {
  const seenHeadlines = new Set();
  const candidates = [];
  const poolLimit = Math.max(limit * 4, 28);

  const urlsToTry = [];
  if (Array.isArray(anomalyQueries) && anomalyQueries.length > 0) {
    for (const aq of anomalyQueries.slice(0, 2)) {
      urlsToTry.push(`https://news.google.com/rss/search?q=${encodeURIComponent(aq)}&hl=en-US&gl=US&ceid=US:en`);
    }
  }
  if (desk.feedUrls && desk.feedUrls.length > 0) {
    urlsToTry.push(...desk.feedUrls);
  }
  if (desk.query) {
    urlsToTry.push(`https://news.google.com/rss/search?q=${desk.query}&hl=en-US&gl=US&ceid=US:en`);
  }

  const perFeedLimit = Math.max(6, Math.ceil(poolLimit / Math.max(1, urlsToTry.length)));
  for (const url of urlsToTry) {
    if (candidates.length >= poolLimit) break;
    try {
      const headers = /sec\.gov/i.test(url)
        ? { 'User-Agent': 'TRINITY9 EditorialBot/3.0 (tanizcoldz@gmail.com)', 'Accept': 'application/atom+xml, application/xml, text/xml' }
        : { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) TRINITY/3.0' };
      const res = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers
      });
      if (!res.ok) continue;

      const xml = await res.text();
      const entries = parseFeedXmlEntries(xml);

      let feedCount = 0;
      for (const entry of entries) {
        if (candidates.length >= poolLimit || feedCount >= perFeedLimit) break;
        feedCount++;

        const headline = cleanHeadline(entry.rawTitle);
        const snippet = cleanHtml(entry.desc);
        const pubInfo = extractPublisherInfo(entry.raw, entry.rawTitle, entry.itemLink);

        if (!headline || headline.length < 24) continue;
        if (isLowQualityOrSpam(headline, snippet)) continue;
        if (isDeskMismatch(desk, headline, snippet)) continue;
        const normKey = headline.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 42);
        if (seenHeadlines.has(normKey) || globalSeenHeadlines.has(normKey)) continue;
        if (isNearDuplicateHeadline(headline, globalSeenTokenSets)) continue;
        seenHeadlines.add(normKey);
        globalSeenTokenSets.push(extractHeadlineTokens(headline));

        const pubDate = entry.pubDateStr ? new Date(entry.pubDateStr) : new Date();

        const candidate = {
          rawHeadline: headline,
          normKey,
          snippet: snippet.slice(0, 450),
          link: entry.itemLink,
          sourceName: pubInfo.publisher,
          sourceUrl: pubInfo.url,
          date: pubDate,
          image: null // Never use external news site RSS images (copyright safety)
        };
        candidate.clickScore = scoreClickPotential(candidate, desk, editorialMemory);
        candidates.push(candidate);
      }
    } catch (err) {
      console.warn(`  [SCRAPER NOTE] Failed to fetch feed ${url.slice(0, 50)}...:`, err.message);
    }
  }

  // Rank candidates by highest editorial/importance score & return top `limit`
  candidates.sort((a, b) => b.clickScore - a.clickScore);
  const results = candidates.slice(0, limit);
  for (const r of results) {
    if (r.normKey) globalSeenHeadlines.add(r.normKey);
  }

  // Upgrade Google News redirects to direct publisher URLs, then fetch extra verified <p> facts
  await Promise.all(results.map(async (r) => {
    if (!r.link || /news\.google\.com/i.test(r.link)) {
      const direct = await lookupDirectNewsSource(r.rawHeadline, {
        preferredPublisher: r.sourceName || '',
        regionHint: desk.slug || ''
      });
      if (direct && direct.url && !/news\.google\.com/i.test(direct.url)) {
        r.link = direct.url;
        r.sourceUrl = direct.url;
        r.sourceName = direct.publisher || r.sourceName;
        if (direct.snippet && direct.snippet.length > (r.snippet || '').length) {
          r.snippet = direct.snippet.slice(0, 450);
        }
      }
    }
    if (!r.link || /news\.google\.com/i.test(r.link)) return;
    try {
      const res = await fetch(r.link, {
        signal: AbortSignal.timeout(4500),
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) TRINITY/3.0' }
      });
      if (!res.ok) return;
      const html = await res.text();
      const paras = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
        .map(m => cleanHtml(m[1]))
        .filter(t => t.length > 60 && !CSS_OR_HTML_GARBAGE_RX.test(t) && !/cookie|subscribe|sign up|newsletter|copyright|all rights reserved|advertisement/i.test(t));
      if (paras.length > 0) {
        r.fullContext = paras.slice(0, 8).join(' ').slice(0, 2200);
      }
    } catch { }
  }));

  const usable = results.filter(r => {
    const ok = hasUsableSourceContext(r);
    if (!ok) {
      console.log(`  [PRE-FILTER SKIP] Empty/CSS-garbled/redirect source before synthesis: ${r.rawHeadline}`);
    }
    return ok;
  });

  if (usable.length === 0) {
    console.warn(`  [SCRAPER NOTE] No usable direct-source wire items for ${desk.name}. Skipping desk cleanly.`);
  }

  return usable;
}

function loadLiveTelemetrySnapshot(dataDir) {
  try {
    const p = path.join(dataDir, 'live-telemetry.json');
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

function buildDeskMarketContext(telemetry, deskSlug, eventText = '') {
  if (!telemetry) return '';
  const idxMap = new Map((telemetry.worldIndices || []).map(i => [i.symbol, i]));
  const sensex = idxMap.get('^BSESN');
  const nifty = idxMap.get('^NSEI');
  const spx = idxMap.get('^GSPC');
  const ndx = idxMap.get('^IXIC');
  const m = telemetry.macro || {};
  const flows = telemetry.nseFlows || {};
  const crypto = telemetry.cryptoGlobal || {};

  const fmtIdx = (label, obj) => (obj?.priceFormatted ? `${label}: ${obj.priceFormatted} (${obj.changeFormatted || ''})` : null);
  const parts = [];
  const isIndiaTopic = ['indian-markets', 'india'].includes(deskSlug)
    || /\b(india|indian|nse|bse|sebi|rbi|rupee|inr|dalal|nifty|sensex|mumbai|delhi|modi)\b/i.test(eventText);

  if (isIndiaTopic) {
    const sx = fmtIdx('SENSEX', sensex);
    const nf = fmtIdx('NIFTY 50', nifty);
    if (sx) parts.push(sx);
    if (nf) parts.push(nf);
    if (Number.isFinite(m.usdInr)) parts.push(`USD/INR: ₹${m.usdInr}`);
    if (flows.fiiNetFormatted && flows.diiNetFormatted) {
      parts.push(`Latest Cash Flows (${flows.asOfDate || 'NSE'}): FII ${flows.fiiNetFormatted}, DII ${flows.diiNetFormatted}`);
    }
    if (Number.isFinite(m.india10y)) parts.push(`India 10Y G-Sec: ${m.india10y}%`);
  }

  if (!isIndiaTopic && ['stocks-and-equities', 'macro-and-banking', 'banking-and-fintech', 'private-equity-and-vc', 'commercial-real-estate', 'global-trade', 'ai-and-frontier-tech', 'trending', 'policy-and-ratecuts'].includes(deskSlug)) {
    const sp = fmtIdx('S&P 500', spx);
    const nq = fmtIdx('NASDAQ', ndx);
    if (sp) parts.push(sp);
    if (nq && deskSlug === 'ai-and-frontier-tech') parts.push(nq);
    if (Number.isFinite(m.us10y)) parts.push(`US 10Y Yield: ${m.us10y}%`);
  }

  if (['energy-and-commodities', 'macro-and-banking', 'indian-markets', 'global-trade'].includes(deskSlug)) {
    if (m.gold?.price) parts.push(`Gold: $${Number(m.gold.price).toLocaleString('en-US')}/oz`);
    if (m.oil?.price) parts.push(`WTI Crude: $${Number(m.oil.price).toFixed(2)}/bbl`);
  }

  if (deskSlug === 'crypto-and-digital-assets') {
    if (crypto.totalMarketCap) {
      const chg = typeof crypto.marketCapChange24h === 'number' ? ` (${crypto.marketCapChange24h >= 0 ? '+' : ''}${crypto.marketCapChange24h}%)` : '';
      parts.push(`Crypto Total MCap: ${crypto.totalMarketCap}${chg}`);
    }
    if (crypto.btcDominance) parts.push(`BTC Dominance: ${crypto.btcDominance}`);
    const sent = telemetry.kpis?.find(k => k.id === 'sentiment');
    if (sent?.value) parts.push(`Crypto Sentiment: ${sent.value}`);
  }

  return parts.slice(0, 4).join(' | ');
}

// 2. Call Gemini AI to synthesize the real event into crisp, clear, readable reporting
const CLAIM_STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'as', 'by', 'is', 'are',
  'was', 'were', 'be', 'been', 'with', 'from', 'that', 'this', 'its', 'it', 'over', 'into',
  'after', 'amid', 'new', 'how', 'why', 'what', 'who', 'can', 'will', 'more', 'most', 'says',
  'said', 'rose', 'fell', 'drop', 'dropped', 'jump', 'jumped', 'slumped', 'surged', 'per', 'cent',
  'percent', 'about', 'around', 'nearly', 'under', 'according', 'while', 'which', 'their', 'they',
  'price', 'prices', 'market', 'markets', 'trading', 'traded', 'report', 'reported', 'company',
  'global', 'today', 'year', 'years', 'month', 'months', 'week', 'day', 'higher', 'lower', 'level', 'levels'
]);

const ENTITY_ALIASES = {
  oil: ['oil', 'crude', 'brent', 'wti'],
  crude: ['oil', 'crude', 'brent', 'wti'],
  brent: ['brent', 'crude', 'oil'],
  wti: ['wti', 'crude', 'oil'],
  btc: ['btc', 'bitcoin'],
  bitcoin: ['bitcoin', 'btc'],
  eth: ['eth', 'ethereum'],
  ethereum: ['ethereum', 'eth'],
  stock: ['stock', 'stocks', 'share', 'shares'],
  stocks: ['stock', 'stocks', 'share', 'shares'],
  share: ['stock', 'stocks', 'share', 'shares'],
  shares: ['stock', 'stocks', 'share', 'shares']
};

function extractEntityTokens(text) {
  return [...new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 3 && !/^\d+$/.test(w) && !CLAIM_STOP_WORDS.has(w))
  )];
}

const FINANCIAL_ADVICE_RX = /\b(?:you\s+should|we\s+(?:advise|recommend|urge)\s+(?:you\s+)?to|investors\s+(?:should|must))\s+(?:buy|sell|short|invest\s+in)\b|\b(?:guaranteed\s+(?:returns?|profits?|gains?)|risk[-\s]?free\s+(?:returns?|profits?|gains?))\b/i;
const DEFAMATION_ACCUSATION_RX = /\b(?:fraudster|scammer|embezzled|money\s+laundering|insider\s+trading|ponzi|bribery|con\s+artist|fraud|defrauded|corrupt(?:ion)?)\b/i;
const DEFAMATION_ATTRIBUTION_RX = /\b(?:alleged(?:ly)?|accused|charges?|charged|lawsuit|complaint|prosecutors?|regulators?|court|police|cbi|sebi|sec|doj|ftc|indicted|filing|according\s+to|reportedly|investigation|probe|sued|settlement)\b/i;

export function verifyArticleClaimsAndSource({ headlineText, cleanBody, takeaways = [], realItem, marketContextNote = '' }) {
  if (!realItem?.sourceUrl || !/^https?:\/\//i.test(realItem.sourceUrl) || /news\.google\.com/i.test(realItem.sourceUrl) || !realItem?.sourceName) {
    return { ok: false, reason: 'Missing usable direct publisher URL or source name' };
  }
  const plainBody = cleanHtml(cleanBody);
  const bodyWords = countPlainWords(plainBody);
  if (bodyWords < 250) {
    return { ok: false, reason: `Thin body (${bodyWords} words < 250 minimum)` };
  }
  if (SYNTHETIC_FILLER_RX.test(`${headlineText} ${plainBody}`)) {
    return { ok: false, reason: 'Matched disallowed synthetic/filler phrasing' };
  }
  if (FINANCIAL_ADVICE_RX.test(`${headlineText} ${plainBody}`)) {
    return { ok: false, reason: 'Disallowed personalized financial advice or guaranteed-return claim' };
  }

  // Libel/defamation safety check: high-risk fraud/crime terms require explicit official or source attribution
  const fullStoryText = `${headlineText}. ${plainBody}`;
  const fullHasAttribution = DEFAMATION_ATTRIBUTION_RX.test(`${headlineText} ${realItem.rawHeadline || ''} ${plainBody.slice(0, 400)}`);
  for (const sent of fullStoryText.split(/(?<=[.!?])\s+|\n+/)) {
    if (DEFAMATION_ACCUSATION_RX.test(sent) && !DEFAMATION_ATTRIBUTION_RX.test(sent) && !fullHasAttribution) {
      return { ok: false, reason: 'Unattributed high-risk accusation held for defamation safety' };
    }
  }

  // Evaluate each source/telemetry segment independently so a headline entity can never
  // lend false support to an unrelated number in the body/snippet.
  const segments = [
    realItem.rawHeadline || '',
    realItem.snippet || '',
    realItem.fullContext || '',
    marketContextNote || ''
  ]
    .map(s => String(s || '').replace(/,/g, '').trim())
    .filter(Boolean);

  const segmentHits = segments.map(seg => ({
    textLower: seg.toLowerCase(),
    nums: [...seg.matchAll(/\d+(?:\.\d+)?/g)]
      .map(m => ({ val: Number(m[0]), index: m.index || 0 }))
      .filter(m => Number.isFinite(m.val))
  }));

  const claimSentences = [
    ...plainBody.split(/(?<=[.!?])\s+|\n+/),
    ...(takeaways || []).map(cleanHtml)
  ].map(s => s.trim()).filter(Boolean);

  const supportedFigures = [];
  const unsupported = [];
  for (const sent of claimSentences) {
    const cleanSent = sent.replace(/,/g, '');
    const tokens = cleanSent.match(/(?:[$₹€£]\s?\d+(?:\.\d+)?|\b\d+(?:\.\d+)?%)/g);
    if (!tokens || !tokens.length) continue;

    const sentEntities = extractEntityTokens(cleanSent);
    for (const token of tokens) {
      const numMatch = token.match(/\d+(?:\.\d+)?/);
      if (!numMatch) continue;
      const val = Number(numMatch[0]);
      if (!Number.isFinite(val)) continue;

      let passageSupported = false;
      if (sentEntities.length > 0) {
        for (const seg of segmentHits) {
          const hits = seg.nums.filter(g =>
            Math.abs(g.val - val) <= 0.15
            || Math.abs(g.val * 1000 - val) <= 5
            || Math.abs(val * 1000 - g.val) <= 5
          );
          for (const hit of hits) {
            const winStart = Math.max(0, hit.index - 160);
            const winEnd = Math.min(seg.textLower.length, hit.index + 160);
            const localWindow = seg.textLower.slice(winStart, winEnd);
            const localMatches = sentEntities.some(tok => {
              const variants = ENTITY_ALIASES[tok] || [tok];
              return variants.some(v => new RegExp(`\\b${v}\\b`, 'i').test(localWindow));
            });
            if (localMatches) {
              passageSupported = true;
              break;
            }
          }
          if (passageSupported) break;
        }
      }

      if (passageSupported) {
        if (!supportedFigures.includes(token)) supportedFigures.push(token);
      } else if (!unsupported.includes(token)) {
        unsupported.push(token);
      }
    }
  }

  if (unsupported.length > 0) {
    return { ok: false, reason: `Claim figure(s) lack local entity-matched support in source/telemetry: ${unsupported.slice(0, 4).join(', ')}` };
  }

  // Non-numerical topic grounding: ensure draft stays anchored to the source entities/topic
  const sourceEntityPool = extractEntityTokens(`${realItem.rawHeadline || ''} ${realItem.snippet || ''} ${realItem.fullContext || ''}`);
  if (sourceEntityPool.length > 0) {
    const bodyLower = `${headlineText || ''} ${plainBody}`.toLowerCase();
    const matchedTopic = sourceEntityPool.some(tok => {
      const variants = ENTITY_ALIASES[tok] || [tok];
      return variants.some(v => new RegExp(`\\b${v}\\b`, 'i').test(bodyLower));
    });
    if (!matchedTopic) {
      return { ok: false, reason: 'Topic drift: body lacks grounded source entity overlap' };
    }
  }

  // Strict anti-copying copyright protection: block >= 50% copied long sentences OR any >= 25-word verbatim chunk
  const srcClean = cleanHtml(`${realItem.snippet || ''} ${realItem.fullContext || ''}`);
  const bodyLower = plainBody.toLowerCase().replace(/\s+/g, ' ');
  const srcLongSents = srcClean
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim().toLowerCase())
    .filter(s => countPlainWords(s) >= 10);
  if (srcLongSents.length >= 2) {
    const copiedCount = srcLongSents.filter(s => bodyLower.includes(s)).length;
    if (copiedCount / srcLongSents.length >= 0.5) {
      return { ok: false, reason: 'Excessive verbatim snippet overlap without original synthesis' };
    }
  }
  const srcWords = srcClean.toLowerCase().split(/\s+/).filter(Boolean);
  if (srcWords.length >= 20) {
    for (let i = 0; i <= srcWords.length - 20; i += 3) {
      const chunk = srcWords.slice(i, i + 20).join(' ');
      if (chunk.length >= 85 && bodyLower.includes(chunk)) {
        return { ok: false, reason: 'Held for 20+ word verbatim source copy (copyright safety)' };
      }
    }
  }

  return { ok: true, checkedFigures: supportedFigures.slice(0, 12), bodyWords };
}

const DESK_EDITORIAL_STANDARDS = {
  'trending': 'Cross-asset & breaking news desk: require named wire/publisher confirmation, clear why-it-matters impact, and exact event scope without hype.',
  'stocks-and-equities': 'Focus on earnings drivers, valuation multiples, broker notes, and sector rotation; cite exact tickers and brokerage/exchange sources.',
  'indian-markets': 'Anchor to BSE/NSE moves, RBI/SEBI policy, FII/DII flows, or quarterly corporate earnings with concrete INR/index benchmarks.',
  'crypto-and-digital-assets': 'Prioritize spot ETF flows, protocol/security updates, and named regulatory filings over price hype.',
  'macro-and-banking': 'Explain rate, inflation, yield, and credit transmission plainly with named central bank or statistical agency context.',
  'policy-and-ratecuts': 'Cite exact central bank, ministry, or regulator decisions, timelines, and rate/yield impact.',
  'energy-and-commodities': 'Tie supply, OPEC+, shipping, or demand shifts directly to Brent/WTI crude, gas, metals, or agricultural benchmarks.',
  'ai-and-frontier-tech': 'Focus on enterprise adoption, hardware capex, product launches, or disclosed deal figures rather than marketing slogans.',
  'private-equity-and-vc': 'Require named fund/founder/acquirer announcements, disclosed deal size or stage, and strategic thesis context.',
  'commercial-real-estate': 'Verify property type, market/city, transaction or leasing metrics, and REIT/debt impact.',
  'banking-and-fintech': 'Cite bank filings, regulator notices (RBI/SEC/FDIC), or verified payment/credit product announcements.',
  'global-trade': 'Highlight tariffs, supply-chain rerouting, trade balances, and bilateral agreements using cited official/agency numbers.',
  'india': 'Ground national policy, courts, infrastructure, and civic stories in official ministry/court notices or established national wires.',
  'world': 'Attribute diplomatic, legislative, and geopolitical developments to named governments, international bodies, or direct wire dispatches.',
  'cricket-and-sports': 'Lead with verified scorecards, match/tournament stakes, player milestones, and official board/league context.',
  'auto': 'Cite automaker specifications, pricing, safety/regulatory approvals, and launch timelines directly from official/industry releases.',
  'education-and-careers': 'Ground exam schedules, cutoffs, admissions, and hiring trends in official university, board, or institutional notices.',
  default: 'State clearly what happened, who confirmed it, which numbers matter, and what tangible milestone comes next.'
};

export const geminiRunTracker = {
  maxCalls: Math.max(5, parseInt(process.env.GEMINI_RUN_CALL_CAP, 10) || 65),
  calls: 0,
  successes: 0,
  quotaHits: 0,
  skippedByCap: 0,
  hardQuotaStop: false,
  reset(cap = Math.max(5, parseInt(process.env.GEMINI_RUN_CALL_CAP, 10) || 65)) {
    this.maxCalls = cap;
    this.calls = 0;
    this.successes = 0;
    this.quotaHits = 0;
    this.skippedByCap = 0;
    this.hardQuotaStop = false;
  }
};

export async function callGeminiJson({ apiKey, prompt, temperature = 0.45, validate, maxRetries = 2 }) {
  if (!apiKey) return null;
  if (geminiRunTracker.hardQuotaStop || geminiRunTracker.calls >= geminiRunTracker.maxCalls) {
    geminiRunTracker.skippedByCap++;
    return null;
  }

  const models = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
  for (const model of models) {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      if (geminiRunTracker.hardQuotaStop || geminiRunTracker.calls >= geminiRunTracker.maxCalls) {
        geminiRunTracker.skippedByCap++;
        return null;
      }
      geminiRunTracker.calls++;
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          signal: AbortSignal.timeout(25000),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature,
              maxOutputTokens: 8192,
              topP: 0.95
            }
          })
        });

        if (res.status === 429 || res.status === 503) {
          geminiRunTracker.quotaHits++;
          const errText = await res.text().catch(() => '');
          if (/exceeded your current quota|quota.*exhausted/i.test(errText) || geminiRunTracker.quotaHits >= 4) {
            geminiRunTracker.hardQuotaStop = true;
            console.warn('🛑 Gemini quota threshold reached for this run — halting further API retries safely.');
            return null;
          }
          await new Promise(r => setTimeout(r, 2000 * (attempt + 1)));
          continue;
        }
        if (!res.ok) break;

        const data = await res.json();
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const cleaned = rawText.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
          const parsed = JSON.parse(cleaned);
          if (!validate || validate(parsed)) {
            geminiRunTracker.successes++;
            return parsed;
          }
        }
        break;
      } catch {
        if (attempt + 1 < maxRetries) await new Promise(r => setTimeout(r, 1200));
      }
    }
  }
  return null;
}

const SENSATIONAL_HEADLINE_RX = /(?:\b(?:shocking|bombshell|unbelievable|guaranteed|miracle|skyrocket(?:s|ing)?|get rich|you won'?t believe|insane|massive crash warning)\b|!!+)/i;

/**
 * Second-pass Managing Editor / Chief-Editor review.
 * Checks tone, clickbait restraint, non-numerical claim fidelity, and value-add beyond source paraphrase.
 * Note: An AI editor pass NEVER flips `humanReviewed` to true; `humanReviewed` stays false unless explicitly signed off by a human.
 */
export async function evaluateChiefEditorDraft({ synthesized, realItem, desk, marketContextNote = '', apiKey = null, editorialMemory = null }) {
  const title = cleanHeadline(synthesized?.title || realItem?.rawHeadline || '');
  const reviewedAt = new Date().toISOString();

  if (!title || SENSATIONAL_HEADLINE_RX.test(title)) {
    return {
      ok: false,
      verdict: 'HOLD',
      reason: 'Chief Editor pre-screen held sensational/clickbait headline phrasing',
      reviewRecord: {
        engine: 'deterministic-chief-editor-prescreen',
        verdict: 'HOLD',
        reviewedAt
      }
    };
  }

  const pCount = (String(synthesized?.content || '').match(/<p\b/gi) || []).length;
  const h2Count = (String(synthesized?.content || '').match(/<h2\b/gi) || []).length;
  if (pCount < 2 && (!Array.isArray(synthesized?.takeaways) || synthesized.takeaways.length < 2)) {
    return {
      ok: false,
      verdict: 'HOLD',
      reason: `Chief Editor pre-screen held under-structured draft (paragraphs=${pCount}, headings=${h2Count})`,
      reviewRecord: {
        engine: 'deterministic-chief-editor-prescreen',
        verdict: 'HOLD',
        reviewedAt
      }
    };
  }

  if (!apiKey || cliArgs['no-ai'] || cliArgs['skip-editor-review']) {
    return {
      ok: true,
      verdict: 'APPROVE',
      draft: synthesized,
      reviewRecord: {
        engine: 'deterministic-gate-only',
        verdict: 'APPROVE',
        notes: 'Passed deterministic Chief Editor pre-screen and claim-grounding checks (no LLM second pass requested)',
        reviewedAt
      }
    };
  }

  const deskRule = DESK_EDITORIAL_STANDARDS[desk?.slug] || DESK_EDITORIAL_STANDARDS.default;
  const lessonPrompt = buildAdaptiveLessonPrompt(editorialMemory, desk?.slug);
  const factContext = realItem?.fullContext || realItem?.snippet || '';
  const editorPrompt = `
You are the Editor-in-Chief / Managing Editor of TRINITY9 (Financial Times & Bloomberg standards).
Review this AI-drafted article strictly as a skeptical senior human editor before it reaches readers.

DESK: ${desk?.name || 'General'} (${desk?.slug || 'news'})
DESK STANDARD: ${deskRule}${lessonPrompt}
SOURCE PUBLISHER: ${realItem?.sourceName || 'Wire'}
RAW HEADLINE: "${realItem?.rawHeadline || ''}"
VERIFIED SOURCE FACTS: "${factContext}"
${marketContextNote ? `VERIFIED MARKET SNAPSHOT: "${marketContextNote}"` : ''}

DRAFT TO REVIEW:
- TITLE: "${synthesized.title}"
- SUBTITLE: "${synthesized.subtitle || ''}"
- TAKEAWAYS: ${JSON.stringify(synthesized.takeaways || [])}
- HTML CONTENT: ${synthesized.content}

YOUR EDITORIAL CHECKLIST:
1. Non-numerical factual accuracy: Does the draft invent ANY quote, executive reaction, analyst opinion, timeline, cause-effect leap, or policy claim not supported by the verified source facts?
2. Desk standard & value-add: Does it give the reader clear context ("What Happened" + "Why It Matters" + "What Happens Next") beyond shallow headline rewording?
3. Tone & headline discipline: Clean, sharp, trustworthy human journalism. Reject clickbait or robotic AI clichés.
4. Preserve accuracy: If minor edits improve clarity, precision, or tone, choose "REVISE" and return cleaned fields (NEVER invent new numbers!). If the core source is thin, ambiguous, speculative, or unreliable, choose "HOLD".

Return ONLY raw JSON:
{
  "verdict": "APPROVE" | "REVISE" | "HOLD",
  "factualIntegrity": 1-10,
  "valueAdd": 1-10,
  "clarity": 1-10,
  "reason": "Brief 1-sentence editorial note",
  "revisedTitle": "Optional only if REVISE",
  "revisedSubtitle": "Optional only if REVISE (<155 chars)",
  "revisedTakeaways": ["Optional 3 items if REVISE"],
  "revisedContent": "Optional full sanitized HTML if REVISE"
}
`;

  const critique = await callGeminiJson({
    apiKey,
    prompt: editorPrompt,
    temperature: 0.2,
    validate: p => p && ['APPROVE', 'REVISE', 'HOLD'].includes(String(p.verdict || '').toUpperCase())
  });

  if (!critique) {
    return {
      ok: true,
      verdict: 'APPROVE',
      draft: synthesized,
      reviewRecord: {
        engine: 'deterministic-fallback-after-timeout',
        verdict: 'APPROVE',
        notes: 'Chief Editor AI pass unavailable/timed out; verified via deterministic claim gate',
        reviewedAt
      }
    };
  }

  const verdict = String(critique.verdict || 'HOLD').toUpperCase();
  const factualScore = Number(critique.factualIntegrity) || 0;
  const valueScore = Number(critique.valueAdd) || 0;
  const clarityScore = Number(critique.clarity) || 0;

  if (verdict === 'HOLD' || (factualScore > 0 && factualScore < 7) || (valueScore > 0 && valueScore < 6)) {
    return {
      ok: false,
      verdict: 'HOLD',
      reason: `Chief Editor AI pass held story (${critique.reason || `factual=${factualScore}, value=${valueScore}`})`,
      reviewRecord: {
        engine: 'gemini-chief-editor-v1',
        verdict: 'HOLD',
        scores: { factualIntegrity: factualScore, valueAdd: valueScore, clarity: clarityScore },
        notes: critique.reason || 'Held during editorial critique',
        reviewedAt
      }
    };
  }

  let finalDraft = synthesized;
  if (verdict === 'REVISE' && typeof critique.revisedContent === 'string' && critique.revisedContent.length > 300) {
    finalDraft = {
      ...synthesized,
      title: critique.revisedTitle || synthesized.title,
      subtitle: critique.revisedSubtitle || synthesized.subtitle,
      takeaways: Array.isArray(critique.revisedTakeaways) && critique.revisedTakeaways.length >= 2
        ? critique.revisedTakeaways
        : synthesized.takeaways,
      content: sanitizeArticleContent(critique.revisedContent)
    };
  }

  return {
    ok: true,
    verdict,
    draft: finalDraft,
    reviewRecord: {
      engine: 'gemini-chief-editor-v1',
      verdict,
      scores: { factualIntegrity: factualScore, valueAdd: valueScore, clarity: clarityScore },
      notes: critique.reason || 'Approved by Managing Editor pass',
      reviewedAt
    }
  };
}

async function synthesizeWithGemini(realEvent, desk, apiKey, todayStr, telemetry = null, editorialMemory = null) {
  const financeSlugs = new Set([
    'stocks-and-equities', 'macro-and-banking', 'indian-markets',
    'crypto-and-digital-assets', 'ai-and-frontier-tech', 'energy-and-commodities',
    'private-equity-and-vc', 'commercial-real-estate',
    'banking-and-fintech', 'policy-and-ratecuts', 'global-trade', 'trending'
  ]);
  const isFinance = financeSlugs.has(desk.slug);
  const deskRule = DESK_EDITORIAL_STANDARDS[desk.slug] || DESK_EDITORIAL_STANDARDS.default;
  const lessonPrompt = buildAdaptiveLessonPrompt(editorialMemory, desk.slug);
  const marketContextNote = buildDeskMarketContext(telemetry, desk.slug, `${realEvent.rawHeadline || ''} ${realEvent.snippet || ''}`);
  const marketPromptLine = marketContextNote
    ? `\nLIVE VERIFIED MARKET SNAPSHOT (today — use ONLY 1-2 numbers if directly relevant to this story, never force unrelated tickers): ${marketContextNote}\n`
    : '';

  const factContext = realEvent.fullContext || realEvent.snippet;
  const prompt = isFinance ? `
You are writing for TRINITY9 under the ${desk.name} desk.
DESK STANDARD: ${deskRule}${lessonPrompt}

A real verified event just broke:
HEADLINE: "${realEvent.rawHeadline}"
SOURCE / PUBLISHER: "${realEvent.sourceName || 'Primary wire report'}"
VERIFIED FACTS: "${factContext}"
DATE: ${todayStr}${marketPromptLine}
TASK:
Write a clear, sharp, easy-to-read story (340 to 460 words) that an everyday investor or curious reader understands on the first read.
Tone: straight-talking, natural, direct, and grounded — explain things in plain English like a smart friend breaking down the news. Avoid stiff corporate jargon (no "institutional liquidity rails", no "recalibration of forward models", no bloated filler).

STRICT RULES:
- Stick 100% to verified facts from above. Do NOT invent quotes, percentages, or price targets.
- Never give personalized buy/sell investment advice or promise guaranteed returns. For accusations, lawsuits, or fraud investigations, ALWAYS attribute explicitly (e.g., "regulators alleged", "according to the court filing") and never state unverified guilt as fact.
- Rewrite completely in original prose — never lift full paragraphs verbatim from the source.
- Use live snapshot numbers ONLY where they genuinely help explain the story (for example: USD/INR or Sensex in an India/RBI story, crude oil in an inflation story, crypto market cap in a crypto story). Keep it simple so numbers never confuse the reader.
- Attribute key claims, ratings, filings, or reporting sources transparently where relevant (e.g., citing the firm, official agency, or reporting outlet naturally in prose) while writing 100% original synthesis — never copy source sentences verbatim.
- Explicitly add original value beyond summarizing the headline: clarify what is independently verified from filings or primary reporting versus TRINITY9's cross-market significance, historical contrast, and second-order impact on consumers, sectors, or India/global flows.
- Short 1-3 sentence <p> paragraphs under four <h2> headings: <h2>What Happened</h2>, <h2>The Numbers That Matter</h2>, <h2>Why It Matters</h2>, and <h2>What to Watch Next</h2>. Use <strong> on key figures and names.
- Provide a clean subtitle under 155 characters, 3 short plain-English takeaways, 4-5 search keywords, and 3 concrete photo queries ("imageQueries").

Return ONLY a valid JSON object:
{
  "title": "Clear, high-interest headline under 92 characters",
  "subtitle": "Direct summary under 155 characters",
  "takeaways": ["Plain-English fact 1", "Plain-English fact 2", "What to watch next"],
  "seoKeywords": ["primary search phrase", "ticker or company keyword", "topic keyword 3", "topic keyword 4"],
  "imageQueries": ["Primary person/company/place", "Secondary scene/industry", "Third visual context"],
  "readTime": "3 min read",
  "content": "<p class=\\"lead-para\\">...</p><h2>What Happened</h2><p>...</p><p>...</p><h2>The Numbers That Matter</h2><p>...</p><h2>Why It Matters</h2><p>...</p><p>...</p><h2>What to Watch Next</h2><p>...</p>"
}
Return raw JSON only. Zero markdown backticks.
` : `
You are writing for TRINITY9 under the ${desk.name} desk.
DESK STANDARD: ${deskRule}${lessonPrompt}

A real verified news event just occurred:
HEADLINE: "${realEvent.rawHeadline}"
SOURCE / PUBLISHER: "${realEvent.sourceName || 'Primary wire report'}"
VERIFIED FACTS: "${factContext}"
DATE: ${todayStr}

TASK:
Write a crisp, 100% real, easy-to-read news report (320 to 440 words) with short 1-3 sentence paragraphs anyone can read fast on their phone.
Tone: clear, direct, conversational, and factual — zero fluff, zero hype, zero clickbait.

STRICT RULES:
- Stick strictly to verified facts — do NOT invent quotes or statistics.
- Attribute key statements or reports accurately (citing the agency, institution, or reporting outlet naturally in prose) while rewriting completely in original words.
- Add genuine reporting context beyond a wire rewrite: explain clearly what is confirmed by named sources/official bodies, why this development matters in the broader trend, and what concrete impact readers should watch next.
- Format cleanly: <p class="lead-para"> followed by short <p> paragraphs under four <h2> headings: <h2>What Happened</h2>, <h2>Key Details</h2>, <h2>Why It Matters</h2>, and <h2>What Happens Next</h2>. Use <strong> on key names/places.
- Provide a clear subtitle under 155 characters, 3 concise takeaways, and 3 concrete visual photo search phrases ("imageQueries").

Return ONLY a valid JSON object:
{
  "title": "Clear, engaging headline under 92 characters",
  "subtitle": "Direct summary under 155 characters",
  "takeaways": ["Key fact 1", "Key fact 2", "What to watch next"],
  "imageQueries": ["Primary person/place/institution", "Secondary scene/context", "Third visual context"],
  "readTime": "3 min read",
  "content": "<p class=\\"lead-para\\">...</p><h2>What Happened</h2><p>...</p><p>...</p><h2>Key Details</h2><p>...</p><h2>Why It Matters</h2><p>...</p><p>...</p><h2>What Happens Next</h2><p>...</p>"
}
Return raw JSON only. Zero markdown backticks.
`;

  return callGeminiJson({
    apiKey,
    prompt,
    temperature: 0.65,
    validate: parsed => Boolean(parsed && parsed.title && parsed.content && parsed.content.length > 300)
  });
}

function trimToWord(text, maxLen) {
  if (!text || text.length <= maxLen) return text || '';
  const cut = text.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim() + '…';
}

// 3. Clean, factual fallback synthesizer (zero invented statistics; requires real source text)
function autonomousSynthesize(realEvent, desk, todayStr, telemetry = null) {
  const headline = realEvent.rawHeadline;
  const snippet = (realEvent.fullContext || realEvent.snippet || '').trim();
  if (!snippet || snippet.length < 40) return null;
  const title = headline.length > 92 ? headline.slice(0, 89) + '...' : headline;

  const cleanDeck = trimToWord(snippet, 155);
  const leadBody = trimToWord(snippet, 420);

  const marketNote = buildDeskMarketContext(telemetry, desk.slug);
  const marketHtml = marketNote
    ? `<h2>Market Context Right Now</h2><p>Across live markets today (${todayStr}): <strong>${marketNote}</strong>.</p>`
    : '';

  const content = `
    <p class="lead-para">${leadBody}</p>
    <h2>What Happened</h2>
    <p><strong>${headline}</strong> was reported under the <strong>${desk.name}</strong> desk on ${todayStr}.</p>
    ${marketHtml}
    <h2>What to Watch Next</h2>
    <p>Readers can follow live market charts and verified follow-up updates as official numbers and statements are released.</p>
  `;

  return {
    title,
    subtitle: cleanDeck,
    readTime: '2 min read',
    takeaways: [
      trimToWord(leadBody, 140),
      marketNote ? `Market snapshot: ${marketNote}` : `Desk: ${desk.name}`,
      `Updated: ${todayStr}`
    ],
    content: sanitizeArticleContent(content)
  };
}

async function main() {
  console.log('\n🏛️  TRINITY MARKETS — Autonomous Daily Edition & Trending Synthesizer v3.0');
  console.log('================================================================================');

  const apiKey = getApiKey();
  if (apiKey) {
    console.log('✓ Gemini AI Key detected: Tailored bespoke analytical prose mode active.');
  } else {
    console.log('⚡ Autonomous Deep Institutional Synthesis active (Zero API key dependency).');
    console.log('   (To use Gemini AI directly, pass: --key=YOUR_KEY or set in .env)');
  }

  const todayStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });

  console.log(`📅 Today's Edition Date: ${todayStr}`);
  let targetDesks = IS_TRENDING_ONLY ? DESKS.filter(d => d.isTrendingDesk) : DESKS;
  if (cliArgs.desks) {
    const wanted = new Set(String(cliArgs.desks).split(',').map(s => s.trim()));
    targetDesks = DESKS.filter(d => wanted.has(d.slug));
  }
  console.log(`📡 Ingesting verified real-time trending news across ${targetDesks.length} global desks...\n`);

  const dataDir = path.join(ROOT_DIR, 'data');
  const liveTelemetry = loadLiveTelemetrySnapshot(dataDir);
  const editorialMemory = loadEditorialMemory(dataDir);
  const anomaliesSnap = liveTelemetry ? writeMarketAnomalies(detectMarketAnomalies(liveTelemetry), path.join(dataDir, 'market-anomalies.json')) : { anomalies: [] };
  if (liveTelemetry) {
    console.log(`📈 Live telemetry loaded (${liveTelemetry.updatedAt || 'active'}) · ${anomaliesSnap.anomalies.length} market anomaly trigger(s).`);
  }
  console.log(`🧠 Editorial memory loaded (cycles=${editorialMemory.totalCycles || 0}, globalLessons=${(editorialMemory.globalLessons || []).length}).`);
  const outputPath = path.join(dataDir, 'daily-edition.json');
  let existingArticles = [];
  if (fs.existsSync(outputPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
      if (Array.isArray(parsed)) {
        const seenTitleNorm = new Set();
        const cleaned = parsed.filter(a => {
          if (isAdSenseUnsafeOrExcluded(a)) return false;
          if (!hasValidSourceAttribution(a)) return false;
          if (countPlainWords(cleanHtml(a.content)) < 240) return false;
          const normKey = String(a.title || '').toLowerCase().replace(/^[^:]+:\s*/, '').replace(/[^a-z0-9]/g, '').slice(0, 48);
          if (normKey && seenTitleNorm.has(normKey)) return false;
          if (normKey) seenTitleNorm.add(normKey);
          return true;
        });
        if (cleaned.length !== parsed.length) {
          console.log(`🧹 Pruned ${parsed.length - cleaned.length} off-topic, duplicate, unsourced, or thin/synthetic articles from archive.`);
          if (process.argv.includes('--seo-only')) {
            const updatedArchive = cleaned.map((a, idx) => ({ ...a, isLead: idx === 0 }));
            fs.writeFileSync(outputPath, JSON.stringify(updatedArchive, null, 2), 'utf8');
            const metaPath = path.join(dataDir, 'daily-edition-meta.json');
            if (fs.existsSync(metaPath)) {
              try {
                const prevMeta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
                fs.writeFileSync(metaPath, JSON.stringify({
                  ...prevMeta,
                  articleCount: updatedArchive.length,
                  trendingCount: updatedArchive.filter(a => a.isTrending).length
                }, null, 2), 'utf8');
              } catch { }
            }
          }
        }
        existingArticles = cleaned;
      }
    } catch { }
  }

  if (process.argv.includes('--seo-only')) {
    writeDailyEditionIndex(existingArticles, dataDir);
    const refreshTarget = process.argv.includes('--refresh-html') ? existingArticles : [];
    generateSeoFiles(existingArticles, DESKS, refreshTarget);
    console.log(`✅ SEO Refresh Complete: daily-edition-index.json, archive.html, sitemap.xml, news-sitemap.xml, rss.xml (${existingArticles.length} articles${refreshTarget.length ? `, ${refreshTarget.length} HTML pages rebuilt` : ''}).`);
    return;
  }

  if (cliArgs.approve) {
    const slugArg = String(cliArgs.approve).trim();
    const reviewer = String(cliArgs.reviewer || 'Tanvir Khan').trim();
    const targetIdx = existingArticles.findIndex(a => (a.slug || a.id) === slugArg);
    if (targetIdx === -1) {
      console.error(`❌ Article not found for approval: ${slugArg}`);
      process.exit(1);
    }
    const target = existingArticles[targetIdx];
    target.sourceRecord = {
      ...(target.sourceRecord || {}),
      humanReviewed: true,
      humanReviewer: reviewer,
      humanReviewedAt: new Date().toISOString()
    };
    fs.writeFileSync(outputPath, JSON.stringify(existingArticles, null, 2), 'utf8');
    console.log(`✅ Recorded human editorial approval by ${reviewer} for: ${target.slug || target.id}`);
    return;
  }

  const allArticles = [];
  const heldDrafts = [];
  const editorialOutcomes = [];
  const revisedOutcomes = [];
  geminiRunTracker.reset();
  const usedImagesInEdition = new Set(existingArticles.map(a => a.image).filter(Boolean));
  const globalSeenHeadlines = new Set();
  const globalSeenTokenSets = [];
  for (const prev of existingArticles) {
    if (prev.title) {
      globalSeenHeadlines.add(prev.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 42));
      globalSeenTokenSets.push(extractHeadlineTokens(prev.title));
    }
    if (prev.verifiedSourceEvent) {
      globalSeenHeadlines.add(prev.verifiedSourceEvent.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 42));
      globalSeenTokenSets.push(extractHeadlineTokens(prev.verifiedSourceEvent));
    }
  }
  let totalCount = 0;
  let trendingCount = 0;
  const deskSummary = [];

  if (cliArgs.movers) {
    const moverDesks = new Set(['trending', 'stocks-and-equities', 'indian-markets', 'energy-and-commodities', 'crypto-and-digital-assets']);
    targetDesks = DESKS.filter(d => moverDesks.has(d.slug));
  }

  for (let i = 0; i < targetDesks.length; i++) {
    const desk = targetDesks[i];
    console.log(`[${i + 1}/${targetDesks.length}] Scanning live wire for: ${desk.name}...`);

    const deskAnomalyQueries = (anomaliesSnap.anomalies || [])
      .filter(a => a.deskSlug === desk.slug || (desk.slug === 'trending' && a.severity === 'HIGH'))
      .slice(0, 2)
      .map(a => `${a.name} ${a.symbol.replace(/\.NS$/i, '')} stock news`);

    const realNewsItems = await scrapeNewsItems(desk, desk.articleCount, globalSeenHeadlines, globalSeenTokenSets, editorialMemory, deskAnomalyQueries);
    console.log(`    ↳ Found ${realNewsItems.length} verified real breaking events.`);

    let deskArticlesCount = 0;

    // Synthesize items in throttled batches of 2 with retry so Gemini rate limits don't drop articles
    const synthesizedList = [];
    let aiSuccessCount = 0;
    for (let k = 0; k < realNewsItems.length; k += 2) {
      const batch = realNewsItems.slice(k, k + 2);
      const batchResults = await Promise.all(batch.map(async (realItem, offset) => {
        const j = k + offset;
        let synthesized = null;
        if (apiKey && !cliArgs['no-ai']) {
          synthesized = await synthesizeWithGemini(realItem, desk, apiKey, todayStr, liveTelemetry, editorialMemory);
          if (synthesized) aiSuccessCount++;
          else if (existingArticles.length > 0) return null; // Skip short fallback stubs when archive already exists
        }
        if (!synthesized) {
          synthesized = autonomousSynthesize(realItem, desk, todayStr, liveTelemetry);
        }
        if (!synthesized) return null;
        return { realItem, synthesized, j };
      }));
      synthesizedList.push(...batchResults.filter(Boolean));
      if (k + 2 < realNewsItems.length) {
        await new Promise(r => setTimeout(r, 350));
      }
    }
    console.log(`    ↳ Synthesized ${synthesizedList.length} articles (${aiSuccessCount} Gemini AI, ${synthesizedList.length - aiSuccessCount} fallback).`);

    for (const { realItem, synthesized, j } of synthesizedList) {
      const marketContextNote = buildDeskMarketContext(liveTelemetry, desk.slug, `${realItem.rawHeadline || ''} ${realItem.snippet || ''}`);
      const editorPass = await evaluateChiefEditorDraft({
        synthesized,
        realItem,
        desk,
        marketContextNote,
        apiKey,
        editorialMemory
      });
      if (!editorPass.ok) {
        const heldTitle = cleanHeadline(synthesized.title || realItem.rawHeadline);
        console.log(`  [CHIEF EDITOR HOLD] ${editorPass.reason}: ${heldTitle}`);
        heldDrafts.push({
          title: heldTitle,
          desk: desk.slug,
          reason: editorPass.reason,
          sourceUrl: realItem.sourceUrl,
          heldAt: new Date().toISOString()
        });
        editorialOutcomes.push({
          deskSlug: desk.slug,
          verdict: 'HOLD',
          reason: editorPass.reason,
          scores: editorPass.reviewRecord?.scores,
          sourceUrl: realItem.sourceUrl,
          sourceName: realItem.sourceName
        });
        continue;
      }

      const reviewedDraft = editorPass.draft || synthesized;
      const headlineText = cleanHeadline(reviewedDraft.title || realItem.rawHeadline);
      const candidateBody = sanitizeArticleContent(reviewedDraft.content);
      const gateCheck = verifyArticleClaimsAndSource({
        headlineText,
        cleanBody: candidateBody,
        takeaways: reviewedDraft.takeaways || [],
        realItem,
        marketContextNote
      });
      if (!gateCheck.ok) {
        console.log(`  [GATE HOLD] ${gateCheck.reason}: ${headlineText}`);
        heldDrafts.push({
          title: headlineText,
          desk: desk.slug,
          reason: gateCheck.reason,
          sourceUrl: realItem.sourceUrl,
          heldAt: new Date().toISOString()
        });
        editorialOutcomes.push({
          deskSlug: desk.slug,
          verdict: 'HOLD',
          reason: gateCheck.reason,
          scores: editorPass.reviewRecord?.scores,
          sourceUrl: realItem.sourceUrl,
          sourceName: realItem.sourceName
        });
        continue;
      }

      const outcomeRecord = {
        deskSlug: desk.slug,
        title: headlineText,
        verdict: editorPass.verdict || 'APPROVE',
        reason: editorPass.reviewRecord?.notes || '',
        scores: editorPass.reviewRecord?.scores,
        sourceUrl: realItem.sourceUrl,
        sourceName: realItem.sourceName
      };
      editorialOutcomes.push(outcomeRecord);
      if (outcomeRecord.verdict === 'REVISE') {
        revisedOutcomes.push(outcomeRecord);
      }

      totalCount++;
      deskArticlesCount++;

      const imageSet = await resolveArticleImageSet(
        headlineText,
        desk.slug,
        usedImagesInEdition,
        reviewedDraft.imageQueries || synthesized.imageQueries || []
      );
      const img = imageSet.heroUrl;
      const cleanBody = injectInlineFigures(candidateBody, imageSet.inline);

      const isLead = (totalCount === 1);
      const isTrending = desk.isTrendingDesk || j === 0 || totalCount <= 8;
      if (isTrending) trendingCount++;

      const seoKeywords = extractSeoKeywords(headlineText, desk.name, reviewedDraft.seoKeywords || synthesized.seoKeywords || []);
      const publishedIso = (realItem.date instanceof Date && !isNaN(realItem.date))
        ? realItem.date.toISOString()
        : new Date().toISOString();
      const cleanSub = cleanHtml(reviewedDraft.subtitle);

      const article = {
        id: `art-live-${Date.now()}-${totalCount}`,
        slug: slugify(reviewedDraft.title || realItem.rawHeadline),
        isLead: isLead,
        isTrending: isTrending,
        clickScore: realItem.clickScore || 75,
        trendingScore: null,
        trendingRank: isTrending ? totalCount : null,
        trendingBadge: isTrending ? 'BREAKING WIRE' : null,
        trendingVelocity: null,
        title: headlineText,
        seoTitle: `${headlineText.slice(0, 58)}${headlineText.length > 58 ? '…' : ''} | TRINITY9`,
        metaDescription: cleanSub.slice(0, 158),
        subtitle: cleanSub,
        category: desk.name,
        categorySlug: desk.slug,
        region: desk.region,
        author: {
          name: 'TRINITY Editorial Desk',
          role: `${desk.name} Bureau`,
          avatar: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=150&auto=format&fit=crop&q=80'
        },
        date: todayStr,
        publishedIso: publishedIso,
        readTime: reviewedDraft.readTime || synthesized.readTime || '5 min read',
        image: img,
        inlineImages: imageSet.inline,
        caption: `TRINITY9 · ${desk.name} Desk`,
        tags: seoKeywords,
        takeaways: (reviewedDraft.takeaways || []).map(t => cleanHtml(t)),
        content: cleanBody,
        verifiedSourceEvent: cleanHeadline(realItem.rawHeadline),
        sourceAttribution: {
          publisher: realItem.sourceName || undefined,
          url: realItem.sourceUrl || undefined
        },
        sourceRecord: {
          publisher: realItem.sourceName,
          url: realItem.sourceUrl,
          publishedIso,
          checkedFigures: gateCheck.checkedFigures || [],
          deskStandard: DESK_EDITORIAL_STANDARDS[desk.slug] || DESK_EDITORIAL_STANDARDS.default,
          addedContext: marketContextNote ? 'Primary reporting paired with live market telemetry and structured takeaways' : 'Structured synthesis with source attribution and key takeaways',
          editorialWorkflow: 'ai-two-pass-chief-editor-plus-claim-gate',
          chiefEditorReview: editorPass.reviewRecord || undefined,
          humanReviewed: false
        }
      };

      allArticles.push(article);
    }

    deskSummary.push({ desk: desk.name, count: deskArticlesCount });

    // Brief polite pause between desk queries
    await new Promise(r => setTimeout(r, 400));
  }

  // Ensure output directory exists
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  recordEditorialOutcomes(editorialMemory, editorialOutcomes);
  await distillKnowledgeFromRun({
    memory: editorialMemory,
    heldDrafts,
    revisedOutcomes,
    publishedCount: allArticles.length,
    apiKey: (!cliArgs['no-ai'] ? apiKey : null),
    callGeminiJson
  });
  saveEditorialMemory(dataDir, editorialMemory);

  if (heldDrafts.length > 0) {
    const heldPath = path.join(dataDir, 'held-drafts.json');
    let prevHeld = [];
    try {
      if (fs.existsSync(heldPath)) prevHeld = JSON.parse(fs.readFileSync(heldPath, 'utf8')) || [];
    } catch { }
    fs.writeFileSync(heldPath, JSON.stringify([...heldDrafts, ...prevHeld].slice(0, 50), null, 2), 'utf8');
  }

  if (allArticles.length === 0) {
    const existingFile = path.join(dataDir, 'daily-edition.json');
    if (fs.existsSync(existingFile)) {
      console.warn('\n⚠️ Generation produced 0 new articles. Preserving existing daily edition (editorial memory updated).');
      process.exit(0);
    } else {
      console.error('\n❌ No articles could be generated.');
      process.exit(1);
    }
  }

  const MAX_ROLLING_ARTICLES = parseInt(process.env.MAX_ARCHIVE_ARTICLES, 10) || 1000;
  const seenSlugs = new Set();
  const mergedArticles = [];
  for (const article of [...allArticles, ...existingArticles]) {
    if (!hasValidSourceAttribution(article)) continue;
    const key = article.slug || article.id;
    if (!key || seenSlugs.has(key)) continue;
    seenSlugs.add(key);
    mergedArticles.push({
      ...article,
      isLead: mergedArticles.length === 0
    });
    if (mergedArticles.length >= MAX_ROLLING_ARTICLES) break;
  }

  fs.writeFileSync(outputPath, JSON.stringify(mergedArticles, null, 2), 'utf8');
  writeDailyEditionIndex(mergedArticles, dataDir);

  const metaPath = path.join(dataDir, 'daily-edition-meta.json');
  const metadata = {
    generatedAt: new Date().toISOString(),
    formattedDate: todayStr,
    articleCount: mergedArticles.length,
    newArticlesAdded: allArticles.length,
    trendingCount: mergedArticles.filter(a => a.isTrending).length,
    desks: deskSummary,
    geminiTrace: {
      callsUsed: geminiRunTracker.calls,
      maxCallsCap: geminiRunTracker.maxCalls,
      successes: geminiRunTracker.successes,
      quotaHits: geminiRunTracker.quotaHits,
      skippedByCap: geminiRunTracker.skippedByCap,
      hardQuotaStop: geminiRunTracker.hardQuotaStop
    },
    generator: 'TRINITY Autonomous Real-World Ingestion & Synthesis Engine v3.0'
  };
  fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2), 'utf8');

  // Auto-generate SEO sitemaps (sitemap.xml, news-sitemap.xml) & RSS 2.0 feed (rss.xml)
  generateSeoFiles(mergedArticles, DESKS, allArticles);

  console.log('\n================================================================================');
  console.log(`✅ SUCCESS: Published ${allArticles.length} new articles (${mergedArticles.length} total in rolling archive)!`);
  console.log(`📊 Gemini Quota Trace: calls=${geminiRunTracker.calls}/${geminiRunTracker.maxCalls}, ok=${geminiRunTracker.successes}, quotaHits=${geminiRunTracker.quotaHits}, skippedByCap=${geminiRunTracker.skippedByCap}`);
  console.log(`🔥 Breaking Wire Dispatches: ${trendingCount} top stories prioritized.`);
  console.log(`🔍 SEO Auto-Updated: sitemap.xml, news-sitemap.xml, and rss.xml`);
  console.log(`📁 File: ${outputPath}`);
  console.log(`👥 Authors: Attributed to TRINITY Editorial Desk with transparent source links.`);
  console.log(`🔗 Source Attribution: Primary publisher URLs & wire citations preserved.`);
  console.log(`⏱️ Article Depth: Synthesized ~320-460 word sourced reports with 3 takeaways.`);
  console.log('================================================================================\n');
}

function writeDailyEditionIndex(articles, dataDir) {
  const excludedSlugs = new Set(['entertainment', 'bollywood', 'hollywood', 'paparazzi', 'viral']);
  const indexItems = (articles || [])
    .filter(a => a && !excludedSlugs.has((a.categorySlug || '').toLowerCase()))
    .map((a, i) => ({
      id: a.id,
      slug: a.slug,
      isLead: a.isLead || undefined,
      isTrending: a.isTrending || undefined,
      trendingRank: a.trendingRank || undefined,
      title: a.title,
      subtitle: a.subtitle,
      category: a.category,
      categorySlug: a.categorySlug,
      region: a.region,
      author: (a.author && typeof a.author === 'object' && (a.author.name || a.author.role || a.author.avatar))
        ? {
            ...(a.author.name && !/^TRINITY Editorial Desk$/i.test(a.author.name) ? { name: a.author.name } : {}),
            ...(a.author.role ? { role: a.author.role } : {}),
            ...(a.author.avatar && String(a.author.avatar).startsWith('/assets/') ? { avatar: a.author.avatar } : {})
          }
        : undefined,
      date: a.date,
      publishedIso: a.publishedIso,
      readTime: a.readTime,
      image: a.image,
      tags: Array.isArray(a.tags) ? a.tags.slice(0, 4) : undefined,
      takeaways: i < 30 ? a.takeaways : undefined,
      verifiedSourceEvent: a.verifiedSourceEvent || undefined,
      sourceAttribution: (a.sourceAttribution && (a.sourceAttribution.publisher || a.sourceAttribution.url)) ? a.sourceAttribution : undefined
    }));
  fs.writeFileSync(path.join(dataDir, 'daily-edition-index.json'), JSON.stringify(indexItems), 'utf8');
}

function xmlEscape(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildStaticSourcesHtml(a) {
  if (!a) return '';
  const src = a.sourceAttribution || {};
  const publisher = String(src.publisher || '').trim();
  const url = /^https?:\/\//i.test(String(src.url || '').trim()) ? String(src.url).trim() : '';
  const eventNote = String(a.verifiedSourceEvent || '').trim();

  let primaryHtml = 'Compiled from primary wire reporting and public announcements.';
  if (publisher && url) {
    primaryHtml = `Primary reporting via <a href="${xmlEscape(url)}" target="_blank" rel="noopener noreferrer" style="color:var(--text-primary,#f4f4f5);text-decoration:underline;text-underline-offset:3px;">${xmlEscape(publisher)} &#8599;</a>${eventNote ? ` &mdash; <em>"${xmlEscape(eventNote)}"</em>` : ''}`;
  } else if (url) {
    primaryHtml = `Primary reporting: <a href="${xmlEscape(url)}" target="_blank" rel="noopener noreferrer" style="color:var(--text-primary,#f4f4f5);text-decoration:underline;text-underline-offset:3px;">View original source dispatch &#8599;</a>`;
  } else if (publisher) {
    primaryHtml = `Primary reporting attributed to <strong>${xmlEscape(publisher)}</strong>${eventNote ? ` &mdash; <em>"${xmlEscape(eventNote)}"</em>` : ''}`;
  } else if (eventNote) {
    primaryHtml = `Source wire basis: <em>"${xmlEscape(eventNote)}"</em>`;
  }

  return `
    <aside class="article-sources-card" aria-label="Sources and Verification" style="margin-top:1.75rem;padding:1rem 1.15rem;border-radius:8px;border:1px solid var(--border-subtle,rgba(255,255,255,0.1));background:var(--bg-card,#111114);font-size:0.82rem;line-height:1.58;color:var(--text-secondary,#d4d4d8);">
      <div style="font-family:var(--font-sans);font-size:0.7rem;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:var(--text-primary,#f4f4f5);margin-bottom:0.45rem;">Sources &amp; How We Know</div>
      <div style="margin-bottom:0.4rem;">${primaryHtml}</div>
      <div style="color:var(--text-muted,#a1a1aa);font-size:0.78rem;">
        Live market figures reflect real-time feeds (Yahoo Finance, CoinGecko, NSE India, Alternative.me). Analysis and takeaways are prepared separately by TRINITY9.
        <a href="/wealth.html" style="color:var(--text-primary,#f4f4f5);text-decoration:underline;">Real Wealth Check</a> &middot;
        <a href="/sensex.html" style="color:var(--text-primary,#f4f4f5);text-decoration:underline;">SENSEX Live</a> &middot;
        <a href="/editorial-policy.html" style="color:inherit;text-decoration:underline;">Editorial Policy</a> &middot;
        <a href="/contact.html" style="color:inherit;text-decoration:underline;">Report correction</a>
      </div>
    </aside>`;
}

function buildStaticPartnerHtml(a) {
  if (!a) return '';
  const slugSlug = a.categorySlug || '';
  const text = `${a.title || ''} ${a.subtitle || ''}`;
  if (a.hideTradingPartners || /\b(hidden bank-fee|transfer fee|zero transfer fee|exchange rate markup|remittance)\b/i.test(text)) {
    return '';
  }
  const isCryptoDesk = slugSlug === 'crypto-and-digital-assets';
  const isTaxOrFinanceDesk = ['macro-and-banking', 'stocks-and-equities', 'indian-markets'].includes(slugSlug);
  const mentionsCrypto = /\b(bitcoin|btc|ethereum|eth|solana|sol|crypto|wallet|self-custody|blockchain|ledger|coinbase|binance)\b/i.test(text);
  const mentionsTax = /\b(tax|irs|capital gains|filing|audit|compliance|accounting|report)\b/i.test(text);

  if (isCryptoDesk || mentionsCrypto || (isTaxOrFinanceDesk && mentionsTax)) {
    const mentionsCustody = /\b(wallet|self-custody|cold storage|hack|breach|ledger|trezor|seed phrase|quantum)\b/i.test(text);
    const useCoinLedger = (mentionsTax && !mentionsCustody) || (!mentionsCustody && ((a.slug || a.id || '').length % 2 === 1));
    if (useCoinLedger) {
      return `
    <aside class="partner-tool-card" aria-label="Partner Tax Resource">
      <div class="partner-tool-top">
        <span class="partner-badge">PARTNER RESOURCE &bull; SPONSORED</span>
        <a href="/disclaimer.html" class="partner-disclosure-link">Affiliate Disclosure</a>
      </div>
      <div class="partner-tool-body">
        <a href="https://coinledger.io?fpr=trinity9" target="_blank" rel="sponsored noopener noreferrer" class="partner-banner-link">
          <img src="/assets/coinledger-banner.jpg" alt="CoinLedger Crypto Taxes Done In Minutes" class="partner-banner-img" loading="lazy">
        </a>
        <div class="partner-tool-copy">
          <div class="partner-tool-title">Crypto Taxes Done in Minutes with CoinLedger</div>
          <p class="partner-tool-desc">Import trades automatically and generate tax reports fast. Use code <strong>CRYPTOTAX10</strong> for <strong>10% off</strong>. TRINITY9 may earn a commission at no extra cost to you.</p>
        </div>
        <a href="https://coinledger.io?fpr=trinity9" target="_blank" rel="sponsored noopener noreferrer" class="partner-cta-btn">Get 10% Off &rarr;</a>
      </div>
    </aside>`;
    }
    const useTrezor = !/\bledger\b/i.test(text) && (/\b(trezor|bitcoin|btc)\b/i.test(text) || ((a.slug || a.id || '').length % 2 === 0));
    if (useTrezor) {
      return `
    <aside class="partner-tool-card" aria-label="Trezor Cold Storage Partner">
      <div class="partner-tool-top">
        <span class="partner-badge">PARTNER RESOURCE &bull; SPONSORED</span>
        <a href="/disclaimer.html" class="partner-disclosure-link">Affiliate Disclosure</a>
      </div>
      <div class="partner-tool-body">
        <div class="partner-tool-copy">
          <div class="partner-tool-title">Secure Your Bitcoin &amp; Crypto Offline with Trezor</div>
          <p class="partner-tool-desc">Open-source Trezor hardware wallets isolate your recovery seed offline away from exchange risk. TRINITY9 may earn a commission at no extra cost to you.</p>
        </div>
        <a href="https://affil.trezor.io/aff_c?offer_id=133&amp;aff_id=847256" target="_blank" rel="sponsored noopener noreferrer" class="partner-cta-btn">Explore Trezor &rarr;</a>
      </div>
    </aside>`;
    }
    return `
    <aside class="partner-tool-card" aria-label="Partner Security Resource">
      <div class="partner-tool-top">
        <span class="partner-badge">PARTNER RESOURCE &bull; SPONSORED</span>
        <a href="/disclaimer.html" class="partner-disclosure-link">Affiliate Disclosure</a>
      </div>
      <div class="partner-tool-body">
        <div class="partner-tool-copy">
          <div class="partner-tool-title">Protect Your Crypto Off Exchanges with Ledger</div>
          <p class="partner-tool-desc">Keep Bitcoin, Ethereum, and Solana private keys offline in cold storage. TRINITY9 may earn a commission at no extra cost to you.</p>
        </div>
        <a href="https://shop.ledger.com/?r=60993ea1317a&amp;tracker=trinity9" target="_blank" rel="sponsored noopener noreferrer" class="partner-cta-btn">Explore Ledger &rarr;</a>
      </div>
    </aside>`;
  }

  const amazonPick = matchAmazonPick({ ...a, categorySlug: slugSlug });
  if (amazonPick) {
    return renderAmazonPartnerCard(amazonPick);
  }

  const isTradingOrMarketDesk = ['stocks-and-equities', 'indian-markets', 'macro-and-banking', 'banking-and-fintech', 'policy-and-ratecuts', 'energy-and-commodities', 'global-trade', 'ai-and-frontier-tech', 'private-equity-and-vc', 'commercial-real-estate'].includes(slugSlug);
  const mentionsMarketSetup = /\b(stock|stocks|share|shares|nifty|sensex|s&p|nasdaq|dow|gold|crude|oil|forex|usd|yield|fed|rbi|earnings|ipo|rally|selloff|breakout|chart|trader|traders|nvidia|nvda|tsmc|apple|aapl|microsoft|msft|tesla|tsla|meta|amazon|amzn|alphabet|googl|broadcom|amd|intel|palantir|arm)\b/i.test(text);

  if (isTradingOrMarketDesk || (slugSlug === 'trending' && mentionsMarketSetup)) {
    return `
    <aside class="partner-tool-card" aria-label="TradingView Charting Resource">
      <div class="partner-tool-top">
        <span class="partner-badge">PARTNER RESOURCE &bull; SPONSORED</span>
        <a href="/disclaimer.html" class="partner-disclosure-link">Affiliate Disclosure</a>
      </div>
      <div class="partner-tool-body">
        <div class="partner-tool-copy">
          <div class="partner-tool-title">Verify Multi-Timeframe Levels on TradingView Before Trading</div>
          <p class="partner-tool-desc">Inspect RSI, volume profiles, institutional support zones, and custom alerts across global equities, Nifty, forex, and commodities before executing entries. Claim a <strong>$15 credit</strong> on your next TradingView plan.</p>
        </div>
        <a href="https://www.tradingview.com/?aff_id=1177343&amp;aff_sub=seo_article&amp;source=trinity9" target="_blank" rel="sponsored noopener noreferrer" class="partner-cta-btn">Open TradingView ($15 Off) &rarr;</a>
      </div>
    </aside>`;
  }

  return '';
}

export function generateSeoFiles(articles, desks = DESKS, newArticles = articles) {
  const baseUrl = (process.env.SITE_URL || 'https://www.trinity9.online').replace(/\/+$/, '');
  const nowIso = new Date().toISOString();

  // 0. Pre-render static SEO HTML pages at /news/<slug>.html and prune orphan files not in archive
  const newsDir = path.join(ROOT_DIR, 'news');
  if (!fs.existsSync(newsDir)) {
    fs.mkdirSync(newsDir, { recursive: true });
  }
  const activeHtmlFiles = new Set(articles.map(a => `${a.slug || a.id}.html`));
  for (const existingFile of fs.readdirSync(newsDir)) {
    if (existingFile.endsWith('.html') && !activeHtmlFiles.has(existingFile)) {
      fs.unlinkSync(path.join(newsDir, existingFile));
    }
  }
  for (const a of newArticles) {
    const slug = a.slug || a.id;
    const pageUrl = `${baseUrl}/news/${slug}.html`;
    const interactiveUrl = `/#/article/${slug}`;
    const catSlug = a.categorySlug || 'trending';
    const categoryInteractiveUrl = `/#/category/${catSlug}`;
    const rawHeroImg = a.image || 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1200&auto=format&fit=crop&q=80';
    const heroImg = rawHeroImg.startsWith('/') ? `${baseUrl}${rawHeroImg}` : rawHeroImg;
    const rawMetaDesc = String(a.metaDescription || a.subtitle || `${a.category || 'News'}: ${a.title}`).trim();
    const metaDesc = rawMetaDesc.length <= 160
      ? rawMetaDesc
      : `${rawMetaDesc.slice(0, 159).replace(/\s+\S*$/, '')}…`;

    const relatedPool = articles
      .filter(other => (other.slug || other.id) !== slug && other.categorySlug === catSlug)
      .slice(0, 5);
    const partnerHtml = buildStaticPartnerHtml(a);
    const sourcesHtml = buildStaticSourcesHtml(a);
    const relatedHtml = relatedPool.length ? `
    <section aria-label="Related Dispatches" style="margin-top:2.25rem;padding-top:1.25rem;border-top:1px solid var(--border-subtle,rgba(148,163,184,0.2));">
      <h2 style="font-family:var(--font-mono);font-size:0.78rem;letter-spacing:0.06em;text-transform:uppercase;color:var(--text-secondary,#d4d4d8);margin:0 0 0.85rem;">More in ${xmlEscape(a.category || 'Markets')}</h2>
      <ul style="list-style:none;padding:0;margin:0;display:grid;gap:0.65rem;">
        ${relatedPool.map(r => `<li><a href="/news/${xmlEscape(r.slug || r.id)}.html" style="color:var(--text-primary,#f8fafc);text-decoration:none;font-weight:600;line-height:1.4;">${xmlEscape(r.title)}</a> <span style="font-family:var(--font-mono);font-size:0.72rem;color:var(--text-muted,#94a3b8);">&bull; ${xmlEscape(r.date || '')}</span></li>`).join('\n        ')}
      </ul>
      <div style="margin-top:1rem;font-family:var(--font-mono);font-size:0.74rem;display:flex;gap:1rem;flex-wrap:wrap;">
        <a href="/archive.html#${xmlEscape(catSlug)}" style="color:var(--text-primary,#f4f4f5);text-decoration:none;">Browse ${xmlEscape(a.category || 'All')} Archive &rarr;</a>
        <a href="/fx.html" style="color:var(--text-secondary,#cbd5e1);text-decoration:none;">FX Fee Checker</a>
        <a href="/wealth.html" style="color:var(--text-secondary,#cbd5e1);text-decoration:none;">Real Wealth Check</a>
        <a href="/flows.html" style="color:var(--text-secondary,#cbd5e1);text-decoration:none;">World Money Flow</a>
      </div>
    </section>` : '';

    const schemaJson = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'NewsArticle',
          mainEntityOfPage: { '@type': 'WebPage', '@id': pageUrl },
          url: pageUrl,
          headline: a.title,
          description: metaDesc,
          inLanguage: 'en',
          isAccessibleForFree: true,
          image: [{ '@type': 'ImageObject', url: heroImg, width: 1200, height: 675 }],
          datePublished: a.publishedIso || nowIso,
          dateModified: a.publishedIso || nowIso,
          articleSection: a.category || 'News',
          keywords: (a.tags || []).join(', '),
          author: (a.author?.name && !/trinity/i.test(a.author.name))
            ? { '@type': 'Person', name: a.author.name, url: `${baseUrl}/about.html` }
            : { '@type': 'Organization', name: 'TRINITY9', url: baseUrl },
          publisher: {
            '@type': 'NewsMediaOrganization',
            name: 'TRINITY9',
            url: baseUrl,
            sameAs: ['https://x.com/Trinity9labs'],
            logo: { '@type': 'ImageObject', url: `${baseUrl}/assets/trinity9-mark.svg` }
          }
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'TRINITY9', item: `${baseUrl}/` },
            { '@type': 'ListItem', position: 2, name: a.category || 'News', item: `${baseUrl}/archive.html#${catSlug}` },
            { '@type': 'ListItem', position: 3, name: a.title, item: pageUrl }
          ]
        }
      ]
    });
    const staticHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>${xmlEscape(a.seoTitle || a.title + ' | TRINITY9')}</title>
  <link rel="icon" type="image/svg+xml" href="/assets/trinity9-mark.svg">
  <link rel="apple-touch-icon" href="/assets/trinity9-mark.svg">
  <meta name="description" content="${xmlEscape(metaDesc)}">
  <meta name="keywords" content="${xmlEscape((a.tags || []).join(', '))}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <link rel="canonical" href="${xmlEscape(pageUrl)}">
  <link rel="alternate" type="application/rss+xml" title="TRINITY9 RSS Feed" href="${xmlEscape(baseUrl)}/rss.xml">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="TRINITY9">
  <meta property="og:title" content="${xmlEscape(a.title)}">
  <meta property="og:description" content="${xmlEscape(metaDesc)}">
  <meta property="og:url" content="${xmlEscape(pageUrl)}">
  <meta property="og:image" content="${xmlEscape(heroImg)}">
  <meta property="article:published_time" content="${xmlEscape(a.publishedIso || nowIso)}">
  <meta property="article:section" content="${xmlEscape(a.category || 'News')}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@Trinity9labs">
  <meta name="twitter:title" content="${xmlEscape(a.title)}">
  <meta name="twitter:description" content="${xmlEscape(metaDesc)}">
  <meta name="twitter:image" content="${xmlEscape(heroImg)}">
  <script type="application/ld+json">${schemaJson}</script>
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3875311247701868" crossorigin="anonymous"></script>
  <link rel="stylesheet" href="/styles/main.css?v=35.7">
  <script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script>
  <script defer src="/_vercel/insights/script.js"></script>
</head>
<body class="theme-dark" style="padding: 1.5rem; max-width: 900px; margin: 0 auto;">
  <header style="display:flex;justify-content:space-between;align-items:center;padding-bottom:1rem;border-bottom:1px solid var(--border-subtle);margin-bottom:1.25rem;">
    <a href="/" style="display:inline-flex;align-items:center;gap:0.45rem;font-weight:900;font-size:1.15rem;color:var(--text-primary);text-decoration:none;"><img src="/assets/trinity9-mark.svg" alt="TRINITY9" width="22" height="22" style="border-radius:6px;"><span>TRINITY<span style="color:#c8102e;">9</span></span></a>
    <a href="${xmlEscape(interactiveUrl)}" style="font-family:var(--font-mono);font-size:0.75rem;color:var(--text-primary,#f4f4f5);text-decoration:none;font-weight:700;">Open Interactive Edition &rarr;</a>
  </header>
  <nav aria-label="Breadcrumb" style="font-family:var(--font-mono);font-size:0.72rem;color:var(--text-muted,#94a3b8);margin-bottom:0.85rem;display:flex;gap:0.4rem;flex-wrap:wrap;">
    <a href="/" style="color:inherit;text-decoration:none;">Home</a><span>/</span>
    <a href="/archive.html#${xmlEscape(catSlug)}" style="color:var(--text-secondary,#d4d4d8);text-decoration:none;">${xmlEscape(a.category || 'News')}</a><span>/</span>
    <span>Dispatch</span>
  </nav>
  <article>
    <div style="font-family:var(--font-mono);font-size:0.72rem;color:var(--brand-accent,#c8102e);font-weight:700;text-transform:uppercase;margin-bottom:0.5rem;">${xmlEscape(a.category)} &bull; ${xmlEscape(a.date)} &bull; ${xmlEscape(a.readTime)}</div>
    <h1 style="font-family:var(--font-serif);font-size:2rem;line-height:1.2;margin:0 0 0.75rem;">${xmlEscape(a.title)}</h1>
    <p style="font-size:1.05rem;color:var(--text-secondary);line-height:1.5;margin:0 0 0.9rem;">${xmlEscape(a.subtitle || '')}</p>
    <div style="font-family:var(--font-mono);font-size:0.72rem;color:var(--text-muted,#94a3b8);margin:0 0 1.25rem;display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
      <span>By <strong style="color:var(--text-primary,#f8fafc);">${xmlEscape(a.author?.name || 'TRINITY Editorial Desk')}</strong> (${xmlEscape(a.author?.role || `${a.category || 'Markets'} Desk`)})</span>
      <span>&middot;</span>
      <a href="/editorial-policy.html" style="color:var(--text-secondary,#d4d4d8);text-decoration:none;">Editorial Policy</a>
    </div>
    <figure style="margin:0 0 1.5rem;border-radius:10px;overflow:hidden;border:1px solid var(--border-subtle,rgba(148,163,184,0.2));">
      <img src="${xmlEscape(rawHeroImg)}" alt="${xmlEscape(a.title)}" width="1200" height="675" loading="eager" fetchpriority="high" referrerpolicy="no-referrer" style="width:100%;height:auto;max-height:460px;object-fit:cover;display:block;">
      <figcaption style="padding:0.55rem 0.85rem;font-family:var(--font-mono);font-size:0.72rem;color:var(--text-muted,#94a3b8);">${xmlEscape(a.caption || `${a.category} — TRINITY9 Editorial Desk`)}</figcaption>
    </figure>
    ${Array.isArray(a.takeaways) && a.takeaways.length ? `<div class="takeaways-box" style="margin:0 0 1.5rem;"><div class="takeaways-title">Key Takeaways</div><ul class="takeaways-list">${a.takeaways.map(t => `<li>${xmlEscape(t)}</li>`).join('')}</ul></div>` : ''}
    <div class="article-body" style="line-height:1.75;font-size:1.02rem;">${a.content || ''}</div>
    ${partnerHtml}
    ${sourcesHtml}
    ${relatedHtml}
  </article>
  <footer style="margin-top:2.5rem;padding-top:1rem;border-top:1px solid var(--border-subtle);display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;font-size:0.8rem;color:var(--text-muted);">
    <span>&copy; 2026 TRINITY9 &middot; Made with <span aria-label="love" style="color:#c8102e;">&#10084;&#65039;</span> in India</span>
    <span><a href="https://x.com/Trinity9labs" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:none;">@Trinity9labs on X</a> &middot; <a href="/archive.html" style="color:inherit;text-decoration:none;">Archive</a> &middot; <a href="/privacy.html#consent" style="color:inherit;text-decoration:none;">Privacy</a> &middot; <a href="/disclaimer.html" style="color:inherit;text-decoration:none;">Disclaimer</a> &middot; <a href="/" style="color:var(--text-primary,#f4f4f5);text-decoration:none;">Back to Top News &rarr;</a></span>
  </footer>
</body>
</html>`;
    fs.writeFileSync(path.join(newsDir, `${slug}.html`), staticHtml, 'utf8');
  }

  // 1. Standard sitemap.xml (Clean crawlable URLs only — no #/ hash fragments)
  const staticUrls = [
    { loc: `${baseUrl}/`, changefreq: 'hourly', priority: '1.0' },
    { loc: `${baseUrl}/sensex.html`, changefreq: 'hourly', priority: '0.95' },
    { loc: `${baseUrl}/quant.html`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/wealth.html`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/fx.html`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/flows.html`, changefreq: 'hourly', priority: '0.9' },
    { loc: `${baseUrl}/archive.html`, changefreq: 'hourly', priority: '0.8' },
    { loc: `${baseUrl}/about.html`, changefreq: 'monthly', priority: '0.6' },
    { loc: `${baseUrl}/editorial-policy.html`, changefreq: 'monthly', priority: '0.7' },
    { loc: `${baseUrl}/labs.html`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/privacy.html`, changefreq: 'monthly', priority: '0.6' },
    { loc: `${baseUrl}/terms.html`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${baseUrl}/disclaimer.html`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${baseUrl}/contact.html`, changefreq: 'monthly', priority: '0.6' }
  ];

  const articleUrls = articles.map(a => ({
    loc: `${baseUrl}/news/${a.slug || a.id}.html`,
    lastmod: a.publishedIso || nowIso,
    changefreq: 'daily',
    priority: a.isTrending ? '0.9' : '0.8'
  }));

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...staticUrls, ...articleUrls].map(u => `  <url>\n    <loc>${xmlEscape(u.loc)}</loc>${u.lastmod ? `\n    <lastmod>${xmlEscape(u.lastmod)}</lastmod>` : ''}\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n')}\n</urlset>\n`;
  fs.writeFileSync(path.join(ROOT_DIR, 'sitemap.xml'), sitemapXml, 'utf8');

  // 2. Google News XML Sitemap (news-sitemap.xml — strict 48-hour Google News rule)
  const cutoff48hMs = Date.now() - 48 * 3600 * 1000;
  const freshNewsArticles = articles.filter(a => {
    const t = new Date(a.publishedIso || nowIso).getTime();
    return Number.isFinite(t) && t >= cutoff48hMs;
  }).slice(0, 100);

  const newsSitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${freshNewsArticles.map(a => `  <url>\n    <loc>${xmlEscape(`${baseUrl}/news/${a.slug || a.id}.html`)}</loc>\n    <news:news>\n      <news:publication>\n        <news:name>TRINITY9</news:name>\n        <news:language>en</news:language>\n      </news:publication>\n      <news:publication_date>${xmlEscape(a.publishedIso || nowIso)}</news:publication_date>\n      <news:title>${xmlEscape(a.title)}</news:title>\n    </news:news>\n  </url>`).join('\n')}\n</urlset>\n`;
  fs.writeFileSync(path.join(ROOT_DIR, 'news-sitemap.xml'), newsSitemapXml, 'utf8');

  // 3. Static HTML Dispatches Archive grouped by Desk so crawlers discover topic hubs cleanly
  const archiveDesks = desks.map(d => {
    const items = articles.filter(a => a.categorySlug === d.slug);
    if (!items.length) return '';
    return `    <section id="${xmlEscape(d.slug)}" style="margin-bottom:2rem;">
      <h2 style="font-family:var(--font-mono);font-size:0.85rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-primary,#f4f4f5);border-bottom:1px solid var(--border-subtle,rgba(148,163,184,0.2));padding-bottom:0.4rem;margin:0 0 0.65rem;">${xmlEscape(d.name)} (${items.length})</h2>
      <ul style="list-style:none;padding:0;margin:0;">
${items.map(a => {
      const slug = a.slug || a.id;
      const dateLabel = xmlEscape(a.date || (a.publishedIso || nowIso).slice(0, 10));
      const title = xmlEscape(a.title || slug);
      return `        <li style="padding:0.55rem 0;border-bottom:1px solid var(--border-subtle,rgba(148,163,184,0.12));display:flex;justify-content:space-between;align-items:baseline;gap:1rem;flex-wrap:wrap;">
          <a href="/news/${xmlEscape(slug)}.html" style="font-weight:700;color:var(--text-primary,#f8fafc);text-decoration:none;line-height:1.4;flex:1 1 320px;">${title}</a>
          <span style="font-family:var(--font-mono);font-size:0.72rem;color:var(--text-muted,#94a3b8);white-space:nowrap;">${dateLabel}</span>
        </li>`;
    }).join('\n')}
      </ul>
    </section>`;
  }).filter(Boolean).join('\n');

  const deskJumpNav = desks
    .filter(d => articles.some(a => a.categorySlug === d.slug))
    .map(d => `<a href="#${xmlEscape(d.slug)}" style="padding:0.35rem 0.65rem;border:1px solid var(--border-subtle,rgba(148,163,184,0.25));border-radius:999px;font-family:var(--font-mono);font-size:0.72rem;color:var(--text-primary,#f8fafc);text-decoration:none;">${xmlEscape(d.name)}</a>`)
    .join('\n      ');

  const archiveHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>All News Dispatches Archive (${articles.length} Stories) | TRINITY9</title>
  <meta name="description" content="Complete topic-indexed archive of TRINITY9 dispatches across Crypto &amp; Digital Assets, AI &amp; Frontier Tech, Stocks &amp; Equities, Macro &amp; Banking, India &amp; World News.">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <link rel="canonical" href="${xmlEscape(baseUrl)}/archive.html">
  <link rel="alternate" type="application/rss+xml" title="TRINITY9 RSS Feed" href="${xmlEscape(baseUrl)}/rss.xml">
  <link rel="icon" type="image/svg+xml" href="/assets/trinity9-mark.svg">
  <link rel="apple-touch-icon" href="/assets/trinity9-mark.svg">
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3875311247701868" crossorigin="anonymous"></script>
  <link rel="stylesheet" href="/styles/main.css?v=35.7">
</head>
<body class="theme-dark" style="padding: 1.5rem; max-width: 980px; margin: 0 auto;">
  <header style="display:flex;justify-content:space-between;align-items:center;padding-bottom:1rem;border-bottom:1px solid var(--border-subtle);margin-bottom:1.5rem;flex-wrap:wrap;gap:0.75rem;">
    <a href="/" style="display:inline-flex;align-items:center;gap:0.45rem;font-weight:900;font-size:1.25rem;color:var(--text-primary);text-decoration:none;"><img src="/assets/trinity9-mark.svg" alt="TRINITY9" width="24" height="24" style="border-radius:6px;"><span>TRINITY<span style="color:#c8102e;">9</span></span></a>
    <nav style="display:flex;gap:1rem;font-size:0.82rem;font-weight:700;flex-wrap:wrap;">
      <a href="/" style="color:var(--text-primary);text-decoration:none;">Home</a>
      <a href="/sensex.html" style="color:var(--text-primary);text-decoration:none;">BSE SENSEX</a>
      <a href="/wealth.html" style="color:var(--text-primary);text-decoration:none;">Real Wealth</a>
      <a href="/flows.html" style="color:var(--text-primary);text-decoration:none;">World Money Flow</a>
      <a href="/privacy.html#consent" style="color:var(--text-muted);text-decoration:none;">Privacy</a>
      <a href="/about.html" style="color:var(--text-muted);text-decoration:none;">About</a>
    </nav>
  </header>
  <main>
    <h1 style="font-family:var(--font-serif);font-size:1.9rem;margin:0 0 0.4rem;">TRINITY9 All Dispatches Archive</h1>
    <p style="color:var(--text-secondary);font-size:0.88rem;margin:0 0 1.25rem;">Topic-organized directory of all ${articles.length} published TRINITY9 dispatches across Crypto, AI, Stocks, Finance, India &amp; Global Markets.</p>
    <nav aria-label="Desk Categories" style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-bottom:1.75rem;">
      ${deskJumpNav}
    </nav>
${archiveDesks}
  </main>
  <footer style="margin-top:2.5rem;padding-top:1.25rem;border-top:1px solid var(--border-subtle);font-size:0.78rem;color:var(--text-muted);">
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
      <span>&copy; 2026 TRINITY9 (${xmlEscape(baseUrl.replace(/^https?:\/\//, ''))}) &middot; Made with <span aria-label="love" style="color:#ef4444;">&#10084;&#65039;</span> in India</span>
      <span><a href="/" style="color:var(--text-primary);text-decoration:none;">Top News</a> &middot; <a href="/sensex.html" style="color:inherit;text-decoration:none;">BSE SENSEX</a> &middot; <a href="/wealth.html" style="color:inherit;text-decoration:none;">Real Wealth</a> &middot; <a href="/disclaimer.html" style="color:inherit;text-decoration:none;">Disclaimer</a> &middot; <a href="/sitemap.xml" style="color:inherit;text-decoration:none;">Sitemap</a></span>
    </div>
  </footer>
</body>
</html>\n`;
  fs.writeFileSync(path.join(ROOT_DIR, 'archive.html'), archiveHtml, 'utf8');

  // 3. RSS 2.0 Feed (rss.xml) for top 50 high-CTR stories
  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n    <title>TRINITY9 — Top Breaking Stories</title>\n    <link>${xmlEscape(baseUrl)}/</link>\n    <description>Automated daily top news across Global Markets, Finance, India, World, Politics, Crypto, Stocks, Tech, Sports &amp; Auto.</description>\n    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>\n${articles.slice(0, 50).map(a => `    <item>\n      <title>${xmlEscape(a.title)}</title>\n      <link>${xmlEscape(`${baseUrl}/news/${a.slug || a.id}.html`)}</link>\n      <description>${xmlEscape(a.metaDescription || a.subtitle)}</description>\n      <category>${xmlEscape(a.category)}</category>\n      <pubDate>${new Date(a.publishedIso || nowIso).toUTCString()}</pubDate>\n      <guid isPermaLink="false">${xmlEscape(a.id)}</guid>\n    </item>`).join('\n')}\n  </channel>\n</rss>\n`;
  fs.writeFileSync(path.join(ROOT_DIR, 'rss.xml'), rssXml, 'utf8');

  // 4. Inject crawlable SSR lead cards & breaking wire into index.html (replaced cleanly by client hydration)
  injectHomeSsrContent(articles);
}

function injectHomeSsrContent(articles) {
  const indexPath = path.join(ROOT_DIR, 'index.html');
  if (!fs.existsSync(indexPath)) return;
  let html = fs.readFileSync(indexPath, 'utf8');
  const topStories = (articles || []).slice(0, 12);
  const railPool = (articles || []).length > 18 ? articles.slice(12) : (articles || []).slice(Math.min(6, (articles || []).length));
  const wireItems = [];
  const seenWireCats = new Set();
  for (const a of railPool) {
    if (wireItems.length >= 6) break;
    const cat = a.categorySlug || a.category || 'general';
    if (!seenWireCats.has(cat)) {
      seenWireCats.add(cat);
      wireItems.push(a);
    }
  }
  for (const a of railPool) {
    if (wireItems.length >= 6) break;
    if (!wireItems.includes(a)) wireItems.push(a);
  }

  const cardsHtml = topStories.map((a, idx) => {
    const slug = xmlEscape(a.slug || a.id);
    const href = `/news/${slug}.html`;
    const img = xmlEscape(a.image || 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=900&auto=format&fit=crop&q=85');
    const title = xmlEscape(a.title || '');
    const excerpt = xmlEscape(a.subtitle || a.metaDescription || '');
    const cat = xmlEscape(a.category || 'Top News');
    const dateLabel = xmlEscape(a.date || 'Today');
    const readTime = xmlEscape(a.readTime || '4 min read');
    const authorName = xmlEscape(a.author?.name || 'TRINITY Editorial Desk');
    const authorRole = xmlEscape(a.author?.role || `${a.category || 'Markets'} Bureau`);
    return `
      <article class="story-card${idx === 0 ? ' story-card-lead' : ''}">
        <a href="${href}" class="story-media">
          <img src="${img}" alt="${title}" loading="${idx < 2 ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer">
          <div class="story-tags-overlay">
            <span class="story-category-tag">${cat}</span>
          </div>
        </a>
        <div class="story-content">
          <div class="story-meta"><span>${dateLabel}</span><span>&bull;</span><span>${readTime}</span></div>
          <h3 class="story-title"><a href="${href}">${title}</a></h3>
          <p class="story-excerpt">${excerpt}</p>
          <div class="story-footer">
            <div class="author-info"><div class="name">${authorName}</div><div class="role">${authorRole}</div></div>
          </div>
        </div>
      </article>`;
  }).join('');

  const railHtml = wireItems.map((a, idx) => {
    const href = `/news/${xmlEscape(a.slug || a.id)}.html`;
    return `
      <a href="${href}" class="rail-wire-item">
        <span class="rail-wire-rank">${String(idx + 1).padStart(2, '0')}</span>
        <div>
          <div class="rail-wire-cat">${xmlEscape(a.category || 'Top News')}</div>
          <div class="rail-wire-title">${xmlEscape(a.title || '')}</div>
        </div>
      </a>`;
  }).join('');

  const ssrDateLabel = xmlEscape(new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  }));
  html = html.replace(
    /(<span[^>]*id="currentDynamicDate"[^>]*>)[\s\S]*?(<\/span>)/,
    (_, open, close) => `${open}${ssrDateLabel}${close}`
  );
  html = html.replace(
    /<!-- SSR_TOP_STORIES_START -->[\s\S]*?<!-- SSR_TOP_STORIES_END -->/,
    () => `<!-- SSR_TOP_STORIES_START -->\n${cardsHtml}\n                <!-- SSR_TOP_STORIES_END -->`
  );
  html = html.replace(
    /<!-- SSR_RAIL_WIRE_START -->[\s\S]*?<!-- SSR_RAIL_WIRE_END -->/,
    () => `<!-- SSR_RAIL_WIRE_START -->\n${railHtml}\n                <!-- SSR_RAIL_WIRE_END -->`
  );
  fs.writeFileSync(indexPath, html, 'utf8');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  main().catch(err => {
    console.error('\nFatal engine error:', err);
    process.exit(1);
  });
}
