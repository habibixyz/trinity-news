import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import { refreshTelemetry, readCachedTelemetry, fetchLiveChartSeries } from './scripts/telemetryUpdater.js';
import { fetchAllowedRssFeed } from './api/wire.js';
import mcpHandler from './api/mcp.js';
import wealthHandler from './api/wealth.js';
import anomaliesHandler from './api/anomalies.js';
import quantHandler from './api/quant.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT || 5500;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

const ROOT_DIR = __dirname;
const META_FILE = path.join(ROOT_DIR, 'data', 'daily-edition-meta.json');
const GENERATOR_SCRIPT = path.join(ROOT_DIR, 'scripts', 'generate-daily-edition.js');

let isGenerating = false;

function triggerAutonomousGeneration(reason = 'Autonomous Background Trigger') {
  if (isGenerating) {
    console.log(`[TRINITY SERVER] ⚠️ Generation already active. Skipping ${reason}.`);
    return Promise.resolve(false);
  }

  isGenerating = true;
  console.log(`[TRINITY SERVER] 🚀 Launching autonomous news synthesizer (${reason})...`);

  return new Promise((resolve) => {
    const child = spawn('node', [GENERATOR_SCRIPT], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
      env: process.env
    });

    child.on('close', (code) => {
      isGenerating = false;
      if (code === 0) {
        console.log(`[TRINITY SERVER] ✅ Autonomous daily news generation complete!`);
        resolve(true);
      } else {
        console.log(`[TRINITY SERVER] ❌ Generation exited with code ${code}`);
        resolve(false);
      }
    });

    child.on('error', (err) => {
      isGenerating = false;
      console.error(`[TRINITY SERVER] ❌ Failed to start generator:`, err.message);
      resolve(false);
    });
  });
}

function checkAutonomousRefresh() {
  try {
    if (!fs.existsSync(META_FILE)) {
      console.log('[TRINITY SERVER] 📡 No daily edition found. Starting initial generation...');
      triggerAutonomousGeneration('Initial boot missing edition');
      return;
    }
    const meta = JSON.parse(fs.readFileSync(META_FILE, 'utf8'));
    if (!meta.generatedAt) return;
    const ageHours = (Date.now() - new Date(meta.generatedAt).getTime()) / (1000 * 60 * 60);
    const maxAge = parseFloat(process.env.ARTICLE_REFRESH_HOURS) || 6;
    if (ageHours >= maxAge) {
      console.log(`[TRINITY SERVER] ⏰ Current edition is ${ageHours.toFixed(1)}h old (> ${maxAge}h). Triggering autonomous refresh...`);
      triggerAutonomousGeneration(`Edition age: ${ageHours.toFixed(1)}h`);
    } else {
      console.log(`[TRINITY SERVER] ✨ Current edition is fresh (${ageHours.toFixed(1)}h old). Total articles: ${meta.articleCount || 'N/A'}, Trending: ${meta.trendingCount || 'N/A'}`);
    }
  } catch (err) {
    console.warn('[TRINITY SERVER] Autonomous check warning:', err.message);
  }
}

const server = http.createServer((req, res) => {
  const urlParts = req.url.split('?');
  const urlPath = urlParts[0];

  const adaptServerlessRes = (rawRes) => {
    rawRes.status = (code) => {
      rawRes.statusCode = code;
      return rawRes;
    };
    rawRes.json = (data) => {
      if (!rawRes.headersSent) rawRes.setHeader('Content-Type', 'application/json; charset=utf-8');
      rawRes.end(JSON.stringify(data));
      return rawRes;
    };
    rawRes.send = (data) => {
      rawRes.end(data);
      return rawRes;
    };
    return rawRes;
  };

  if (
    urlPath === '/api/mcp' ||
    urlPath === '/api/mcp/.well-known/glama.json' ||
    urlPath === '/.well-known/mcp.json' ||
    urlPath === '/.well-known/agent.json' ||
    urlPath === '/.well-known/agent-card.json'
  ) {
    mcpHandler(req, adaptServerlessRes(res));
    return;
  }

  if (urlPath === '/api/wealth') {
    req.query = Object.fromEntries(new URLSearchParams(urlParts[1] || ''));
    wealthHandler(req, adaptServerlessRes(res));
    return;
  }

  if (urlPath === '/api/quant') {
    req.query = Object.fromEntries(new URLSearchParams(urlParts[1] || ''));
    quantHandler(req, adaptServerlessRes(res));
    return;
  }

  if (urlPath === '/api/anomalies') {
    req.query = Object.fromEntries(new URLSearchParams(urlParts[1] || ''));
    anomaliesHandler(req, adaptServerlessRes(res));
    return;
  }

  // API Route: Live Institutional Telemetry (24/7 auto-updated)
  if (urlPath === '/api/telemetry') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': req.headers.origin && req.headers.origin.includes('localhost') ? req.headers.origin : 'http://localhost:' + PORT
    });
    (async () => {
      try {
        const force = (urlParts[1] || '').includes('force=1');
        const cached = readCachedTelemetry();
        const ageMs = cached?.updatedAt ? (Date.now() - new Date(cached.updatedAt).getTime()) : Infinity;
        if (force || !cached) {
          const fresh = await refreshTelemetry({ force: true });
          res.end(JSON.stringify(fresh));
          return;
        }
        if (ageMs >= 120_000) {
          refreshTelemetry({ force: true }).catch(() => {});
        }
        res.end(JSON.stringify(cached));
      } catch (err) {
        const fallback = readCachedTelemetry();
        res.end(JSON.stringify(fallback || { error: err.message }));
      }
    })();
    return;
  }

  // API Route: Live Real Historical OHLC Candles for Charts
  if (urlPath === '/api/chart') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
      'Access-Control-Allow-Origin': req.headers.origin && req.headers.origin.includes('localhost') ? req.headers.origin : 'http://localhost:' + PORT
    });
    (async () => {
      try {
        const params = new URLSearchParams(urlParts[1] || '');
        const symbol = params.get('symbol') || 'SENSEX';
        const tf = params.get('tf') || '1M';
        const series = await fetchLiveChartSeries(symbol, tf);
        res.end(JSON.stringify(series));
      } catch (err) {
        res.end(JSON.stringify({ candles: [], error: err.message }));
      }
    })();
    return;
  }

  // API Route: Live First-Party RSS Wire Proxy
  if (urlPath === '/api/wire') {
    (async () => {
      try {
        const params = new URLSearchParams(urlParts[1] || '');
        const xml = await fetchAllowedRssFeed(params.get('url') || '');
        res.writeHead(200, {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=90'
        });
        res.end(xml);
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/xml; charset=utf-8' });
        res.end(`<?xml version="1.0"?><error>${err.message}</error>`);
      }
    })();
    return;
  }

  // API Route: Trigger refresh
  if (urlPath === '/api/refresh-edition') {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': req.headers.origin && req.headers.origin.includes('localhost') ? req.headers.origin : 'http://localhost:' + PORT
    });
    if (isGenerating) {
      res.end(JSON.stringify({ status: 'in-progress', message: 'Generation already running' }));
    } else {
      triggerAutonomousGeneration('User/API request');
      res.end(JSON.stringify({ status: 'started', message: 'Autonomous generation started' }));
    }
    return;
  }

  // API Route: Edition status
  if (urlPath === '/api/edition-status') {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': req.headers.origin && req.headers.origin.includes('localhost') ? req.headers.origin : 'http://localhost:' + PORT
    });
    try {
      const meta = fs.existsSync(META_FILE) ? JSON.parse(fs.readFileSync(META_FILE, 'utf8')) : null;
      res.end(JSON.stringify({
        isGenerating,
        metadata: meta
      }));
    } catch {
      res.end(JSON.stringify({ isGenerating, metadata: null }));
    }
    return;
  }

  let effectivePath = urlPath;
  if (urlPath === '/quant' || urlPath === '/quant/') effectivePath = '/quant.html';
  else if (urlPath === '/flows' || urlPath === '/flows/') effectivePath = '/flows.html';

  if (/^\/news\/[^/]+-\.html$/.test(effectivePath)) {
    const cleanTarget = effectivePath.replace(/-+\.html$/, '.html');
    res.writeHead(301, { Location: cleanTarget });
    res.end();
    return;
  }

  // Strict Path Traversal Mitigation: Ensure filePath stays strictly within ROOT_DIR
  const normalizedPath = path.normalize(decodeURIComponent(effectivePath));
  let relativePath = (normalizedPath === '/' || normalizedPath === '\\' || normalizedPath === '.') ? '/index.html' : normalizedPath;
  let filePath = path.resolve(ROOT_DIR, '.' + path.sep + relativePath.replace(/^[\/\\]+/, ''));

  // Clean URL support for pre-rendered SEO pages: /news/<slug> -> /news/<slug>.html
  if (!fs.existsSync(filePath) && !path.extname(filePath) && fs.existsSync(filePath + '.html')) {
    filePath = filePath + '.html';
  }

  if (!filePath.startsWith(ROOT_DIR + path.sep) && filePath !== ROOT_DIR && filePath !== path.join(ROOT_DIR, 'index.html')) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden: Path traversal attempt blocked');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN'
    });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`🏛️  TRINITY MARKETS running at http://localhost:${PORT}`);
  // Check edition status on boot
  checkAutonomousRefresh();
  // Check every 30 minutes for autonomous daily/6-hour schedule
  setInterval(checkAutonomousRefresh, 30 * 60 * 1000);
  // Keep institutional telemetry fresh 24/7 (boot + every 5 minutes)
  refreshTelemetry().catch(err => console.warn('[TRINITY TELEMETRY] Boot refresh warning:', err.message));
  setInterval(() => {
    refreshTelemetry({ force: true }).catch(err => console.warn('[TRINITY TELEMETRY] Scheduled refresh warning:', err.message));
  }, 5 * 60 * 1000);
});
