import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readCachedTelemetry, refreshTelemetry } from '../scripts/telemetryUpdater.js';
import { detectMarketAnomalies, readMarketAnomalies } from '../scripts/anomalyWatcher.js';
import { CURRENCY_CONFIG, computeRealWealth, fmtMoney } from '../js/wealthCore.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const MCP_PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = {
  name: 'trinity9-intelligence',
  version: '1.0.0'
};

const mcpInstanceStats = {
  startedAt: new Date().toISOString(),
  requestsTotal: 0,
  initializeTotal: 0,
  toolsListTotal: 0,
  toolsCallTotal: 0,
  errorsTotal: 0,
  lastCallAt: null,
  byTool: {}
};

export function getWellKnownMcpManifest() {
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
    name: 'io.github.habibixyz/trinity9-intelligence',
    title: 'TRINITY9 Intelligence',
    description: 'Live global equities, India markets, sourced news, anomalies & purchasing-power MCP server.',
    version: SERVER_INFO.version,
    protocolVersion: MCP_PROTOCOL_VERSION,
    endpoint: 'https://www.trinity9.online/api/mcp',
    transport: 'streamable-http',
    authentication: { type: 'none' },
    docs: 'https://www.trinity9.online/llms.txt',
    tools: MCP_TOOLS
  };
}

export function getWellKnownAgentCard() {
  return {
    name: 'TRINITY9 Intelligence',
    description: 'Live financial telemetry, Top 100 equities, Indian markets (SENSEX/NIFTY), anomaly detection, real purchasing-power calculator, and source-attributed global news dispatches.',
    url: 'https://www.trinity9.online/api/mcp',
    documentationUrl: 'https://www.trinity9.online/llms.txt',
    provider: {
      organization: 'TRINITY9',
      url: 'https://www.trinity9.online'
    },
    version: SERVER_INFO.version,
    capabilities: {
      streaming: false,
      pushNotifications: false,
      stateTransitionHistory: false,
      mcp: true
    },
    authentication: {
      schemes: ['none']
    },
    defaultInputModes: ['application/json', 'text/plain'],
    defaultOutputModes: ['application/json', 'text/plain'],
    skills: MCP_TOOLS.map((tool) => ({
      id: tool.name,
      name: tool.name,
      description: tool.description,
      tags: ['finance', 'markets', 'news', 'trinity9']
    }))
  };
}

const MCP_TOOLS = [
  {
    name: 'get_market_pulse',
    description: 'Get live global market snapshot from TRINITY9: Global/US/India equity caps, Stock & Crypto Fear & Greed indices, macro yields, NSE FII/DII flows, and active market anomalies. Set response_format="concise" (default) for compact tokens or "detailed" for full central bank tables.',
    inputSchema: {
      type: 'object',
      properties: {
        response_format: { type: 'string', enum: ['concise', 'detailed'], description: 'Output detail level (default concise).' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_asset_snapshot',
    description: 'Look up a live quote across TRINITY9 Top 100 Equities, India benchmarks (SENSEX/NIFTY50), or World Indices, plus matching source-attributed news dispatches. Use concise ticker symbols like NVDA, AAPL, ANT, RELIANCE.NS, SENSEX, GOLD.',
    inputSchema: {
      type: 'object',
      properties: {
        symbol: { type: 'string', description: 'Ticker or company name (e.g. NVDA, AAPL, ANT, RELIANCE.NS, SENSEX, GOLD).' },
        response_format: { type: 'string', enum: ['concise', 'detailed'], description: 'Output detail level (default concise).' }
      },
      required: ['symbol'],
      additionalProperties: false
    }
  },
  {
    name: 'compute_real_wealth',
    description: 'Calculate real purchasing-power performance of a salary or portfolio since 2000-present against 24K Physical Gold, USD, S&P 500, NIFTY 50, Nasdaq, and Bitcoin across 9 currencies (INR, USD, EUR, GBP, AED, SGD, JPY, AUD, CAD).',
    inputSchema: {
      type: 'object',
      properties: {
        amount: { type: 'number', description: 'Baseline amount in the chosen currency (e.g. 1500000).' },
        currency: { type: 'string', description: 'Currency code: INR, USD, EUR, GBP, AED, SGD, JPY, AUD, CAD.' },
        year: { type: 'string', description: 'Comparison base year between 2000 and present (e.g. 2022).' },
        growthPct: { type: 'number', description: 'Cumulative nominal percentage growth since base year (e.g. 25).' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'search_verified_news',
    description: 'Search TRINITY9 100%-sourced archive of dispatches using 1-4 concise keywords and/or an optional desk slug. Use response_format="concise" (default) for headlines/sources/URLs or "detailed" to include subtitles and takeaways.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '2-4 short keywords (e.g. "Nvidia", "RBI rate", "Bitcoin ETF").' },
        desk: { type: 'string', description: 'Optional desk slug (e.g. stocks-and-equities, indian-markets, crypto-and-digital-assets, macro-and-banking).' },
        limit: { type: 'number', description: 'Max articles to return (1-15, default 6).' },
        response_format: { type: 'string', enum: ['concise', 'detailed'], description: 'Output detail level (default concise).' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_market_anomalies',
    description: 'Retrieve live market anomalies (>=4% Top 100 Equity/Crypto moves or >=1.5% index/commodity swings) detected by TRINITY9 anomaly watcher.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  }
];

function loadIndexArticles() {
  for (const rel of ['data/daily-edition-index.json', 'data/daily-edition.json']) {
    const fp = path.join(ROOT_DIR, rel);
    if (fs.existsSync(fp)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
        if (Array.isArray(parsed) && parsed.length) return parsed;
      } catch { }
    }
  }
  return [];
}

async function getTelemetrySafe() {
  let tel = readCachedTelemetry();
  if (!tel) {
    tel = await refreshTelemetry({ force: false, maxAgeMs: 300_000 }).catch(() => null);
  }
  return tel || {};
}

export async function executeMcpToolCall(name, args = {}) {
  const telemetry = await getTelemetrySafe();

  if (name === 'get_market_pulse') {
    const detailed = String(args.response_format || 'concise').toLowerCase() === 'detailed';
    const anomaliesSnap = detectMarketAnomalies(telemetry);
    return {
      updatedAt: telemetry.updatedAt || null,
      worldEquities: telemetry.worldEquities || null,
      cryptoGlobal: telemetry.cryptoGlobal || null,
      stockFearGreed: telemetry.stockFearGreed || null,
      cryptoFearGreed: telemetry.cryptoFearGreed || null,
      macro: telemetry.macro || null,
      nseFlows: telemetry.nseFlows || null,
      ...(detailed ? { centralBanks: telemetry.centralBanks || [] } : {}),
      topAnomalies: anomaliesSnap.anomalies.slice(0, detailed ? 10 : 4).map(a => ({
        symbol: a.symbol,
        changeFormatted: a.changeFormatted,
        priceFormatted: a.priceFormatted
      })),
      webUrl: 'https://www.trinity9.online/#/data'
    };
  }

  if (name === 'get_asset_snapshot') {
    const q = String(args.symbol || '').trim().toUpperCase();
    const detailed = String(args.response_format || 'concise').toLowerCase() === 'detailed';
    if (!q) throw new Error('symbol parameter is required (e.g. NVDA, AAPL, ANT, SENSEX, RELIANCE.NS)');
    const pool = [
      ...(telemetry.top100Equities || []),
      ...(telemetry.usEquities || []),
      ...(telemetry.worldIndices || [])
    ];
    const match = pool.find(item =>
      String(item.symbol || '').toUpperCase() === q
      || String(item.symbol || '').replace(/\.NS$/i, '').toUpperCase() === q
      || String(item.name || '').toUpperCase().includes(q)
    ) || null;

    if (!match) {
      const prefix = q.slice(0, 2);
      const suggestions = [...new Set(
        pool
          .filter(item => String(item.symbol || '').toUpperCase().startsWith(prefix) || String(item.name || '').toUpperCase().includes(prefix))
          .map(item => item.symbol)
      )].slice(0, 5);
      return {
        query: q,
        found: false,
        hint: `No exact ticker match for "${q}". Try exact ticker symbols like NVDA, AAPL, ANT, SENSEX, RELIANCE.NS, or search related news via search_verified_news.`,
        suggestions: suggestions.length ? suggestions : ['NVDA', 'AAPL', 'MSFT', 'SENSEX', 'ANT'],
        chartUrl: 'https://www.trinity9.online/#/charts'
      };
    }

    const articles = loadIndexArticles()
      .filter(a => {
        const hay = `${a.title || ''} ${a.subtitle || ''} ${(a.tags || []).join(' ')}`.toUpperCase();
        return hay.includes(q) || (match?.name && hay.includes(String(match.name).split(/\s+/)[0].toUpperCase()));
      })
      .slice(0, detailed ? 5 : 3)
      .map(a => ({
        title: a.title,
        desk: a.category,
        date: a.date,
        url: `https://www.trinity9.online/news/${a.slug || a.id}.html`,
        sourcePublisher: a.sourceAttribution?.publisher || null,
        sourceUrl: a.sourceAttribution?.url || null
      }));

    return {
      query: q,
      found: true,
      asset: detailed ? match : {
        symbol: match.symbol,
        name: match.name,
        price: match.value || match.priceFormatted,
        change: match.change || match.changeFormatted,
        marketCap: match.marketCap || null,
        rank: match.rank || null
      },
      relatedDispatches: articles,
      chartUrl: `https://www.trinity9.online/#/ticker/${encodeURIComponent(match.symbol)}`
    };
  }

  if (name === 'compute_real_wealth') {
    const currency = String(args.currency || 'INR').toUpperCase();
    const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR;
    const res = computeRealWealth({
      amount: args.amount !== undefined ? Number(args.amount) : cfg.defaultAmt,
      year: String(args.year || '2022'),
      growthPct: args.growthPct !== undefined ? Number(args.growthPct) : 25,
      currency: cfg.code,
      telemetry
    });
    return {
      verdict: res.verdict,
      currency: res.currency,
      baseYear: res.baseYear,
      baseNominalFormatted: fmtMoney(res.baseNominal, res.currency),
      todayNominalFormatted: fmtMoney(res.todayNominal, res.currency),
      goldPowerDeltaPct: Number(res.goldPowerDeltaPct.toFixed(2)),
      usdDeltaPct: Number(res.usdDeltaPct.toFixed(2)),
      neededForGoldParityFormatted: fmtMoney(res.neededForGoldParity, res.currency),
      benchmarks: res.assets.map(a => ({
        label: a.label,
        valueFormatted: fmtMoney(a.value, res.currency),
        returnPct: Number(a.pct.toFixed(2))
      })),
      interactiveToolUrl: 'https://www.trinity9.online/#/wealth'
    };
  }

  if (name === 'search_verified_news') {
    const q = String(args.query || '').trim().toLowerCase();
    const desk = String(args.desk || '').trim().toLowerCase();
    const detailed = String(args.response_format || 'concise').toLowerCase() === 'detailed';
    const limit = Math.min(15, Math.max(1, Number(args.limit) || 6));
    const terms = q.split(/\s+/).filter(Boolean);

    const hits = loadIndexArticles()
      .filter(a => {
        if (desk && String(a.categorySlug || '').toLowerCase() !== desk) return false;
        if (!terms.length) return true;
        const hay = `${a.title || ''} ${a.subtitle || ''} ${a.category || ''} ${(a.tags || []).join(' ')}`.toLowerCase();
        return terms.every(t => hay.includes(t));
      })
      .slice(0, limit)
      .map(a => detailed ? ({
        title: a.title,
        subtitle: a.subtitle,
        desk: a.category,
        deskSlug: a.categorySlug,
        date: a.date,
        publishedIso: a.publishedIso,
        trinityUrl: `https://www.trinity9.online/news/${a.slug || a.id}.html`,
        sourcePublisher: a.sourceAttribution?.publisher || null,
        sourceUrl: a.sourceAttribution?.url || null,
        takeaways: a.takeaways || []
      }) : ({
        title: a.title,
        desk: a.categorySlug,
        date: a.date,
        trinityUrl: `https://www.trinity9.online/news/${a.slug || a.id}.html`,
        sourceUrl: a.sourceAttribution?.url || null
      }));

    if (hits.length === 0) {
      return {
        count: 0,
        articles: [],
        hint: `No dispatches matched "${q}"${desk ? ` in desk "${desk}"` : ''}. Try 1-2 broader keywords (e.g. "Nvidia", "RBI", "Bitcoin", "Gold") or omit the desk filter.`
      };
    }

    return {
      count: hits.length,
      articles: hits
    };
  }

  if (name === 'get_market_anomalies') {
    const live = detectMarketAnomalies(telemetry);
    if (live.count > 0) return live;
    return readMarketAnomalies();
  }

  throw new Error(`Unknown MCP tool: ${name}`);
}

export async function handleMcpJsonRpc(rpc = {}) {
  const id = rpc.id !== undefined ? rpc.id : null;
  const method = rpc.method;

  if (method === 'initialize') {
    mcpInstanceStats.initializeTotal += 1;
    mcpInstanceStats.lastCallAt = new Date().toISOString();
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO
      }
    };
  }

  if (method === 'notifications/initialized' || method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (method === 'tools/list') {
    mcpInstanceStats.toolsListTotal += 1;
    mcpInstanceStats.lastCallAt = new Date().toISOString();
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: MCP_TOOLS }
    };
  }

  if (method === 'tools/call') {
    const toolName = rpc.params?.name;
    const toolArgs = rpc.params?.arguments || {};
    const startedMs = Date.now();
    mcpInstanceStats.toolsCallTotal += 1;
    mcpInstanceStats.lastCallAt = new Date().toISOString();
    if (toolName) {
      mcpInstanceStats.byTool[toolName] = (mcpInstanceStats.byTool[toolName] || 0) + 1;
    }
    try {
      const payload = await executeMcpToolCall(toolName, toolArgs);
      if (process.env.NODE_ENV !== 'test' && !process.env.TRINITY_SILENT_MCP_LOG) {
        console.log(JSON.stringify({
          tag: 'MCP_CALL',
          tool: toolName || 'unknown',
          ok: true,
          durationMs: Date.now() - startedMs,
          at: mcpInstanceStats.lastCallAt
        }));
      }
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
          structuredContent: payload,
          isError: false
        }
      };
    } catch (err) {
      mcpInstanceStats.errorsTotal += 1;
      console.warn(JSON.stringify({
        tag: 'MCP_CALL',
        tool: toolName || 'unknown',
        ok: false,
        error: err.message,
        durationMs: Date.now() - startedMs,
        at: mcpInstanceStats.lastCallAt
      }));
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: `Error: ${err.message}` }],
          isError: true
        }
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` }
  };
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.trim()) return JSON.parse(req.body);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Mcp-Session-Id');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  mcpInstanceStats.requestsTotal += 1;

  if (req.method === 'GET') {
    const reqUrl = String(req.url || '');
    if (reqUrl.includes('stats=1') || req.query?.stats === '1') {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({
        serverInfo: SERVER_INFO,
        note: 'Warm serverless instance counters (resets on cold start; persistent logs emitted via [MCP_CALL] stdout).',
        instanceStats: mcpInstanceStats
      });
    }

    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');

    if (
      reqUrl.includes('.well-known/glama.json') ||
      reqUrl.includes('glama_claim=1') ||
      req.query?.glama_claim === '1'
    ) {
      return res.status(200).json({
        $schema: 'https://glama.ai/mcp/schemas/connector.json',
        claim: 'glama_claim_buzM67fwhiTq07-9mrgxk-gXwfonfiSe'
      });
    }

    if (
      reqUrl.includes('.well-known/agent.json') ||
      reqUrl.includes('.well-known/agent-card.json') ||
      reqUrl.includes('well_known=agent') ||
      req.query?.well_known === 'agent'
    ) {
      return res.status(200).json(getWellKnownAgentCard());
    }

    if (
      reqUrl.includes('.well-known/mcp.json') ||
      reqUrl.includes('well_known=mcp') ||
      req.query?.well_known === 'mcp'
    ) {
      return res.status(200).json(getWellKnownMcpManifest());
    }

    return res.status(200).json({
      protocol: 'Model Context Protocol (JSON-RPC 2.0 over HTTP)',
      protocolVersion: MCP_PROTOCOL_VERSION,
      serverInfo: SERVER_INFO,
      endpoint: 'https://www.trinity9.online/api/mcp',
      wellKnown: {
        mcp: 'https://www.trinity9.online/.well-known/mcp.json',
        agentCard: 'https://www.trinity9.online/.well-known/agent.json'
      },
      docs: 'https://www.trinity9.online/llms.txt',
      tools: MCP_TOOLS
    });
  }

  res.setHeader('Cache-Control', 'no-store');

  try {
    const body = await readJsonBody(req);
    if (Array.isArray(body)) {
      const results = await Promise.all(body.map(handleMcpJsonRpc));
      return res.status(200).json(results);
    }
    const result = await handleMcpJsonRpc(body);
    return res.status(200).json(result);
  } catch (err) {
    return res.status(400).json({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: err.message || 'Parse error' }
    });
  }
}
