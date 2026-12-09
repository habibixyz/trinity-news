/**
 * TRINITY MARKETS — Targeted Copyright & Alignment Image Repair Tool
 *
 * Audits every article in `data/daily-edition.json` and repairs ONLY:
 *   1. Copyright-unsafe third-party publisher / unverified images
 *   2. Misaligned hero or inline images (off-topic Unsplash or off-topic Wikimedia)
 *
 * All already-aligned, copyright-safe images are left completely untouched.
 * Also syncs updated image URLs into the corresponding `news/<slug>.html` static pages.
 *
 * Usage:
 *   node scripts/repair-misaligned-images.js --dry-run
 *   node scripts/repair-misaligned-images.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  isUnsplashAligned,
  isAttributionFreePublicDomainLicense,
  getAllowedUnsplashPool,
  resolveEditorialImage
} from './editorialImages.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_PATH = path.join(ROOT_DIR, 'data', 'daily-edition.json');
const NEWS_DIR = path.join(ROOT_DIR, 'news');

const IS_DRY_RUN = process.argv.includes('--dry-run');

function loadEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const [k, ...v] = trimmed.split('=');
      if (k && v.length) {
        process.env[k.trim()] = v.join('=').trim().replace(/^["']|["']$/g, '');
      }
    }
  }
}

loadEnv();

function extractWikiFileName(imageUrl) {
  try {
    const parts = new URL(imageUrl).pathname.split('/');
    const thumbIdx = parts.indexOf('thumb');
    if (thumbIdx !== -1 && parts[thumbIdx + 3]) {
      return decodeURIComponent(parts[thumbIdx + 3]);
    }
    return decodeURIComponent(parts[parts.length - 1]);
  } catch {
    return '';
  }
}

async function fetchWikimediaLicenseBatch(fileNames) {
  const result = new Map();
  const unique = Array.from(new Set(fileNames.filter(Boolean)));
  for (let i = 0; i < unique.length; i += 20) {
    const chunk = unique.slice(i, i + 20);
    const titles = chunk.map(f => `File:${f}`).join('|');
    try {
      const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles)}&prop=imageinfo&iiprop=extmetadata&format=json`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'TrinityNewsRepair/1.0 (https://www.trinity9.online)' }
      });
      if (!res.ok) continue;
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      for (const p of pages) {
        const title = (p.title || '').replace(/^File:/i, '');
        const lic = p?.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value || '';
        result.set(title.replace(/ /g, '_'), lic);
        result.set(title, lic);
      }
    } catch {}
  }
  return result;
}

async function verifyWikimediaAlignmentWithGemini(items) {
  // items: [{ idx, headline, fileName }]
  const out = new Map();
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || items.length === 0) return out;

  for (let i = 0; i < items.length; i += 15) {
    const batch = items.slice(i, i + 15);
    const lines = batch.map(it => `[${it.idx}] Headline: "${it.headline}" | File: "${it.fileName}"`).join('\n');
    const prompt = `You are auditing news photo alignment. For each item, determine if the Wikimedia image filename genuinely depicts the news headline's modern subject.
Mark false for literal wordplay (e.g. Pink_lady apple fruit for Apple stock, York_Minster cathedral for New York, Treasury_Casino for Fed Treasury, Stevns_Klint cliff for Australia/NZ cricket, Crack_climbing_in_Indian_Creek for Indian defence, Frankie_Goes_to_Hollywood for Formula 1, Matchbox_Vehicles for Nissan Skyline, Les_Tres_Riches_Heures for September rate hike, Woman's_Progress_1895 for Bruce Willis, Black_Horse_Inn for UK social media ban, Jama_Masjid for Delhi play schools, Bundesarchiv historical WWII photo for 2009 Fort Hood).
Items:
${lines}
Reply ONLY with JSON array of booleans matching the indices in order, or object {"results": [{"idx": <number>, "aligned": <boolean>}]}.`;

    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.0, maxOutputTokens: 600 }
        })
      });
      if (!res.ok) continue;
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        for (const r of parsed.results || []) {
          out.set(Number(r.idx), Boolean(r.aligned));
        }
      }
    } catch {}
  }
  return out;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function syncStaticHtml(article, oldHero, inlineReplacements) {
  const slug = article.slug || article.id;
  const htmlPath = path.join(NEWS_DIR, `${slug}.html`);
  if (!fs.existsSync(htmlPath)) return false;

  let html = fs.readFileSync(htmlPath, 'utf8');
  let changed = false;

  if (oldHero && oldHero !== article.image) {
    const pairs = [
      [oldHero, article.image],
      [oldHero.replace(/&/g, '&amp;'), article.image.replace(/&/g, '&amp;')]
    ];
    for (const [fromUrl, toUrl] of pairs) {
      const updated = html.replace(new RegExp(escapeRegExp(fromUrl), 'g'), toUrl);
      if (updated !== html) {
        html = updated;
        changed = true;
      }
    }
  }

  for (const { oldUrl, newUrl } of inlineReplacements) {
    if (oldUrl && newUrl && oldUrl !== newUrl) {
      const escapedOld = escapeRegExp(oldUrl);
      const updated = html.replace(new RegExp(escapedOld, 'g'), newUrl);
      if (updated !== html) {
        html = updated;
        changed = true;
      }
    }
  }

  if (changed && !IS_DRY_RUN) {
    fs.writeFileSync(htmlPath, html, 'utf8');
  }
  return changed;
}

async function main() {
  if (!fs.existsSync(DATA_PATH)) {
    console.error('Missing data/daily-edition.json');
    process.exit(1);
  }

  const articles = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  console.log(`\n🔍 Auditing ${articles.length} articles in data/daily-edition.json (${IS_DRY_RUN ? 'DRY RUN' : 'LIVE REPAIR'})...\n`);

  // Collect all Wikimedia filenames across hero and inline images to verify licenses in batches
  const wikiFileNames = [];
  for (const a of articles) {
    if ((a.image || '').includes('wikimedia.org')) {
      wikiFileNames.push(extractWikiFileName(a.image));
    }
    for (const inl of a.inlineImages || []) {
      if ((inl.url || '').includes('wikimedia.org')) {
        wikiFileNames.push(extractWikiFileName(inl.url));
      }
    }
  }

  const wikiLicenses = await fetchWikimediaLicenseBatch(wikiFileNames);

  // Collect PD/CC0 Wikimedia hero items to verify alignment with Gemini
  const wikiAlignmentCandidates = [];
  articles.forEach((a, idx) => {
    if ((a.image || '').includes('wikimedia.org')) {
      const fname = extractWikiFileName(a.image);
      const lic = wikiLicenses.get(fname) || wikiLicenses.get(fname.replace(/ /g, '_')) || '';
      if (isAttributionFreePublicDomainLicense(lic)) {
        wikiAlignmentCandidates.push({ idx, headline: a.title, fileName: fname });
      }
    }
  });
  const wikiGeminiAligned = await verifyWikimediaAlignmentWithGemini(wikiAlignmentCandidates);

  // Build initial set of KEPT (already good & copyright-safe) images so repairs prefer unused ones first
  const keptHeroIndices = new Set();
  const heroRepairReasons = new Map();
  const usedImages = new Set();

  articles.forEach((a, idx) => {
    const img = a.image || '';
    if (!img) {
      heroRepairReasons.set(idx, 'missing-hero');
      return;
    }
    if (img.includes('images.unsplash.com')) {
      if (isUnsplashAligned(a.title, a.categorySlug, img)) {
        keptHeroIndices.add(idx);
        usedImages.add(img);
      } else {
        heroRepairReasons.set(idx, 'misaligned-unsplash');
      }
      return;
    }
    if (img.includes('wikimedia.org')) {
      const fname = extractWikiFileName(img);
      const lic = wikiLicenses.get(fname) || wikiLicenses.get(fname.replace(/ /g, '_')) || '';
      if (!isAttributionFreePublicDomainLicense(lic)) {
        heroRepairReasons.set(idx, `copyright-wiki-license:${lic || 'UNKNOWN'}`);
        return;
      }
      const aligned = wikiGeminiAligned.get(idx);
      if (aligned === true) {
        keptHeroIndices.add(idx);
        usedImages.add(img);
      } else {
        heroRepairReasons.set(idx, 'misaligned-wikimedia');
      }
      return;
    }
    if (img.includes('images.pexels.com')) {
      keptHeroIndices.add(idx);
      usedImages.add(img);
      return;
    }
    if (isUnsplashAligned(a.title, a.categorySlug, img)) {
      keptHeroIndices.add(idx);
      usedImages.add(img);
      return;
    }
    // Any third-party publisher (decrypt.co, livemint.com, hindustantimes.com, unverified urls, etc.)
    try {
      const host = new URL(img).hostname;
      heroRepairReasons.set(idx, `copyright-third-party:${host}`);
    } catch {
      heroRepairReasons.set(idx, 'invalid-url');
    }
  });

  const reasonCounts = {};
  for (const r of heroRepairReasons.values()) {
    const bucket = r.split(':')[0];
    reasonCounts[bucket] = (reasonCounts[bucket] || 0) + 1;
  }

  console.log(`✅ Kept untouched hero images: ${keptHeroIndices.size}`);
  console.log(`🔧 Hero images needing repair: ${heroRepairReasons.size}`, reasonCounts);

  let heroRepaired = 0;
  let inlineRepaired = 0;
  let htmlSynced = 0;
  const sampleRepairs = [];

  for (let idx = 0; idx < articles.length; idx++) {
    const a = articles[idx];
    const oldHero = a.image;
    let articleChanged = false;
    const inlineReplacements = [];

    // 1. Repair hero ONLY if flagged
    if (heroRepairReasons.has(idx)) {
      const newHero = resolveEditorialImage(a.title, a.categorySlug, usedImages);
      a.image = newHero;
      heroRepaired++;
      articleChanged = true;
      if (sampleRepairs.length < 15) {
        sampleRepairs.push({
          title: a.title,
          cat: a.categorySlug,
          reason: heroRepairReasons.get(idx),
          oldImage: oldHero,
          newImage: newHero
        });
      }
    }

    // 2. Audit & repair ONLY misaligned/copyright-unsafe inline images
    if (Array.isArray(a.inlineImages) && a.inlineImages.length > 0) {
      const articleLocalUsed = new Set(usedImages);
      articleLocalUsed.add(a.image);

      for (const inl of a.inlineImages) {
        const u = inl?.url || '';
        let ok = false;
        if (u.includes('images.unsplash.com')) {
          ok = isUnsplashAligned(a.title, a.categorySlug, u) && u !== a.image;
        } else if (u.includes('wikimedia.org')) {
          const fname = extractWikiFileName(u);
          const lic = wikiLicenses.get(fname) || wikiLicenses.get(fname.replace(/ /g, '_')) || '';
          ok = isAttributionFreePublicDomainLicense(lic) && u !== a.image;
        } else if (u.includes('images.pexels.com')) {
          ok = u !== a.image;
        }

        if (!ok) {
          const oldUrl = u;
          const allowedPool = getAllowedUnsplashPool(a.title, a.categorySlug);
          const distinctCandidates = allowedPool.filter(c => c !== a.image && !a.inlineImages.some(x => x !== inl && x.url === c));
          let newUrl = distinctCandidates.find(c => !articleLocalUsed.has(c))
            || distinctCandidates[inlineRepaired % Math.max(distinctCandidates.length, 1)]
            || resolveEditorialImage(a.title, a.categorySlug, articleLocalUsed);
          articleLocalUsed.add(newUrl);
          inl.url = newUrl;
          inl.source = 'Unsplash Editorial';
          if (a.content && oldUrl) {
            a.content = a.content.replace(new RegExp(escapeRegExp(oldUrl), 'g'), newUrl);
          }
          inlineReplacements.push({ oldUrl, newUrl });
          inlineRepaired++;
          articleChanged = true;
        } else {
          articleLocalUsed.add(u);
        }
      }
    }

    if (articleChanged) {
      if (syncStaticHtml(a, oldHero, inlineReplacements)) {
        htmlSynced++;
      }
    }
  }

  console.log(`\n📊 Summary:`);
  console.log(`   Hero images repaired:   ${heroRepaired}`);
  console.log(`   Inline images repaired: ${inlineRepaired}`);
  console.log(`   Static HTML synced:     ${htmlSynced}`);
  console.log(`\nSample repairs:`);
  for (const s of sampleRepairs) {
    console.log(` - [${s.reason}] ${s.title}\n   old: ${s.oldImage}\n   new: ${s.newImage}`);
  }

  if (!IS_DRY_RUN) {
    fs.writeFileSync(DATA_PATH, JSON.stringify(articles, null, 2), 'utf8');
    console.log(`\n💾 Saved repaired edition to ${DATA_PATH}`);
  } else {
    console.log(`\nℹ️ Dry run complete. Re-run without --dry-run to apply changes.`);
  }
}

main().catch(err => {
  console.error('Repair failed:', err);
  process.exit(1);
});
