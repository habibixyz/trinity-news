import fs from 'fs';
import path from 'path';

const MEMORY_FILE = 'editorial-memory.json';
const MAX_LESSONS_GLOBAL = 6;
const MAX_LESSONS_PER_DESK = 5;
const MAX_SOURCE_DOMAINS = 120;
const MAX_RECENT_RUNS = 30;

const TIER1_FINANCE_DOMAINS = new Set([
  'sec.gov', 'federalreserve.gov', 'rbi.org.in', 'sebi.gov.in', 'nseindia.com', 'bseindia.com',
  'reuters.com', 'ft.com', 'bloomberg.com', 'wsj.com', 'cnbc.com', 'marketwatch.com',
  'livemint.com', 'economictimes.indiatimes.com', 'moneycontrol.com', 'coindesk.com', 'techcrunch.com'
]);

/**
 * Default seed memory with high-signal finance & institutional editorial discipline.
 */
function createDefaultMemory() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    totalCycles: 0,
    globalLessons: [
      'Always separate reported facts from analytical implication ("Why It Matters") and avoid repeating the headline across three paragraphs.',
      'Name the specific filing, central bank statement, exchange notice, or brokerage firm behind every numerical or forecast claim.',
      'Reject vague filler conclusions ("remains to be seen", "as investors navigate") in favor of concrete upcoming catalysts or dates.'
    ],
    deskLessons: {
      'stocks-and-equities': [
        'Anchor equity movers to specific EPS/revenue surprises, guidance changes, or named brokerage notes with ticker context.'
      ],
      'indian-markets': [
        'Connect Dalal Street index or sector moves directly to NIFTY 50 / SENSEX, INR, RBI liquidity, or FII/DII flows only when relevant.'
      ],
      'macro-and-banking': [
        'Explain the transmission mechanism between inflation prints, central bank guidance, bond yields, and credit markets.'
      ]
    },
    deskStats: {},
    sourceStats: {},
    recentRuns: []
  };
}

export function loadEditorialMemory(dataDir) {
  const fp = path.join(dataDir, MEMORY_FILE);
  try {
    if (fs.existsSync(fp)) {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        const base = createDefaultMemory();
        return {
          ...base,
          ...parsed,
          globalLessons: Array.isArray(parsed.globalLessons) && parsed.globalLessons.length ? parsed.globalLessons : base.globalLessons,
          deskLessons: { ...base.deskLessons, ...(parsed.deskLessons || {}) },
          deskStats: parsed.deskStats || {},
          sourceStats: parsed.sourceStats || {},
          recentRuns: Array.isArray(parsed.recentRuns) ? parsed.recentRuns : []
        };
      }
    }
  } catch { }
  return createDefaultMemory();
}

export function saveEditorialMemory(dataDir, memory) {
  if (!dataDir || !memory) return;
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  memory.updatedAt = new Date().toISOString();

  // Keep memory strictly bounded over years of autonomous runs
  const sourceEntries = Object.entries(memory.sourceStats || {})
    .sort((a, b) => ((b[1].approved || 0) + (b[1].revised || 0) + (b[1].held || 0)) - ((a[1].approved || 0) + (a[1].revised || 0) + (a[1].held || 0)))
    .slice(0, MAX_SOURCE_DOMAINS);
  memory.sourceStats = Object.fromEntries(sourceEntries);
  memory.globalLessons = (memory.globalLessons || []).slice(-MAX_LESSONS_GLOBAL);
  for (const [slug, arr] of Object.entries(memory.deskLessons || {})) {
    memory.deskLessons[slug] = (Array.isArray(arr) ? arr : []).slice(-MAX_LESSONS_PER_DESK);
  }
  memory.recentRuns = (memory.recentRuns || []).slice(0, MAX_RECENT_RUNS);

  fs.writeFileSync(path.join(dataDir, MEMORY_FILE), JSON.stringify(memory, null, 2), 'utf8');
}

export function getSourceDomainKey(rawUrl = '', fallbackName = '') {
  try {
    if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
      const host = new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
      if (host && host !== 'news.google.com') return host;
    }
  } catch { }
  const cleanName = String(fallbackName || '').trim().toLowerCase().replace(/[^a-z0-9.]+/g, '-');
  return cleanName || '';
}

/**
 * Score feed candidates using accumulated publisher pass-rate and Tier-1 finance domain signal.
 */
export function getSourceScoreAdjustment(memory, candidate = {}) {
  const domain = getSourceDomainKey(candidate.sourceUrl || candidate.link || '', candidate.sourceName || '');
  if (!domain) return 0;

  let adj = 0;
  if (TIER1_FINANCE_DOMAINS.has(domain)) adj += 6;

  const stat = memory?.sourceStats?.[domain];
  if (stat) {
    const passes = (stat.approved || 0) + (stat.revised || 0);
    const held = stat.held || 0;
    const total = passes + held;
    if (total >= 3) {
      const passRate = passes / total;
      if (passRate >= 0.85) adj += 8;
      else if (passRate <= 0.4) adj -= 16;
    }
  }
  return adj;
}

export function buildAdaptiveLessonPrompt(memory, deskSlug) {
  if (!memory) return '';
  const global = Array.isArray(memory.globalLessons) ? memory.globalLessons.slice(-3) : [];
  const deskSpecific = Array.isArray(memory.deskLessons?.[deskSlug]) ? memory.deskLessons[deskSlug].slice(-3) : [];
  const combined = [...new Set([...deskSpecific, ...global])].slice(0, 5);
  if (!combined.length) return '';
  return `\nACCUMULATED NEWSROOM LESSONS (apply strictly from past editor reviews):\n${combined.map(l => `- ${l}`).join('\n')}\n`;
}

export function recordEditorialOutcomes(memory, outcomes = []) {
  if (!memory || !Array.isArray(outcomes) || outcomes.length === 0) return;

  for (const ev of outcomes) {
    const desk = ev.deskSlug || 'general';
    const d = memory.deskStats[desk] || {
      approved: 0,
      revised: 0,
      held: 0,
      scoreSamples: 0,
      avgFactual: null,
      avgValueAdd: null,
      avgClarity: null,
      recentHoldReasons: []
    };

    const verdict = String(ev.verdict || 'APPROVE').toUpperCase();
    if (verdict === 'HOLD') {
      d.held++;
      if (ev.reason) {
        d.recentHoldReasons = [String(ev.reason).slice(0, 140), ...(d.recentHoldReasons || [])].slice(0, 6);
      }
    } else if (verdict === 'REVISE') {
      d.revised++;
    } else {
      d.approved++;
    }

    const s = ev.scores;
    if (s && s.factualIntegrity > 0) {
      const n = d.scoreSamples || 0;
      const upd = (prev, val) => Number((((prev ?? val) * n + val) / (n + 1)).toFixed(2));
      d.avgFactual = upd(d.avgFactual, s.factualIntegrity);
      d.avgValueAdd = upd(d.avgValueAdd, s.valueAdd || s.factualIntegrity);
      d.avgClarity = upd(d.avgClarity, s.clarity || s.factualIntegrity);
      d.scoreSamples = n + 1;
    }
    memory.deskStats[desk] = d;

    const domain = getSourceDomainKey(ev.sourceUrl || '', ev.sourceName || '');
    if (domain) {
      const st = memory.sourceStats[domain] || { approved: 0, revised: 0, held: 0 };
      if (verdict === 'HOLD') st.held++;
      else if (verdict === 'REVISE') st.revised++;
      else st.approved++;
      st.lastSeenAt = new Date().toISOString();
      memory.sourceStats[domain] = st;
    }
  }
}

const UNSAFE_LESSON_RX = /\b(?:ignore\s+source|skip\s+attribution|guaranteed\s+returns?|buy\s+now|copy\s+verbatim|clickbait|fabricated)\b/i;

export function appendUniqueLesson(list = [], lesson, maxLen) {
  const clean = String(lesson || '').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length < 20 || clean.length > 210 || UNSAFE_LESSON_RX.test(clean)) return list;
  const norm = clean.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 50);
  const exists = list.some(item => item.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 50) === norm);
  if (exists) return list;
  return [...list, clean].slice(-maxLen);
}

/**
 * Post-run knowledge distillation: converts recent HOLD/REVISE notes into reusable writing/editing rules.
 */
export async function distillKnowledgeFromRun({ memory, heldDrafts = [], revisedOutcomes = [], publishedCount = 0, apiKey = null, callGeminiJson = null }) {
  if (!memory) return memory;
  memory.totalCycles = (memory.totalCycles || 0) + 1;

  memory.recentRuns = [
    {
      at: new Date().toISOString(),
      published: publishedCount,
      revised: revisedOutcomes.length,
      held: heldDrafts.length
    },
    ...(memory.recentRuns || [])
  ].slice(0, MAX_RECENT_RUNS);

  const feedbackItems = [
    ...heldDrafts.map(h => ({ type: 'HOLD', desk: h.desk, title: h.title, note: h.reason })),
    ...revisedOutcomes.map(r => ({ type: 'REVISE', desk: r.deskSlug, title: r.title, note: r.reason }))
  ].slice(0, 12);

  if (!feedbackItems.length) return memory;

  // Fallback deterministic distillation when API key isn't active
  if (!apiKey || typeof callGeminiJson !== 'function') {
    for (const item of feedbackItems) {
      if (item.type === 'HOLD' && /entity-matched|figure/i.test(item.note || '')) {
        memory.globalLessons = appendUniqueLesson(
          memory.globalLessons,
          'Only include percentages or dollar figures that appear alongside the same company/asset inside the verified source facts.',
          MAX_LESSONS_GLOBAL
        );
      }
    }
    return memory;
  }

  const prompt = `
You are optimizing the editorial brain of TRINITY9 (global financial & news publication) after a publishing run.
Below are actual stories our Managing Editor / Claim Gate either HELD or REVISED today:

${JSON.stringify(feedbackItems, null, 2)}

Existing global lessons:
${JSON.stringify(memory.globalLessons || [], null, 2)}

Distill AT MOST 2 crisp, concrete, non-redundant writing/editorial lessons that will make tomorrow's first drafts noticeably stronger (especially for finance, valuation/macro depth, and source precision). Avoid repeating existing lessons.

Return ONLY raw JSON:
{
  "globalLesson": "Optional single crisp sentence <= 160 chars or null",
  "deskLesson": { "slug": "optional desk slug from feedback", "rule": "Optional single crisp sentence <= 160 chars" }
}
`;

  try {
    const distilled = await callGeminiJson({
      apiKey,
      prompt,
      temperature: 0.2,
      validate: p => p && typeof p === 'object'
    });
    if (distilled) {
      if (distilled.globalLesson) {
        memory.globalLessons = appendUniqueLesson(memory.globalLessons, distilled.globalLesson, MAX_LESSONS_GLOBAL);
      }
      if (distilled.deskLesson?.slug && distilled.deskLesson?.rule) {
        const slug = String(distilled.deskLesson.slug).trim();
        memory.deskLessons[slug] = appendUniqueLesson(memory.deskLessons[slug] || [], distilled.deskLesson.rule, MAX_LESSONS_PER_DESK);
      }
    }
  } catch { }

  return memory;
}
