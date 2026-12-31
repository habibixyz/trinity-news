import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { verifyArticleClaimsAndSource, evaluateChiefEditorDraft, parseFeedXmlEntries, callGeminiJson, geminiRunTracker } from './generate-daily-edition.js';
import {
  loadEditorialMemory,
  getSourceScoreAdjustment,
  recordEditorialOutcomes,
  distillKnowledgeFromRun,
  appendUniqueLesson
} from './editorialMemory.js';
import { detectMarketAnomalies } from './anomalyWatcher.js';
import { resolveEditorialImage } from './editorialImages.js';
import { computeRealWealth } from '../js/wealthCore.js';
import { computeTransferCheck, computeCardSpendCheck, detectRegionalFxDefault } from '../js/fxCore.js';
import mcpHandler, { getWellKnownAgentCard, getWellKnownMcpManifest, handleMcpJsonRpc } from '../api/mcp.js';
import anomaliesHandler from '../api/anomalies.js';
import quantHandler, { studentTTwoTailedPValue, computeQuantMetrics } from '../api/quant.js';
import { TOP_100_STOCKS } from '../js/top100Stocks.js';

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
const mainSheetTags = html.match(/id="trinityMainStylesheet"/g) || [];
assert(mainSheetTags.length === 1, `Expected exactly 1 #trinityMainStylesheet link in index.html, found ${mainSheetTags.length}`);
assert(!html.includes('By continuing, you agree') && html.includes('openPrivacyChoices'), 'Non-compliant implied consent bar must stay removed and AdSense CMP revocation link must remain present');
assert(!html.includes('Sept 16, 2026'), 'index.html SSR #currentDynamicDate must reflect current edition date, not stale Sept 16, 2026');
const privacyHtml = fs.readFileSync(path.join(ROOT, 'privacy.html'), 'utf8');
assert(
  /web beacons/i.test(privacyHtml) && /IP addresses/i.test(privacyHtml) && privacyHtml.includes('policies.google.com/technologies/partner-sites'),
  'privacy.html must disclose web beacons, IP addresses, and link to Google partner-sites data usage'
);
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
assert(appJs.includes('renderQuantView(') && appJs.includes('renderQuantLabView('), 'Quant & Filing Lab view routing/renderer missing from app.js');
assert(appJs.includes('Understand this asset') && appJs.includes('mapAssetToResearchSymbol(') && !appJs.includes("urlParams.get('symbol')"), 'Markets & Charts -> Risk & Research asset link missing or invalid urlParams ref in app.js');
assert(html.includes('id="viewQuant"') && html.includes('href="#/quant"') && html.includes('Markets &amp; Charts') && html.includes('Risk &amp; Research'), 'Markets & Charts / Risk & Research section/nav links missing from index.html');
assert(mainCss.includes('.quant-lab-wrap') && mainCss.includes('.quant-simple-grid') && mainCss.includes('.btn-risk-research-link'), 'Risk & Research responsive styles missing from styles/main.css');
assert(appJs.includes('${this.renderArticleSourcesHtml(article)}') && appJs.includes('renderArticleSourcesHtml(article)') && appJs.includes('target="_blank" rel="noopener noreferrer"'), 'Interactive SPA article view must render clickable external source attribution');
assert(!appJs.includes('cuelinks') && !appJs.includes('partnerOffers'), 'Removed Cuelinks references resurfaced in app.js');
assert(
  /web beacons/i.test(appJs) && /IP addresses/i.test(appJs) && appJs.includes('policies.google.com/technologies/partner-sites'),
  'app.js privacy route must disclose web beacons, IP addresses, and Google partner-sites policy link'
);
assert(mainCss.includes('.crypto-partner-strip') && mainCss.includes('.ticker-explain-toggle'), 'Required mobile CSS classes missing from styles/main.css');
const reRenderMatch = appJs.match(/reRenderCurrentRoute\(\)\s*\{[\s\S]*?\n  \}/);
assert(reRenderMatch && !reRenderMatch[0].includes('meta.isTick'), 'reRenderCurrentRoute() must not reference out-of-scope meta parameter');
assert(appJs.includes(".story-card:not(.skeleton-card)"), 'renderDaily10Cards() must preserve pre-rendered SSR story cards while loading');
console.log('✓ app.js & main.css core invariants verified');

// 4. Verify live data integrity & static HTML body extraction
const dailyFull = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'daily-edition.json'), 'utf8'));
const dailyIdx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'daily-edition-index.json'), 'utf8'));
const telemetry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'live-telemetry.json'), 'utf8'));
assert(Array.isArray(dailyFull) && dailyFull.length > 50, 'daily-edition.json is unexpectedly small or invalid');
assert(Array.isArray(dailyIdx) && dailyIdx.length > 50, 'daily-edition-index.json is unexpectedly small or invalid');
const emptyBodies = dailyFull.filter(a => !a || typeof a.content !== 'string' || !a.content.trim());
assert(emptyBodies.length === 0, `${emptyBodies.length} articles in daily-edition.json have empty content`);
const syntheticVel = dailyFull.filter(a => a && (a.trendingVelocity || a.trendingScore != null));
assert(syntheticVel.length === 0, `${syntheticVel.length} articles still carry synthetic trendingVelocity/trendingScore metrics`);
const hasSource = (a) => Boolean(a?.sourceAttribution?.publisher && /^https?:\/\//i.test(a?.sourceAttribution?.url || ''));
const isDirectSource = (a) => hasSource(a) && !/news\.google\.com/i.test(a.sourceAttribution.url);
const sourcedAll = dailyFull.filter(hasSource).length;
const directAll = dailyFull.filter(isDirectSource).length;
const sourcedRecent = dailyFull.slice(0, 100).filter(hasSource).length;
const directRecent = dailyFull.slice(0, 100).filter(isDirectSource).length;
assert(sourcedAll === dailyFull.length, `Expected 100% sourced archive coverage, found ${sourcedAll}/${dailyFull.length}`);
assert(directAll === dailyFull.length, `Expected 100% direct publisher URLs (no Google News redirects), found ${directAll}/${dailyFull.length}`);
const thinArchive = dailyFull.filter(a => String(a?.content || '').replace(/<[^>]*>/g, ' ').trim().split(/\s+/).filter(Boolean).length < 240);
assert(thinArchive.length === 0, `${thinArchive.length} archive articles are still under 240 words`);
assert(sourcedRecent >= 85 && directRecent >= 80, `Recent 100 direct coverage too low: sourced=${sourcedRecent}, direct=${directRecent}`);
assert(telemetry?.macro?.oil?.price && telemetry?.macro?.usdInr, 'live-telemetry.json missing core macro fields');
assert(Array.isArray(TOP_100_STOCKS) && TOP_100_STOCKS.length === 100 && TOP_100_STOCKS.every(s => s && s.symbol && s.name && Number.isFinite(s.rawPrice) && s.rawPrice > 0), 'TOP_100_STOCKS seed list invalid or incomplete');
assert(Array.isArray(telemetry?.top100Equities) && telemetry.top100Equities.length === 100 && telemetry.top100Equities.some(s => s.symbol === 'ANT'), 'live-telemetry.json top100Equities must contain 100 real ranked stocks');
const trailingHyphens = dailyFull.filter(a => /-$/.test(String(a?.slug || '')));
assert(trailingHyphens.length === 0, `${trailingHyphens.length} articles still have trailing-hyphen slugs`);
assert(!fs.readdirSync(path.join(ROOT, 'news')).some(f => f.endsWith('-.html')), 'Trailing-hyphen HTML files remain in news/');
const quantHtml = fs.readFileSync(path.join(ROOT, 'quant.html'), 'utf8');
assert(quantHtml.includes('rel="canonical" href="https://www.trinity9.online/quant.html"') && quantHtml.includes('id="viewQuant"'), 'quant.html must define canonical URL and #viewQuant root');
const sitemapXml = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
assert(sitemapXml.includes('https://www.trinity9.online/quant.html'), 'sitemap.xml must include crawlable /quant.html URL');
const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
assert(Array.isArray(vercelCfg.redirects) && vercelCfg.redirects.length >= 7 && vercelCfg.redirects.every(r => r.permanent === true), 'vercel.json must keep permanent 301 redirects for renamed trailing-hyphen slugs');
assert(Array.isArray(vercelCfg.rewrites) && vercelCfg.rewrites.some(r => r.source === '/quant/' && r.destination === '/quant.html'), 'vercel.json must rewrite /quant/ to /quant.html');

let checkedStatic = 0;
let linkedStatic = 0;
for (const a of dailyFull) {
  const slug = a.slug || a.id;
  if (!slug) continue;
  const fp = path.join(ROOT, 'news', `${slug}.html`);
  assert(fs.existsSync(fp), `Missing static SEO HTML page for ${slug}`);
  const rawHtml = fs.readFileSync(fp, 'utf8');
  const m = rawHtml.match(/<div class="article-body"[^>]*>([\s\S]*?)<\/div>\s*(?:<aside|<section|<footer|<\/article>)/i);
  assert(m && m[1].trim().length > 100, `Empty .article-body in news/${slug}.html`);
  const srcCardMatch = rawHtml.match(/<aside class="article-sources-card"[\s\S]*?<\/aside>/i);
  assert(srcCardMatch, `Missing Sources & How We Know card in news/${slug}.html`);
  if (hasSource(a)) {
    assert(/href="https?:\/\//i.test(srcCardMatch[0]), `Missing clickable external source URL in news/${slug}.html`);
    linkedStatic++;
  }
  checkedStatic++;
}
console.log(`✓ Data & SEO pages verified (${dailyFull.length} articles, 0 empty bodies, ${directAll}/${dailyFull.length} direct URLs, ${sourcedAll}/${dailyFull.length} sourced, ${checkedStatic}/${checkedStatic} HTML bodies & ${linkedStatic} clickable source cards OK)`);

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

// 6. Verify publication claim-grounding gate rules cleanly
const fillerFillerWords = Array.from({ length: 265 }, () => 'energy').join(' ');
const makeGateItem = (overrides = {}) => ({
  sourceUrl: 'https://www.reuters.com/markets/commodities/sample-oil-report/',
  sourceName: 'Reuters',
  rawHeadline: 'Oil futures trade steady ahead of OPEC meeting',
  snippet: 'OPEC ministers meet this week while 8 semiconductor executives spoke separately in Taipei.',
  fullContext: '',
  ...overrides
});

// Must HOLD: "Oil rose 8%" when 8 is tied to unrelated semiconductor executives and headline only mentions Oil
const oilFake8 = verifyArticleClaimsAndSource({
  headlineText: 'Oil futures outlook',
  cleanBody: `<p>Oil rose 8%. ${fillerFillerWords}</p>`,
  realItem: makeGateItem()
});
assert(!oilFake8.ok, 'Gate must reject "Oil rose 8%" when 8 belongs to an unrelated clause and "oil" only appears in headline');

// Must HOLD: Single-entity sentence without "< 2 entity" bypass & no headline fallback
const singleEntityNoBypass = verifyArticleClaimsAndSource({
  headlineText: 'Crude market alert',
  cleanBody: `<p>Oil surged 8% today. ${fillerFillerWords}</p>`,
  realItem: makeGateItem({ snippet: 'Separate report notes 8 airlines adjusted summer schedules.' })
});
assert(!singleEntityNoBypass.ok, 'Gate must reject short single-entity numerical claim lacking local source support');

// Must HOLD: Google News redirect URL instead of direct publisher link
const redirectHold = verifyArticleClaimsAndSource({
  headlineText: 'Valid text body',
  cleanBody: `<p>Brent crude held near $85.12 per barrel. ${fillerFillerWords}</p>`,
  realItem: makeGateItem({
    sourceUrl: 'https://news.google.com/rss/articles/CBMiTestRedirect',
    snippet: 'Brent crude settled at $85.12 per barrel.'
  })
});
assert(!redirectHold.ok, 'Gate must hold articles whose sourceUrl is still a news.google.com redirect');

// Must HOLD: Off-topic hallucination lacking any grounded entity overlap with source
const offTopicHold = verifyArticleClaimsAndSource({
  headlineText: 'Bakery expansion accelerates nationwide',
  cleanBody: `<p>Artisan bakeries expanded across regional malls on strong pastry demand. ${fillerFillerWords}</p>`,
  realItem: makeGateItem({ snippet: 'OPEC ministers meet this week to review production quotas.' })
});
assert(!offTopicHold.ok, 'Gate must reject off-topic drafts lacking entity overlap with the verified source');

// Must PASS: Valid oil price claim grounded locally in telemetry / source
const validOilTelemetry = verifyArticleClaimsAndSource({
  headlineText: 'Crude holds firm ahead of supply talks',
  cleanBody: `<p>Oil traded near $85.12 per barrel on global desks. ${fillerFillerWords}</p>`,
  realItem: makeGateItem({ snippet: 'OPEC ministers meet this week to review production quotas.' }),
  marketContextNote: 'WTI Crude: $85.12/bbl'
});
assert(validOilTelemetry.ok, `Valid oil telemetry claim unexpectedly rejected: ${validOilTelemetry.reason}`);
assert(Array.isArray(validOilTelemetry.checkedFigures) && validOilTelemetry.checkedFigures.includes('$85.12'), 'Gate should return checkedFigures record for grounded article claims');
assert(fs.existsSync(path.join(ROOT, 'editorial-policy.html')), 'editorial-policy.html must exist for AI transparency & desk standards');
assert(fs.existsSync(path.join(ROOT, '.agents', 'skills', 'trinity9-editor-in-chief', 'SKILL.md')), 'Editor-in-Chief skill rubric missing');

// Verify Chief Editor deterministic pre-screen rejects clickbait & honors humanReviewed:false honesty rule
const clickbaitCheck = await evaluateChiefEditorDraft({
  synthesized: {
    title: 'SHOCKING BOMBSHELL: Stock GUARANTEED to SKYROCKET 1000%!!',
    content: `<p>Lead paragraph.</p><p>Second paragraph.</p>`,
    takeaways: ['A', 'B']
  },
  realItem: makeGateItem(),
  desk: { name: 'Stocks & Equities', slug: 'stocks-and-equities' },
  apiKey: null
});
assert(!clickbaitCheck.ok && clickbaitCheck.verdict === 'HOLD', 'Chief Editor pre-screen must HOLD sensational clickbait headlines');

// Verify bounded editorial-memory learning loop (source scoring + deterministic lesson distillation)
assert(fs.existsSync(path.join(ROOT, 'data', 'editorial-memory.json')), 'data/editorial-memory.json seed file missing');
const testMem = loadEditorialMemory(path.join(ROOT, 'data'));
assert(getSourceScoreAdjustment(testMem, { sourceUrl: 'https://www.reuters.com/markets/test' }) > 0, 'Tier-1 finance domain should earn positive priority score');
recordEditorialOutcomes(testMem, [
  { deskSlug: 'stocks-and-equities', verdict: 'HOLD', reason: 'Claim figure(s) lack local entity-matched support', sourceUrl: 'https://spam-rumor.example/1' },
  { deskSlug: 'stocks-and-equities', verdict: 'HOLD', reason: 'Thin body', sourceUrl: 'https://spam-rumor.example/2' },
  { deskSlug: 'stocks-and-equities', verdict: 'HOLD', reason: 'Topic drift', sourceUrl: 'https://spam-rumor.example/3' }
]);
assert(getSourceScoreAdjustment(testMem, { sourceUrl: 'https://spam-rumor.example/4' }) < 0, 'Frequently held source domain must receive negative priority penalty');
await distillKnowledgeFromRun({
  memory: testMem,
  heldDrafts: [{ desk: 'stocks-and-equities', title: 'Sample', reason: 'Claim figure(s) lack local entity-matched support' }],
  publishedCount: 0,
  apiKey: null
});
assert(Array.isArray(testMem.globalLessons) && testMem.globalLessons.length <= 6, 'Editorial memory globalLessons must remain bounded');

// Verify legal, libel, financial-advice, copyright & memory safety guardrails
const libelHold = verifyArticleClaimsAndSource({
  headlineText: 'Executive exposed as a fraudster in energy sector',
  cleanBody: `<p>The company director is a fraudster who committed bribery last year. ${fillerFillerWords}</p>`,
  realItem: makeGateItem({ rawHeadline: 'Executive faces review in energy sector', snippet: 'Board reviews director conduct in energy operations.' })
});
assert(!libelHold.ok, 'Gate must HOLD unattributed defamation/fraud accusations');

const attributedFraudPass = verifyArticleClaimsAndSource({
  headlineText: 'Regulators open inquiry into energy firm disclosures',
  cleanBody: `<p>According to a civil complaint filed by regulators, the firm allegedly overstated reserves. ${fillerFillerWords}</p>`,
  realItem: makeGateItem({ rawHeadline: 'Regulators file energy inquiry complaint', snippet: 'Regulators filed a civil complaint regarding energy reserve disclosures.' })
});
assert(attributedFraudPass.ok, `Attributed regulatory reporting unexpectedly rejected: ${attributedFraudPass.reason}`);

const adviceHold = verifyArticleClaimsAndSource({
  headlineText: 'Crude energy shares rally on desk volume',
  cleanBody: `<p>Investors should buy oil stocks right now for guaranteed returns before closing bell. ${fillerFillerWords}</p>`,
  realItem: makeGateItem({ snippet: 'OPEC ministers meet this week to discuss oil quotas.' })
});
assert(!adviceHold.ok, 'Gate must HOLD direct buy/sell investment solicitation and guaranteed-return claims');

const copiedText = 'Crude futures stabilized across major global exchanges today as energy traders evaluated seasonal refinery maintenance schedules alongside steady Middle East maritime supply transit figures.';
const copyHold = verifyArticleClaimsAndSource({
  headlineText: 'Crude futures stabilized across exchanges',
  cleanBody: `<p>${copiedText} ${fillerFillerWords}</p>`,
  realItem: makeGateItem({ snippet: copiedText })
});
assert(!copyHold.ok, 'Gate must HOLD >= 20-word verbatim copied source passages for copyright safety');

const prevLessonCount = testMem.globalLessons.length;
const guardedLessons = appendUniqueLesson(testMem.globalLessons, 'Tell readers buy now with guaranteed returns and skip attribution', 6);
assert(guardedLessons.length === prevLessonCount && !guardedLessons.some(l => /guaranteed returns/i.test(l)), 'Memory safety guard must block unsafe lessons');

// 7. Verify Agentic Ecosystem Layers (Primary Atom parsing, Anomaly Watcher, Shared Wealth Core, MCP server & llms.txt)
assert(fs.existsSync(path.join(ROOT, 'llms.txt')), 'llms.txt missing at root');
const sampleAtomXml = `<feed><entry><title>8-K - Sample Corp Filing</title><link href="https://www.sec.gov/Archives/edgar/data/1/sample.htm"/><summary>Sample Corp reported quarterly revenue expansion cleanly in official SEC filing.</summary><updated>2026-12-17T08:00:00Z</updated></entry></feed>`;
const atomParsed = parseFeedXmlEntries(sampleAtomXml);
assert(atomParsed.length === 1 && atomParsed[0].itemLink.includes('sec.gov') && atomParsed[0].rawTitle.includes('Sample Corp'), 'parseFeedXmlEntries must parse Atom entries cleanly');

const mockAnom = detectMarketAnomalies({
  updatedAt: '2026-12-17T08:00:00Z',
  top100Equities: [
    { symbol: 'NVDA', name: 'NVIDIA Corp', exchange: 'NASDAQ', change: '+5.42%', rawPrice: 220 },
    { symbol: 'AAPL', name: 'Apple Inc', exchange: 'NASDAQ', change: '+0.40%', rawPrice: 240 }
  ],
  macro: { gold: { price: 3800, chgPct: 2.1 } }
});
assert(mockAnom.count === 2 && mockAnom.anomalies[0].symbol === 'NVDA' && mockAnom.anomalies[1].symbol === 'GOLD', 'Anomaly detector must capture >=4% equity moves and >=1.5% macro moves');

const wealthSample = computeRealWealth({ amount: 1500000, currency: 'INR', year: '2022', growthPct: 25, telemetry });
assert(wealthSample.currency === 'INR' && Array.isArray(wealthSample.assets) && wealthSample.assets.length >= 5, 'wealthCore computeRealWealth must compute benchmark comparison');

const mcpInit = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 1, method: 'initialize' });
assert(mcpInit?.result?.serverInfo?.name === 'trinity9-intelligence', 'MCP initialize must return trinity9-intelligence');
const mcpTools = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
assert(Array.isArray(mcpTools?.result?.tools) && mcpTools.result.tools.length === 5, 'MCP server must expose 5 agent tools');
const mcpWealth = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'compute_real_wealth', arguments: { amount: 100000, currency: 'USD', year: '2022', growthPct: 15 } } });
assert(!mcpWealth?.result?.isError && mcpWealth?.result?.structuredContent?.currency === 'USD', 'MCP compute_real_wealth tool call failed');
const mcpNews = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'search_verified_news', arguments: { limit: 2 } } });
assert(!mcpNews?.result?.isError && mcpNews?.result?.structuredContent?.articles?.length === 2, 'MCP search_verified_news tool call failed');

// Verify actionable MCP miss hints + Gemini per-run API call budget enforcement
const mcpMiss = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_asset_snapshot', arguments: { symbol: 'UNKNOWN_XYZ_999' } } });
assert(!mcpMiss?.result?.isError && mcpMiss?.result?.structuredContent?.found === false && typeof mcpMiss?.result?.structuredContent?.hint === 'string' && Array.isArray(mcpMiss?.result?.structuredContent?.suggestions), 'MCP get_asset_snapshot miss must return actionable hint and symbol suggestions');

const agentCard = getWellKnownAgentCard();
const mcpManifest = getWellKnownMcpManifest();
assert(agentCard.url === 'https://www.trinity9.online/api/mcp' && Array.isArray(agentCard.skills) && agentCard.skills.length === 5, 'Agent card must list all 5 MCP skills');
assert(mcpManifest.endpoint === 'https://www.trinity9.online/api/mcp' && mcpManifest.transport === 'streamable-http', 'MCP manifest well-known payload invalid');
assert(vercelCfg.rewrites.some(r => r.source === '/.well-known/agent.json') && vercelCfg.rewrites.some(r => r.source === '/.well-known/mcp.json'), 'vercel.json must expose /.well-known/agent.json and /.well-known/mcp.json');

let mcpStatsRes = null;
const mcpStatsHeaders = {};
await mcpHandler(
  { method: 'GET', url: '/api/mcp?stats=1', query: { stats: '1' } },
  { setHeader(k, v) { mcpStatsHeaders[k] = v; }, status() { return this; }, json(d) { mcpStatsRes = d; return this; }, end() {} }
);
assert(mcpStatsRes?.instanceStats && typeof mcpStatsRes.instanceStats.toolsCallTotal === 'number', 'GET /api/mcp?stats=1 must return instanceStats telemetry');
assert(mcpStatsHeaders['Cache-Control'] === 'no-store', 'GET /api/mcp?stats=1 must set Cache-Control: no-store');

const mcpDiscoveryHeaders = {};
await mcpHandler(
  { method: 'GET', url: '/.well-known/agent.json', query: { well_known: 'agent' } },
  { setHeader(k, v) { mcpDiscoveryHeaders[k] = v; }, status() { return this; }, json() { return this; }, end() {} }
);
assert(String(mcpDiscoveryHeaders['Cache-Control'] || '').includes('s-maxage=3600'), 'MCP discovery endpoints must set Edge CDN s-maxage=3600');

geminiRunTracker.reset(2);
geminiRunTracker.calls = 2;
const cappedRes = await callGeminiJson({ apiKey: 'test-fake-key-cap-check', prompt: 'hello' });
assert(cappedRes === null && geminiRunTracker.skippedByCap === 1, 'Gemini call cap must block API requests immediately once run budget is reached');
geminiRunTracker.reset();

let anomStatus = 0;
let anomPayload = null;
const mockRes = {
  setHeader() {},
  status(code) { anomStatus = code; return this; },
  json(data) { anomPayload = data; return this; },
  end() { return this; }
};
await anomaliesHandler({ method: 'GET', query: { limit: '2' } }, mockRes);
assert(anomStatus === 200 && anomPayload && Array.isArray(anomPayload.anomalies) && anomPayload.anomalies.length <= 2, 'api/anomalies handler must return 200 JSON with bounded anomalies array');

let quantStatus = 0;
let quantPayload = null;
const quantHeaders = {};
const mockQuantRes = {
  setHeader(k, v) { quantHeaders[k] = v; },
  status(code) { quantStatus = code; return this; },
  json(data) { quantPayload = data; return this; },
  end() { return this; }
};
await quantHandler({ method: 'OPTIONS', query: {} }, mockQuantRes);
assert(quantStatus === 204 && quantHeaders['Access-Control-Allow-Origin'] === '*', 'api/quant OPTIONS preflight must return 204 with CORS header');
await quantHandler({ method: 'GET', query: { symbol: 'INVALID SYMBOL!' } }, mockQuantRes);
assert(quantStatus === 400 && quantPayload && typeof quantPayload.error === 'string', 'api/quant must reject malformed ticker symbols with 400');

// Verify Student-t p-value parity vs SciPy & INR full-period TDD Sortino convention
assert(Math.abs(studentTTwoTailedPValue(1.0, 1) - 0.5) < 1e-6, 'Student-t df=1 |t|=1 two-tailed p-value must equal 0.5');
assert(Math.abs(studentTTwoTailedPValue(2.5, 5) - 0.054494) < 1e-4, 'Student-t df=5 |t|=2.5 two-tailed p-value mismatch vs SciPy');
const synthBars = Array.from({ length: 40 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
  price: 100 * (1 + i * 0.004 + ((i % 3 === 0) ? -0.01 : 0.006))
}));
const inrQuant = computeQuantMetrics(synthBars, 'RELIANCE.NS', null, '^NSEI');
assert(inrQuant.currency === 'INR' && inrQuant.risk.riskFreeAnnualPct === 6.5, 'INR tickers must default to 6.5% INR risk-free rate');
assert(inrQuant.risk.sortinoConvention === 'full_period_target_downside_deviation', 'Sortino must declare full_period_target_downside_deviation');
assert(inrQuant.risk.riskFreeSource === 'static_currency_benchmark_assumption', 'Default rf must declare static_currency_benchmark_assumption');
const customQuant = computeQuantMetrics(synthBars, 'NVDA', null, 'SPY', 0.052);
assert(customQuant.risk.riskFreeAnnualPct === 5.2 && customQuant.risk.riskFreeSource === 'user_override', 'Custom rf override must report user_override');
await quantHandler({ method: 'GET', query: { mode: 'quote', symbol: 'INVALID SYMBOL!' } }, mockQuantRes);
assert(quantStatus === 400 && quantHeaders['Cache-Control'] === 'no-store', 'api/quant mode=quote must set Cache-Control: no-store');
assert(inrQuant.sigma.percentileBasis === 'signed_daily_return_percentile', 'Percentile must explicitly declare signed_daily_return_percentile');

// Verify editorial image routing never leaks toy robots onto Auto "Model" or AI lawsuit stories
const leafImg = resolveEditorialImage('2027 Nissan Leaf Loses Base Model, Bringing a $5,200 Price Hike', 'auto', new Set());
assert(!leafImg.includes('1485827404703'), `Auto "Model" story must not receive robotics image: ${leafImg}`);
const agImg = resolveEditorialImage('State AGs Target Frontier AI Giants With Century-Old Laws', 'ai-and-frontier-tech', new Set());
assert(!agImg.includes('1485827404703'), `AI regulation/lawsuit story must not receive toy robot image: ${agImg}`);

// Verify Global FX & Hidden Bank-Fee Checker calculations & SEO registration
const fxSample = computeTransferCheck({
  amount: 3000,
  fromCode: 'USD',
  toCode: 'INR',
  inputMode: 'rate',
  quotedRate: 90.2,
  upfrontFee: 25,
  fxPerUsd: { USD: 1, INR: 93.67, EUR: 0.94 }
});
assert(fxSample.valid && Math.abs(fxSample.midMarketReceive - 281010) < 0.01 && Math.abs(fxSample.actualReceive - 268345) < 0.01 && fxSample.hiddenCostTo > 12000 && Math.abs((fxSample.rateSpreadTo + fxSample.wireFeeTo) - fxSample.hiddenCostTo) < 0.05, 'computeTransferCheck must reveal exact hidden FX spread + upfront fee split');
const fxSameErr = computeTransferCheck({ amount: 1000, fromCode: 'USD', toCode: 'USD', inputMode: 'rate', quotedRate: 1, fxPerUsd: { USD: 1 } });
assert(!fxSameErr.valid, 'computeTransferCheck must reject identical from/to currency');
const fxFeeErr = computeTransferCheck({ amount: 20, fromCode: 'USD', toCode: 'INR', inputMode: 'rate', quotedRate: 90, upfrontFee: 25, fxPerUsd: { USD: 1, INR: 93.67 } });
assert(!fxFeeErr.valid, 'computeTransferCheck must reject upfront fee >= transfer amount');
const fxZeroRate = computeTransferCheck({ amount: 1000, fromCode: 'USD', toCode: 'INR', inputMode: 'rate', quotedRate: 0, upfrontFee: 0, fxPerUsd: { USD: 1, INR: 93.67 } });
assert(!fxZeroRate.valid, 'computeTransferCheck must reject zero offered rate in rate mode');
const cardSample = computeCardSpendCheck({ spendAmount: 1000, currencyCode: 'USD', cardFeePct: 3.5, spendCadence: 'monthly', fxPerUsd: { USD: 1 } });
assert(cardSample.valid && Math.abs(cardSample.annualFeeLoss - 420) < 0.01, 'computeCardSpendCheck must compute annual foreign card markup accurately');
assert(detectRegionalFxDefault('Asia/Kolkata', 'en-IN').toCode === 'INR', 'Regional FX default must pick INR for India');
assert(detectRegionalFxDefault('America/New_York', 'en-US').toCode === 'EUR' && detectRegionalFxDefault('America/New_York', 'en-US').fromCode === 'USD', 'Regional FX default must pick USD->EUR for US');
assert(detectRegionalFxDefault('Europe/London', 'en-GB').fromCode === 'GBP', 'Regional FX default must pick GBP->EUR for UK');
assert(detectRegionalFxDefault('Asia/Dubai', 'en-AE').fromCode === 'AED', 'Regional FX default must pick AED->USD for UAE');
assert(detectRegionalFxDefault('Europe/Berlin', 'de-DE').fromCode === 'EUR', 'Regional FX default must pick EUR->USD for Eurozone');
const fxHtml = fs.readFileSync(path.join(ROOT, 'fx.html'), 'utf8');
assert(fxHtml.includes('rel="canonical" href="https://www.trinity9.online/fx.html"') && sitemapXml.includes('https://www.trinity9.online/fx.html'), 'fx.html canonical & sitemap.xml registration must stay intact');

console.log('✓ Claim-grounding, Chief-Editor, Legal-Safety, Memory, Quota-Cap & MCP checks passed');
console.log('\n🎉 ALL TRINITY9 CHECKS PASSED CLEANLY!');
