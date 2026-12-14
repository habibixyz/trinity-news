import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function fail(msg) {
  console.error(`❌ VERIFY FAILED: ${msg}`);
  process.exit(1);
}

function assert(cond, msg) {
  if (!cond) fail(msg);
}

console.log('🛡️  Running TRINITY9 Pre-Push Integrity & Regression Suite...\n');

// 1. Check JS syntax across all source, server, api, and script files
const jsDirs = ['js', 'scripts', 'api'];
const jsFiles = ['server.js', 'sw.js'].filter(f => fs.existsSync(path.join(ROOT, f)));
for (const dir of jsDirs) {
  const fullDir = path.join(ROOT, dir);
  if (!fs.existsSync(fullDir)) continue;
  for (const name of fs.readdirSync(fullDir)) {
    if (name.endsWith('.js') || name.endsWith('.mjs')) {
      jsFiles.push(path.join(dir, name));
    }
  }
}
for (const rel of jsFiles) {
  execFileSync(process.execPath, ['--check', path.join(ROOT, rel)], { stdio: 'inherit' });
}
console.log(`✓ Syntax valid across ${jsFiles.length} JS modules`);

// 2. Parse index.html inline scripts + JSON-LD + critical UI anchors
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
let inlineCount = 0;
html.replace(/<script([^>]*)>([\s\S]*?)<\/script>/gi, (_, attrs, code) => {
  if (!code.trim()) return '';
  if (/ld\+json/i.test(attrs)) {
    JSON.parse(code);
  } else {
    new vm.Script(code);
    inlineCount++;
  }
  return '';
});
assert(inlineCount >= 3, 'Expected inline scripts in index.html');
const sidebarScriptMatch = html.match(/<!-- Sidebar toggle script[\s\S]*?<script>([\s\S]*?)<\/script>/);
assert(sidebarScriptMatch && sidebarScriptMatch[1].trim().endsWith('})();'), 'Hamburger sidebar toggle IIFE missing closing ()');
assert(/href="\/styles\/main\.css\?v=\d+\.\d+"/.test(html), 'Main stylesheet cache query missing in index.html');
assert(/src="\/js\/app\.js\?v=\d+\.\d+"/.test(html), 'Main app.js cache query missing in index.html');
console.log(`✓ index.html validated (${inlineCount} inline scripts, JSON-LD, hamburger IIFE active)`);

// 3. Verify app.js & styles/main.css core invariants (article body hydration, charts, oil, partners)
const appJs = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
const mainCss = fs.readFileSync(path.join(ROOT, 'styles', 'main.css'), 'utf8');

assert(appJs.includes('this._fullEditionLoaded = !!fromFull'), 'applyLoadedEdition must reset _fullEditionLoaded when loading index');
assert(appJs.includes('this.state.aiArticles.some(a => a && a.content)'), 'ensureFullEditionLoaded must verify loaded articles actually contain .content');
assert(appJs.includes('hydrateArticleBodyFromStaticHtml('), 'Static 14KB article-body hydrator missing from app.js');
assert(appJs.includes('renderToken !== this._articleRenderSeq'), 'Concurrent renderArticleView race guard missing');
assert(appJs.includes('id="moversBannerWrap"') && appJs.includes('getChartsTabData('), '45s live movers refresh hook missing');
assert(appJs.includes('renderOilContextPanelHtml('), 'Live Crude Oil ticker context panel missing');
assert(!appJs.includes('cuelinks') && !appJs.includes('partnerOffers'), 'Removed Cuelinks references resurfaced in app.js');
assert(mainCss.includes('.crypto-partner-strip') && mainCss.includes('.ticker-explain-toggle'), 'Required mobile CSS classes missing from styles/main.css');
console.log('✓ app.js & main.css core invariants verified');

// 4. Verify live data integrity & static HTML body extraction
const dailyFull = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'daily-edition.json'), 'utf8'));
const dailyIdx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'daily-edition-index.json'), 'utf8'));
const telemetry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'live-telemetry.json'), 'utf8'));
assert(Array.isArray(dailyFull) && dailyFull.length > 50, 'daily-edition.json is unexpectedly small or invalid');
assert(Array.isArray(dailyIdx) && dailyIdx.length > 50, 'daily-edition-index.json is unexpectedly small or invalid');
const emptyBodies = dailyFull.filter(a => !a || typeof a.content !== 'string' || !a.content.trim());
assert(emptyBodies.length === 0, `${emptyBodies.length} articles in daily-edition.json have empty content`);
assert(telemetry?.macro?.oil?.price && telemetry?.macro?.usdInr, 'live-telemetry.json missing core macro fields');

const sampleSlugs = dailyIdx.slice(0, 5).map(a => a.slug).filter(Boolean);
for (const slug of sampleSlugs) {
  const fp = path.join(ROOT, 'news', `${slug}.html`);
  assert(fs.existsSync(fp), `Missing static SEO HTML page for ${slug}`);
  const rawHtml = fs.readFileSync(fp, 'utf8');
  const m = rawHtml.match(/<div class="article-body"[^>]*>([\s\S]*?)<\/div>\s*(?:<aside|<section|<footer|<\/article>)/i);
  assert(m && m[1].trim().length > 100, `Empty .article-body in news/${slug}.html`);
}
console.log(`✓ Data & SEO pages verified (${dailyFull.length} articles, 0 empty bodies, 5/5 sampled static HTML bodies OK)`);

// 5. Secret leak check (.env values never committed to public assets)
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
  const secrets = fs.readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => l.slice(l.indexOf('=') + 1).trim())
    .filter(v => v.length >= 16);
  for (const s of secrets) {
    assert(!appJs.includes(s) && !html.includes(s), 'Sensitive .env secret detected inside public source!');
  }
}
console.log('✓ Secret hygiene check passed');
console.log('\n🎉 ALL TRINITY9 CHECKS PASSED CLEANLY!');
