import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadEditorialMemory } from './editorialMemory.js';
import { readMarketAnomalies } from './anomalyWatcher.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');

function readJsonSafe(rel, fallback = null) {
  try {
    const fp = path.join(DATA_DIR, rel);
    if (fs.existsSync(fp)) return JSON.parse(fs.readFileSync(fp, 'utf8'));
  } catch { }
  return fallback;
}

function main() {
  const articles = readJsonSafe('daily-edition.json', []);
  const memory = loadEditorialMemory(DATA_DIR);
  const held = readJsonSafe('held-drafts.json', []);
  const anomalies = readMarketAnomalies(path.join(DATA_DIR, 'market-anomalies.json'));

  console.log('\n======================================================================');
  console.log('TRINITY9 — FOUNDER 2-MINUTE DAILY EDITORIAL DIGEST');
  console.log('======================================================================');
  console.log(`Archive: ${articles.length} sourced articles | Memory Cycles: ${memory.totalCycles || 0}`);

  const topAnomalies = (anomalies.anomalies || []).slice(0, 5);
  console.log('\n1. LIVE MARKET ANOMALIES (Movers Triggering Investigation):');
  if (!topAnomalies.length) {
    console.log('   None above threshold right now.');
  } else {
    for (const a of topAnomalies) {
      console.log(`   - [${a.severity}] ${a.symbol} (${a.name}): ${a.changeFormatted} @ ${a.priceFormatted}`);
    }
  }

  const unreviewed = articles.filter(a => !a?.sourceRecord?.humanReviewed).slice(0, 4);
  console.log('\n2. FLAGSHIP STORIES READY FOR QUICK FOUNDER SIGN-OFF:');
  for (const a of unreviewed) {
    const verdict = a?.sourceRecord?.chiefEditorReview?.verdict || 'LEGACY';
    console.log(`   - [${verdict}] ${a.title}`);
    console.log(`     Source: ${a.sourceAttribution?.url || 'N/A'}`);
    console.log(`     Sign-off cmd: node scripts/generate-daily-edition.js --approve=${a.slug || a.id}`);
  }

  console.log(`\n3. RECENT HELD DRAFTS (${held.length} logged):`);
  for (const h of held.slice(0, 4)) {
    console.log(`   - [${h.desk}] ${h.title} -> ${h.reason}`);
  }

  console.log('\n4. ACTIVE GLOBAL LESSONS IN EDITORIAL MEMORY:');
  for (const l of (memory.globalLessons || [])) {
    console.log(`   - ${l}`);
  }
  console.log('======================================================================\n');
}

main();
