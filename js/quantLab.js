/**
 * TRINITY9 Quant & Filing Lab — Human Web UI Module (`#/quant`)
 * Separates historical daily analytics + SEC filings from lightweight uncached quote/VWAP updates.
 * Supports Yahoo-indexed equities, SENSEX/NIFTY, commodities, FX, and Binance Spot USDT crypto streams.
 */

const PRESET_TICKERS = [
  { label: 'NVDA · NVIDIA', sym: 'NVDA' },
  { label: 'AAPL · Apple', sym: 'AAPL' },
  { label: 'TSLA · Tesla', sym: 'TSLA' },
  { label: 'MSFT · Microsoft', sym: 'MSFT' },
  { label: '^BSESN · SENSEX', sym: '^BSESN' },
  { label: '^NSEI · NIFTY 50', sym: '^NSEI' },
  { label: 'RELIANCE.NS · India', sym: 'RELIANCE.NS' },
  { label: 'TCS.NS · India IT', sym: 'TCS.NS' },
  { label: 'GC=F · Gold', sym: 'GC=F' },
  { label: 'BTC-USD · Bitcoin', sym: 'BTC-USD' },
  { label: 'ETH-USD · Ethereum', sym: 'ETH-USD' }
];

const BINANCE_PAIR_MAP = {
  'BTC-USD': 'btcusdt',
  'ETH-USD': 'ethusdt',
  'SOL-USD': 'solusdt',
  'XRP-USD': 'xrpusdt',
  'DOGE-USD': 'dogeusdt',
  'BNB-USD': 'bnbusdt'
};

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(url) {
  try {
    const u = new URL(String(url || ''));
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch { }
  return '#';
}

function fmtSigned(val, suffix = '%') {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '--';
  const num = Number(val);
  return `${num > 0 ? '+' : ''}${num}${suffix}`;
}

function clsSigned(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '';
  return Number(val) > 0 ? 'up' : (Number(val) < 0 ? 'down' : '');
}

function basisLabel(qt) {
  const basis = qt?.dataBasis || 'END_OF_DAY_CLOSE';
  const delay = qt?.exchangeDelayMinutes;
  if (basis.startsWith('EXCHANGE_DELAYED_') || (delay && delay > 0)) {
    return `EXCHANGE DELAYED (${delay || basis.replace(/\D/g, '') || '?'}m)`;
  }
  if (basis === 'SESSION_FEED_DELAY_UNVERIFIED' || basis === 'LIVE_OR_EXCHANGE_DELAYED_INTRADAY') {
    return 'SESSION QUOTE (Yahoo · delay unverified)';
  }
  if (basis === 'EXTENDED_HOURS_UNVERIFIED' || basis === 'EXTENDED_HOURS_OR_DELAYED') {
    return 'EXTENDED HOURS (delay unverified)';
  }
  return 'END-OF-DAY CLOSE';
}

function regimeInfo(sigma) {
  const reg = sigma?.signalRegime || 'NORMAL';
  const z = sigma?.zScore1d;
  const pct = sigma?.percentileRank1d;
  if (reg === 'EXTREME_SIGMA') {
    return {
      badge: 'EXTREME MOVE (≥ 2.5σ)',
      cls: 'extreme',
      text: `Latest daily move sits at ${z ?? '--'}σ (signed return percentile: ${pct ?? '--'}% vs 60-day history; 0% = worst drop, 100% = strongest gain) — a rare outlier session.`
    };
  }
  if (reg === 'ELEVATED_SIGMA') {
    return {
      badge: 'ELEVATED MOVE (≥ 1.75σ)',
      cls: 'elevated',
      text: `Latest daily move sits at ${z ?? '--'}σ (signed return percentile: ${pct ?? '--'}% vs 60-day history) — wider than typical daily noise.`
    };
  }
  return {
    badge: 'NORMAL REGIME',
    cls: 'normal',
    text: `Latest daily move is ${z ?? '--'}σ (signed return percentile: ${pct ?? '--'}% vs 60-day baseline; 0% = worst drop, 100% = strongest gain), inside normal volatility.`
  };
}

function csvCell(val) {
  const s = String(val ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function renderQuantLabView(container, state = {}, helpers = {}) {
  if (!container) return;

  if (!state.quantLab) {
    const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    state.quantLab = {
      symbol: 'NVDA',
      benchmark: '',
      rangeStr: '2y',
      rfPctInput: '',
      corrSymbols: 'NVDA,^BSESN,SPY,GC=F',
      corrWindow: 60,
      pythonBaseUrl: isLocalHost ? 'http://127.0.0.1:8000' : '',
      engineMode: 'checking',
      quoteRefreshEnabled: true,
      liveWsPrice: null,
      liveWsTime: null,
      liveWsPair: null,
      _wsTargetSymbol: null,
      _wsRetryTimer: null,
      _wsRetryAttempts: 0,
      _wsStatus: 'idle',
      searchResults: [],
      searchOpen: false,
      loading: false,
      quoteSyncing: false,
      corrLoading: false,
      pdfLoading: false,
      error: '',
      data: null,
      corrData: null,
      pdfData: null,
      pdfTarget: '',
      guideOpen: true,
      bootstrapped: false,
      _pollTimer: null,
      _searchTimer: null,
      _ws: null
    };
  }
  const qState = state.quantLab;

  const stopStreams = () => {
    if (qState._pollTimer) {
      clearInterval(qState._pollTimer);
      qState._pollTimer = null;
    }
    if (qState._wsRetryTimer) {
      clearTimeout(qState._wsRetryTimer);
      qState._wsRetryTimer = null;
    }
    if (qState._ws) {
      try { qState._ws.close(); } catch { }
      qState._ws = null;
    }
    qState._wsTargetSymbol = null;
    qState._wsRetryAttempts = 0;
    qState._wsStatus = 'idle';
    qState.liveWsPrice = null;
    qState.liveWsTime = null;
    qState.liveWsPair = null;
  };

  const setCryptoStreamStatus = (status, detail = '') => {
    qState._wsStatus = status;
    const statusEl = document.getElementById('quantBasisStatusText');
    const metaEl = document.getElementById('quantLiveTickMeta');
    if (statusEl && qState.liveWsPair) {
      statusEl.textContent = status === 'connected'
        ? `BINANCE SPOT STREAM (${qState.liveWsPair} / USDT)`
        : `BINANCE STREAM ${status.toUpperCase()} (${qState.liveWsPair} / USDT)`;
    } else if (statusEl && status !== 'idle') {
      statusEl.textContent = `BINANCE STREAM ${status.toUpperCase()}`;
    }
    if (metaEl && status !== 'idle') {
      metaEl.textContent = detail || (status === 'connected'
        ? `Binance Spot (${qState.liveWsPair} · USDT quote) · Connected`
        : `Binance Spot (${qState.liveWsPair || 'USDT pair'} · USDT quote) · ${status}`);
    }
  };

  const syncCryptoStream = (sym) => {
    const upperSym = String(sym || '').toUpperCase();
    const pair = BINANCE_PAIR_MAP[upperSym] || null;

    if (!qState.quoteRefreshEnabled || !pair || typeof WebSocket === 'undefined') {
      if (qState._wsRetryTimer) {
        clearTimeout(qState._wsRetryTimer);
        qState._wsRetryTimer = null;
      }
      if (qState._ws) {
        try { qState._ws.close(); } catch { }
        qState._ws = null;
      }
      qState._wsTargetSymbol = null;
      qState._wsRetryAttempts = 0;
      qState._wsStatus = 'idle';
      qState.liveWsPrice = null;
      qState.liveWsTime = null;
      qState.liveWsPair = null;
      return;
    }

    // Keep an existing open/connecting socket alive for the same symbol across quote refreshes
    if (qState._ws && qState._wsTargetSymbol === upperSym && qState._ws.readyState <= 1) {
      return;
    }

    if (qState._wsTargetSymbol !== upperSym) {
      if (qState._wsRetryTimer) {
        clearTimeout(qState._wsRetryTimer);
        qState._wsRetryTimer = null;
      }
      qState._wsRetryAttempts = 0;
    }

    if (qState._ws) {
      try { qState._ws.close(); } catch { }
      qState._ws = null;
    }
    qState._wsTargetSymbol = upperSym;
    qState.liveWsPrice = null;
    qState.liveWsTime = null;
    qState.liveWsPair = null;
    setCryptoStreamStatus('connecting', `Connecting to Binance Spot (${pair.toUpperCase()} · USDT quote)…`);

    const scheduleReconnect = () => {
      if (!qState.quoteRefreshEnabled || qState._wsTargetSymbol !== upperSym || qState._wsRetryTimer) return;
      const attempt = qState._wsRetryAttempts++;
      const delayMs = Math.min(30000, 1000 * (2 ** Math.min(attempt, 5)));
      const delayWithJitter = Math.min(30000, Math.round(delayMs * (0.8 + Math.random() * 0.4)));
      setCryptoStreamStatus('retrying', `Binance Spot (${pair.toUpperCase()} · USDT quote) disconnected · retrying in ${Math.ceil(delayWithJitter / 1000)}s`);
      qState._wsRetryTimer = setTimeout(() => {
        qState._wsRetryTimer = null;
        const view = document.getElementById('viewQuant');
        if (!view || view.classList.contains('hidden')) {
          stopStreams();
          return;
        }
        syncCryptoStream(upperSym);
      }, delayWithJitter);
    };

    try {
      const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${pair}@trade`);
      qState._ws = ws;
      ws.onopen = () => {
        if (qState._ws !== ws) return;
        setCryptoStreamStatus('connected', `Binance Spot (${pair.toUpperCase()} · USDT quote) · Connected; waiting for tick`);
      };
      ws.onmessage = (evt) => {
        const view = document.getElementById('viewQuant');
        if (!view || view.classList.contains('hidden')) {
          stopStreams();
          return;
        }
        try {
          const msg = JSON.parse(evt.data);
          const px = Number(msg.p);
          if (!Number.isFinite(px)) return;
          qState._wsRetryAttempts = 0;
          qState.liveWsPrice = px;
          qState.liveWsPair = pair.toUpperCase();
          qState.liveWsTime = new Date(msg.T || Date.now()).toLocaleTimeString();

          const pxEl = document.getElementById('quantLiveTickPrice');
          const lblEl = document.getElementById('quantLivePriceLabel');
          const tagEl = document.getElementById('quantLiveTickMeta');
          if (pxEl) pxEl.textContent = px.toLocaleString(undefined, { maximumFractionDigits: 4 });
          if (lblEl) lblEl.textContent = `Spot Tick (USDT · Binance ${qState.liveWsPair})`;
          if (tagEl) tagEl.textContent = `Binance Spot (${qState.liveWsPair} · USDT quote) · Live ${qState.liveWsTime}`;
          const statusEl = document.getElementById('quantBasisStatusText');
          if (statusEl) statusEl.textContent = `BINANCE SPOT STREAM (${qState.liveWsPair} / USDT)`;
          qState._wsStatus = 'connected';
        } catch { }
      };
      ws.onclose = () => {
        if (qState._ws === ws) {
          qState._ws = null;
          scheduleReconnect();
        }
      };
      ws.onerror = () => {
        if (qState._ws !== ws) return;
        setCryptoStreamStatus('retrying', `Binance Spot (${pair.toUpperCase()} · USDT quote) connection error · reconnecting`);
        try { ws.close(); } catch { scheduleReconnect(); }
      };
    } catch {
      scheduleReconnect();
    }
  };

  const pollQuoteOnly = async () => {
    const view = document.getElementById('viewQuant');
    if (!view || view.classList.contains('hidden')) {
      stopStreams();
      return;
    }
    if (qState.loading || qState.quoteSyncing || !qState.data) return;

    const sym = qState.symbol.trim().toUpperCase();
    qState.quoteSyncing = true;
    try {
      const url = qState.engineMode === 'python' && qState.pythonBaseUrl
        ? `${qState.pythonBaseUrl.replace(/\/+$/, '')}/v1/quote/${encodeURIComponent(sym)}`
        : `/api/quant?mode=quote&symbol=${encodeURIComponent(sym)}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const body = await res.json();
        if (body?.intraday && qState.symbol.trim().toUpperCase() === sym) {
          qState.data.intraday = body.intraday;
          if (qState.data.quant && body.intraday.quote) {
            qState.data.quant.quote = body.intraday.quote;
          }
          // Update only lightweight quote fields if user isn't mid-edit
          const intra = body.intraday;
          const qt = intra.quote || {};
          if (!qState.liveWsPair && intra.latestSessionPrice != null) {
            const pxEl = document.getElementById('quantLiveTickPrice');
            if (pxEl) pxEl.textContent = String(intra.latestSessionPrice);
          }
          const intraValEl = document.getElementById('quantIntradayVwapVal');
          const intraSubEl = document.getElementById('quantIntradayVwapSub');
          const basisEl = document.getElementById('quantBasisStatusText');
          const cur = qState.data?.quant?.currency || qt.currency || 'USD';
          if (intraValEl) {
            intraValEl.textContent = intra.intradayVwap != null
              ? `${cur} ${intra.intradayVwap}`
              : (intra.latestSessionPrice != null ? `${cur} ${intra.latestSessionPrice}` : '--');
          }
          if (intraSubEl) {
            intraSubEl.textContent = `${intra.vsVwapPct != null ? `vs VWAP: ${fmtSigned(intra.vsVwapPct)} · ` : ''}Day Pos: ${intra.dayRangePositionPct ?? '--'}% (${intra.bars1dCount ?? 0} bars)`;
          }
          if (basisEl) {
            basisEl.textContent = qState.liveWsPair ? `BINANCE SPOT (${qState.liveWsPair} / USDT)` : basisLabel(qt);
          }
        }
      }
    } catch { }
    qState.quoteSyncing = false;
  };

  const ensurePolling = () => {
    if (qState._pollTimer) {
      clearInterval(qState._pollTimer);
      qState._pollTimer = null;
    }
    if (!qState.quoteRefreshEnabled) return;
    qState._pollTimer = setInterval(pollQuoteOnly, 15000);
  };

  const paint = () => {
    const d = qState.data;
    const q = d?.quant || null;
    const intra = d?.intraday || null;
    const qt = q?.quote || intra?.quote || {};
    const cur = q?.currency || qt?.currency || 'USD';
    const reg = q ? regimeInfo(q.sigma) : null;
    const ev = d?.eventStudy || null;
    const filings = d?.filings || null;
    const filingFacts = filings?.latestExtracted?.facts || filings?.latestExtractedFacts || [];
    const rfPct = q?.risk?.riskFreeAnnualPct ?? (cur === 'INR' ? 6.5 : 4.5);
    const rfTag = q?.risk?.riskFreeSource === 'user_override'
      ? `Custom rate: ${rfPct}% ${cur}`
      : `Assumed rate: ${rfPct}% ${cur}`;

    const engineBadge = qState.engineMode === 'python'
      ? '<span class="quant-engine-pill live">Engine A+B · Local Python FastAPI (:8000)</span>'
      : '<span class="quant-engine-pill">Engine B+SEC · Serverless (/api/quant)</span>';

    const usingBinanceTick = Boolean(qState.liveWsPair && qState.liveWsPrice != null);
    const displayPx = usingBinanceTick
      ? qState.liveWsPrice.toLocaleString(undefined, { maximumFractionDigits: 4 })
      : (intra?.latestSessionPrice ?? q?.latestPrice);
    const priceCardLabel = usingBinanceTick
      ? `Spot Tick (USDT · Binance ${qState.liveWsPair})`
      : `Latest Quote (${cur})`;

    container.innerHTML = `
      <div class="quant-lab-wrap">
        <div class="section-head quant-view-head">
          <div>
            <div class="header-edition-tag">QUANTITATIVE ANALYTICS &amp; PRIMARY FILINGS</div>
            <h1 class="section-title">TRINITY9 Market Research Lab</h1>
            <p class="section-subtitle">Analyze Yahoo-indexed equities, Indian benchmarks (<code>^BSESN</code>, <code>^NSEI</code>, <code>.NS</code>/<code>.BO</code>), commodities, FX, and crypto. Historical risk uses daily sessions; lightweight quote/VWAP updates refresh separately from daily risk metrics.</p>
          </div>
          <div class="quant-head-actions">
            <button type="button" id="quantLiveToggleBtn" class="quant-live-toggle ${qState.quoteRefreshEnabled ? 'on' : ''}">
              <span class="quant-live-dot"></span>
              <span>Quote Refresh (15s): ${qState.quoteRefreshEnabled ? 'ON' : 'OFF'}</span>
            </button>
            ${engineBadge}

          </div>
        </div>

        <section class="quant-audience-note" aria-label="Who this dashboard is for">
          <strong>For curious, self-directed investors</strong>
          <p>Built for market learners and self-directed investors, not full-time intraday traders. Use it to study risk and compare assets over time; it does not give buy/sell signals. Start with the quote and daily risk cards; filings, correlations, and PDF extraction are optional advanced tools.</p><p class="quant-plain-guide"><strong>In plain English:</strong> volatility measures how much prices usually swing; drawdown is the fall from a prior peak; correlation shows whether two assets tend to move together. These describe past data and do not predict what comes next.</p>
        </section>

        <section class="quant-guide-card" aria-label="How to use Quant & Filing Lab">
          <div class="quant-guide-head">
            <div>
              <strong>How to Use This Lab (in 3 Simple Steps)</strong>
              <span class="quant-guide-sub">Coverage depends on Yahoo Finance symbol availability. US SEC filing history applies to SEC-reporting tickers only.</span>
            </div>
            <button type="button" class="quant-toggle-btn" id="quantToggleGuideBtn">
              ${qState.guideOpen ? 'Hide Guide' : 'Show Guide'}
            </button>
          </div>
          ${qState.guideOpen ? `
            <div class="quant-guide-grid">
              <div class="quant-guide-step">
                <div class="quant-step-num">STEP 1</div>
                <strong>Search Supported Tickers</strong>
                <p>Type a name or symbol (like <code>Sensex</code>, <code>HDFC</code>, <code>Solana</code>, <code>NVDA</code>) to pick from Yahoo search results, or tap any preset button below.</p>
              </div>
              <div class="quant-guide-step">
                <div class="quant-step-num">STEP 2</div>
                <strong>Check Source Status &amp; Assumptions</strong>
                <p>First check the quote source and currency. Then use the daily risk cards to compare how much assets have moved historically; the metrics describe past data, not a forecast.</p>
              </div>
              <div class="quant-guide-step">
                <div class="quant-step-num">STEP 3</div>
                <strong>Inspect Descriptive Filing History</strong>
                <p>For US SEC filers, review historical post-filing performance (+1D/+5D/+20D) as descriptive context only, test correlations, or export CSV/JSON.</p>
              </div>
            </div>
          ` : ''}
        </section>

        <section class="quant-controls-card">
          <form id="quantAnalyzeForm" class="quant-form-row" autocomplete="off">
            <div class="quant-field quant-search-wrap">
              <span>Search Yahoo-Supported Ticker / Index / Crypto</span>
              <input id="quantSymbolInput" type="text" value="${escHtml(qState.symbol)}" placeholder="Type Sensex, Reliance, NVDA, BTC-USD, Gold..." required />
              ${qState.searchOpen && qState.searchResults.length ? `
                <div class="quant-search-dropdown" id="quantSearchDropdown" role="listbox">
                  ${qState.searchResults.map(item => `
                    <button type="button" class="quant-search-item" data-pick-sym="${escHtml(item.symbol)}">
                      <strong>${escHtml(item.symbol)}</strong>
                      <span class="quant-search-name">${escHtml(item.name)}</span>
                      <span class="quant-search-meta">${escHtml(item.exchange || item.type || '')}</span>
                    </button>
                  `).join('')}
                </div>
              ` : ''}
            </div>
            <label class="quant-field quant-field-sm">
              <span>Benchmark (optional)</span>
              <input id="quantBenchInput" type="text" value="${escHtml(qState.benchmark)}" placeholder="Auto (SPY / ^NSEI)" />
            </label>
            <label class="quant-field quant-field-xs">
              <span>Risk-Free %</span>
              <input id="quantRfInput" type="number" step="0.1" min="0" max="25" value="${escHtml(qState.rfPctInput)}" placeholder="Auto" title="Leave blank for currency assumption (4.5% USD / 6.5% INR)" />
            </label>
            <label class="quant-field quant-field-xs">
              <span>Lookback</span>
              <select id="quantRangeSelect">
                ${['6mo', '1y', '2y', '5y'].map(r => `<option value="${r}" ${qState.rangeStr === r ? 'selected' : ''}>${r.toUpperCase()}</option>`).join('')}
              </select>
            </label>
            <div class="quant-form-btns">
              <button type="submit" class="quant-primary-btn" ${qState.loading ? 'disabled' : ''}>
                ${qState.loading ? 'Analyzing&hellip;' : 'Analyze Asset'}
              </button>
              <button type="button" id="quantExportCsvBtn" class="quant-secondary-btn" ${q ? '' : 'disabled'}>Export CSV</button>
              <button type="button" id="quantExportJsonBtn" class="quant-secondary-btn" ${d ? '' : 'disabled'}>Export JSON</button>
            </div>
          </form>

          <div class="quant-chips-row">
            <span class="quant-chips-label">Quick presets:</span>
            ${PRESET_TICKERS.map(p => `
              <button type="button" class="quant-preset-chip ${qState.symbol === p.sym ? 'active' : ''}" data-sym="${escHtml(p.sym)}">
                ${escHtml(p.label)}
              </button>
            `).join('')}
          </div>
          ${qState.error ? `<div class="quant-error-banner" role="alert">${escHtml(qState.error)}</div>` : ''}
        </section>

        ${q ? `
          <div class="quant-basis-bar">
            <span><strong>${escHtml(cur)}</strong> &middot; Exchange: <strong>${escHtml(qt.exchangeName || 'Global')}</strong> (${escHtml(qt.exchangeTimezone || 'UTC')})</span>
            <span>Status: <strong id="quantBasisStatusText">${escHtml(qState.liveWsPair ? `BINANCE SPOT STREAM (${qState.liveWsPair} / USDT)` : basisLabel(qt))}</strong></span>
            <span id="quantLiveTickMeta">
              ${qState.liveWsPair
                ? `Binance Spot (${escHtml(qState.liveWsPair)} · USDT quote) · Tick ${escHtml(qState.liveWsTime || 'connecting')}`
                : `${escHtml(qt.provider || 'Yahoo Finance Chart API v8')}${intra?.lastBarLocal ? ` · Bar: ${escHtml(intra.lastBarLocal)}` : (qt.regularMarketTimeIso ? ` · ${escHtml(qt.regularMarketTimeIso)}` : '')}`}
            </span>
          </div>

          <div class="quant-takeaway-banner quant-regime-${reg.cls}">
            <div class="quant-takeaway-top">
              <span class="quant-regime-badge">${escHtml(reg.badge)}</span>
              <span class="quant-asof">${escHtml(q.symbol)} (${escHtml(cur)}) &middot; Daily history through ${escHtml(q.asOfDate)} (${q.barsAnalyzed} sessions)</span>
            </div>
            <p>${escHtml(reg.text)}${q.benchmarkRelative ? ` Relative to <strong>${escHtml(q.benchmarkRelative.benchmark)}</strong>, beta is <strong>${q.benchmarkRelative.beta ?? '--'}</strong> and 30D correlation is <strong>${q.benchmarkRelative.correlation30d ?? '--'}</strong>.` : ''}</p>
          </div>

          <div class="quant-kpi-grid">
            <div class="quant-kpi-card">
              <div class="quant-kpi-label" id="quantLivePriceLabel">${escHtml(priceCardLabel)}</div>
              <div class="quant-kpi-val" id="quantLiveTickPrice">${escHtml(displayPx)}</div>
              <div class="quant-kpi-sub ${clsSigned(q.returnsPct?.['1d'])}">
                Daily 1D: ${fmtSigned(q.returnsPct?.['1d'])} &middot; 5D: ${fmtSigned(q.returnsPct?.['5d'])}
              </div>
            </div>
            <div class="quant-kpi-card">
              <div class="quant-kpi-label">Intraday Session (${escHtml(intra?.interval || '1m')} · ${escHtml(cur)})</div>
              <div class="quant-kpi-val" id="quantIntradayVwapVal">${intra?.intradayVwap != null ? `${escHtml(cur)} ${escHtml(intra.intradayVwap)}` : (intra?.latestSessionPrice ? `${escHtml(cur)} ${escHtml(intra.latestSessionPrice)}` : '--')}</div>
              <div class="quant-kpi-sub" id="quantIntradayVwapSub">
                ${intra?.vsVwapPct != null ? `vs VWAP: ${fmtSigned(intra.vsVwapPct)} &middot; ` : ''}Day Pos: ${intra?.dayRangePositionPct ?? '--'}% (${intra?.bars1dCount ?? 0} bars)
              </div>
            </div>
            <div class="quant-kpi-card">
              <div class="quant-kpi-label">Signed 1D Return &amp; Sigma (&sigma;)</div>
              <div class="quant-kpi-val ${clsSigned(q.sigma?.zScore1d)}">${fmtSigned(q.sigma?.zScore1d, 'σ')}</div>
              <div class="quant-kpi-sub">
                5D &sigma;: ${fmtSigned(q.sigma?.zScore5d, 'σ')} &middot; Signed Pct: ${q.sigma?.percentileRank1d ?? '--'}%
              </div>
            </div>
            <div class="quant-kpi-card">
              <div class="quant-kpi-label">Realized Annualized Vol</div>
              <div class="quant-kpi-val">${q.volatilityAnnualPct?.['20d'] ?? '--'}%</div>
              <div class="quant-kpi-sub">
                60D: ${q.volatilityAnnualPct?.['60d'] ?? '--'}% &middot; CAGR: ${fmtSigned(q.returnsPct?.annualizedCagr)}
              </div>
            </div>
            <div class="quant-kpi-card">
              <div class="quant-kpi-label">Sharpe / Sortino (Full-Period TDD)</div>
              <div class="quant-kpi-val">${q.risk?.sharpeRatio ?? '--'} <span class="quant-muted-slash">/</span> ${q.risk?.sortinoRatio ?? '--'}</div>
              <div class="quant-kpi-sub">${escHtml(rfTag)} · 0 downside above target</div>
            </div>
            <div class="quant-kpi-card">
              <div class="quant-kpi-label">Max Drawdown &amp; 95% VaR</div>
              <div class="quant-kpi-val down">${fmtSigned(q.risk?.maxDrawdownPct)}</div>
              <div class="quant-kpi-sub">
                1D 95% VaR: ${fmtSigned(q.risk?.historicalVar95DailyPct)} &middot; Trough: ${escHtml(q.risk?.drawdownTroughDate || '--')}
              </div>
            </div>
          </div>

          <div class="quant-two-col">
            <section class="quant-panel">
              <div class="quant-panel-head">
                <h2>Descriptive Post-Filing Historical Returns</h2>
                <span>${ev ? `${ev.eventsMatched} filings matched` : 'US SEC Filers Only'}</span>
              </div>
              ${ev && ev.eventsMatched ? `
                <p class="quant-panel-note">Descriptive historical record only (<strong>T0</strong> = first exchange session on/after filing date; close-to-close basis without intraday release timestamps or a factor normal-return model — not predictive alpha).</p>
                <div class="quant-table-wrap">
                  <table class="quant-table">
                    <thead>
                      <tr>
                        <th>Window</th>
                        <th>Sample</th>
                        <th>Median</th>
                        <th>Mean</th>
                        <th>Win %</th>
                        <th>vs ${escHtml(q.benchmarkRelative?.benchmark || 'SPY')} Med</th>
                        <th>t-Stat (p)</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${[
                        ['eventDay', 'Session T0'],
                        ['post1d', '+1 Trading Day'],
                        ['post5d', '+5 Trading Days'],
                        ['post20d', '+20 Trading Days']
                      ].map(([key, label]) => {
                        const row = ev.rawReturnSummary?.[key] || {};
                        const ex = ev.excessReturnSummary?.[key] || {};
                        const tp = row.tStat != null ? `${row.tStat} (${row.pValue ?? '--'})` : '--';
                        return `
                          <tr>
                            <td><strong>${label}</strong></td>
                            <td>${row.count ?? 0}</td>
                            <td class="${clsSigned(row.medianPct)}">${fmtSigned(row.medianPct)}</td>
                            <td class="${clsSigned(row.meanPct)}">${fmtSigned(row.meanPct)}</td>
                            <td>${row.winRatePct != null ? `${row.winRatePct}%` : '--'}</td>
                            <td class="${clsSigned(ex.medianPct)}">${fmtSigned(ex.medianPct)}</td>
                            <td>${tp}</td>
                          </tr>
                        `;
                      }).join('')}
                    </tbody>
                  </table>
                </div>
              ` : `
                <p class="quant-empty-msg">
                  ${filings?.error
                    ? `SEC EDGAR unavailable: ${escHtml(filings.error)}`
                    : 'SEC post-filing tables apply to US SEC-reporting companies (e.g. NVDA, AAPL, MSFT, TSLA). Non-US indices, Indian stocks, commodities, FX, and crypto display historical risk metrics and session/VWAP telemetry.'}
                </p>
              `}
            </section>

            <section class="quant-panel">
              <div class="quant-panel-head">
                <h2>Verified SEC Filings &amp; Extracted Figures</h2>
                <span>${filings?.found ? escHtml(filings.companyName || filings.entityName || filings.symbol) : 'EDGAR Live Index'}</span>
              </div>
              ${filingFacts.length ? `
                <div class="quant-facts-list">
                  <div class="quant-facts-title">Latest Filing Highlight Figures (${escHtml(filings.filings?.[0]?.form || 'SEC')}):</div>
                  ${filingFacts.slice(0, 5).map(f => `
                    <div class="quant-fact-item">
                      <span>&ldquo;${escHtml(f.context || f.sentence || f.text || '')}&rdquo;</span>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
              ${filings?.filings?.length ? `
                <div class="quant-table-wrap">
                  <table class="quant-table">
                    <thead>
                      <tr><th>Form</th><th>Filed</th><th>Description</th><th>Source</th></tr>
                    </thead>
                    <tbody>
                      ${filings.filings.slice(0, 8).map(f => {
                        const secHref = safeHref(f.documentUrl || f.url);
                        return `
                          <tr>
                            <td><span class="quant-form-tag">${escHtml(f.form)}</span></td>
                            <td>${escHtml(f.filingDate)}</td>
                            <td>${escHtml((f.description || f.primaryDocument || f.accessionNumber || '').slice(0, 44))}</td>
                            <td><a href="${secHref}" target="_blank" rel="noopener noreferrer">SEC.gov &nearr;</a></td>
                          </tr>
                        `;
                      }).join('')}
                    </tbody>
                  </table>
                </div>
              ` : '<p class="quant-empty-msg">No SEC 8-K/10-Q filings matched this symbol.</p>'}
            </section>
          </div>
        ` : `
          <div class="quant-loading-card">${qState.loading ? 'Loading historical daily bars, quote snapshot &amp; SEC EDGAR index&hellip;' : 'Enter or search any supported ticker above to begin.'}</div>
        `}

        <div class="quant-two-col">
          <section class="quant-panel">
            <div class="quant-panel-head">
              <h2>Cross-Asset Correlation Matrix</h2>
              <span>Daily Return Comovement</span>
            </div>
            <form id="quantCorrForm" class="quant-inline-form">
              <input id="quantCorrInput" type="text" value="${escHtml(qState.corrSymbols)}" placeholder="NVDA,^BSESN,SPY,GC=F" />
              <select id="quantCorrWin">
                ${[30, 60, 120].map(w => `<option value="${w}" ${qState.corrWindow === w ? 'selected' : ''}>${w}D</option>`).join('')}
              </select>
              <button type="submit" class="quant-secondary-btn" ${qState.corrLoading ? 'disabled' : ''}>
                ${qState.corrLoading ? 'Running&hellip;' : 'Run Matrix'}
              </button>
            </form>
            ${qState.corrData?.matrix ? `
              <div class="quant-table-wrap quant-corr-scroll">
                <p class="quant-scroll-hint">Swipe sideways to see every asset.</p>
                <table class="quant-table quant-corr-table">
                  <thead>
                    <tr>
                      <th>Asset (${qState.corrData.windowDays}D)</th>
                      ${Object.keys(qState.corrData.matrix).map(sym => `<th>${escHtml(sym)}</th>`).join('')}
                    </tr>
                  </thead>
                  <tbody>
                    ${Object.entries(qState.corrData.matrix).map(([rowSym, cols]) => `
                      <tr>
                        <td><strong>${escHtml(rowSym)}</strong></td>
                        ${Object.values(cols).map(val => {
                          const n = Number(val);
                          const tone = n === 1 ? 'self' : (n >= 0.6 ? 'high-pos' : (n <= -0.3 ? 'neg' : 'mid'));
                          return `<td class="corr-${tone}">${val ?? '--'}</td>`;
                        }).join('')}
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : '<p class="quant-empty-msg">Compare daily return correlations across US equities, SENSEX/NIFTY, Gold, and Bitcoin.</p>'}
          </section>

          <section class="quant-panel">
            <div class="quant-panel-head">
              <h2>Deterministic PDF Table &amp; Fact Extractor</h2>
              <span>${qState.engineMode === 'python' ? 'Local FastAPI Connected' : 'Local Python FastAPI Mode'}</span>
            </div>
            <p class="quant-panel-note">Paste a public <code>https://...pdf</code> press release / central bank release URL or local file path to extract financial numbers and tables with page provenance.</p>
            <form id="quantPdfForm" class="quant-inline-form">
              <input id="quantPdfInput" type="text" value="${escHtml(qState.pdfTarget)}" placeholder="https://.../earnings-release.pdf" />
              <button type="submit" class="quant-secondary-btn" ${qState.pdfLoading || qState.engineMode !== 'python' ? 'disabled' : ''}>
                ${qState.pdfLoading ? 'Extracting&hellip;' : 'Extract PDF'}
              </button>
            </form>
            ${qState.engineMode !== 'python' ? `
              <div class="quant-local-hint">
                Running in cloud serverless mode (<code>/api/quant</code>). To unlock heavy PDF table parsing via <code>pdfplumber</code>, run the local Python backend:
                <code>python -m uvicorn quant.api:app --host 127.0.0.1 --port 8000</code>
              </div>
            ` : ''}
            ${qState.pdfData ? `
              <div class="quant-pdf-out">
                <div class="quant-facts-title">Extracted ${qState.pdfData.factCount ?? qState.pdfData.facts?.length ?? 0} numeric facts &bull; ${qState.pdfData.tableCount ?? qState.pdfData.tables?.length ?? 0} tables</div>
                ${(qState.pdfData.facts || []).slice(0, 6).map(f => `
                  <div class="quant-fact-item"><strong>p.${escHtml(f.page || '?')}:</strong> ${escHtml(f.context || f.sentence || '')}</div>
                `).join('')}
              </div>
            ` : ''}
          </section>
        </div>
      </div>
    `;

    bindEvents();
  };

  const loadAnalysis = async () => {
    qState.loading = true;
    qState.error = '';
    paint();

    const sym = qState.symbol.trim().toUpperCase();
    const bench = qState.benchmark.trim().toUpperCase();
    const range = qState.rangeStr;
    const rfVal = String(qState.rfPctInput ?? '').trim();
    const rfNum = rfVal !== '' ? Number(rfVal) : null;
    const rfParamNode = rfNum !== null && Number.isFinite(rfNum) ? `&rf=${encodeURIComponent(rfNum)}` : '';
    const rfParamPy = rfNum !== null && Number.isFinite(rfNum) ? `&rf_pct=${encodeURIComponent(rfNum)}` : '';

    const serverlessUrl = `/api/quant?symbol=${encodeURIComponent(sym)}&range=${encodeURIComponent(range)}${bench ? `&benchmark=${encodeURIComponent(bench)}` : ''}${rfParamNode}`;
    let payload = null;

    if (qState.pythonBaseUrl) {
      try {
        const pyUrl = `${qState.pythonBaseUrl.replace(/\/+$/, '')}/v1/analyze/${encodeURIComponent(sym)}?range_str=${encodeURIComponent(range)}${bench ? `&benchmark=${encodeURIComponent(bench)}` : ''}${rfParamPy}`;
        const pyRes = await fetch(pyUrl);
        if (pyRes.ok) {
          payload = await pyRes.json();
          qState.engineMode = 'python';
        }
      } catch { }
    }

    if (!payload) {
      try {
        const res = await fetch(serverlessUrl);
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error || `HTTP ${res.status}`);
        payload = body;
        qState.engineMode = 'serverless';
      } catch (err) {
        qState.error = err?.message || 'Unable to compute quant telemetry.';
      }
    }

    qState.loading = false;
    if (payload) {
      qState.data = payload;
      syncCryptoStream(sym);
      ensurePolling();
    }
    paint();
  };

  const runSymbolSearch = async (query) => {
    const clean = String(query || '').trim();
    if (clean.length < 2) {
      qState.searchResults = [];
      qState.searchOpen = false;
      paint();
      return;
    }
    try {
      const url = qState.engineMode === 'python' && qState.pythonBaseUrl
        ? `${qState.pythonBaseUrl.replace(/\/+$/, '')}/v1/search?q=${encodeURIComponent(clean)}&limit=8`
        : `/api/quant?mode=search&q=${encodeURIComponent(clean)}&limit=8`;
      const res = await fetch(url);
      if (!res.ok) return;
      const body = await res.json();
      qState.searchResults = body?.quotes || [];
      qState.searchOpen = qState.searchResults.length > 0;
      const wrap = container.querySelector('.quant-search-wrap');
      if (wrap) {
        const oldDrop = wrap.querySelector('#quantSearchDropdown');
        if (oldDrop) oldDrop.remove();
        if (qState.searchOpen) {
          const div = document.createElement('div');
          div.id = 'quantSearchDropdown';
          div.className = 'quant-search-dropdown';
          div.setAttribute('role', 'listbox');
          div.innerHTML = qState.searchResults.map(item => `
            <button type="button" class="quant-search-item" data-pick-sym="${escHtml(item.symbol)}">
              <strong>${escHtml(item.symbol)}</strong>
              <span class="quant-search-name">${escHtml(item.name)}</span>
              <span class="quant-search-meta">${escHtml(item.exchange || item.type || '')}</span>
            </button>
          `).join('');
          wrap.appendChild(div);
          bindSearchClicks();
        }
      }
    } catch { }
  };

  const loadCorrelation = async () => {
    qState.corrLoading = true;
    paint();
    const syms = qState.corrSymbols.trim().toUpperCase();
    const win = Number(qState.corrWindow) || 60;
    try {
      let url = `/api/quant?mode=corr&symbols=${encodeURIComponent(syms)}&window=${win}`;
      if (qState.engineMode === 'python' && qState.pythonBaseUrl) {
        url = `${qState.pythonBaseUrl.replace(/\/+$/, '')}/v1/quant/correlation?symbols=${encodeURIComponent(syms)}&window=${win}`;
      }
      const res = await fetch(url);
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || `HTTP ${res.status}`);
      qState.corrData = body;
    } catch (err) {
      qState.error = err?.message || 'Correlation request failed.';
    }
    qState.corrLoading = false;
    paint();
  };

  const runPdfExtract = async () => {
    if (!qState.pdfTarget.trim() || !qState.pythonBaseUrl) return;
    qState.pdfLoading = true;
    qState.error = '';
    paint();
    try {
      const res = await fetch(`${qState.pythonBaseUrl.replace(/\/+$/, '')}/v1/extract/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: qState.pdfTarget.trim() })
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.detail || body?.error || `HTTP ${res.status}`);
      qState.pdfData = body;
    } catch (err) {
      qState.error = err?.message || 'PDF extraction failed.';
    }
    qState.pdfLoading = false;
    paint();
  };

  const downloadBlob = (content, filename, mime) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const bindSearchClicks = () => {
    container.querySelectorAll('[data-pick-sym]').forEach((btn) => {
      btn.addEventListener('click', () => {
        qState.symbol = btn.dataset.pickSym || 'NVDA';
        qState.benchmark = '';
        qState.searchOpen = false;
        qState.searchResults = [];
        loadAnalysis();
      });
    });
  };

  const bindEvents = () => {
    bindSearchClicks();

    container.querySelector('#quantToggleGuideBtn')?.addEventListener('click', () => {
      qState.guideOpen = !qState.guideOpen;
      paint();
    });

    container.querySelector('#quantLiveToggleBtn')?.addEventListener('click', () => {
      qState.quoteRefreshEnabled = !qState.quoteRefreshEnabled;
      if (qState.quoteRefreshEnabled) {
        ensurePolling();
        syncCryptoStream(qState.symbol);
        pollQuoteOnly();
      } else {
        stopStreams();
      }
      paint();
    });

    const symInput = container.querySelector('#quantSymbolInput');
    symInput?.addEventListener('input', () => {
      if (qState._searchTimer) clearTimeout(qState._searchTimer);
      const val = symInput.value;
      qState._searchTimer = setTimeout(() => runSymbolSearch(val), 280);
    });

    container.querySelector('#quantAnalyzeForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      qState.searchOpen = false;
      qState.symbol = container.querySelector('#quantSymbolInput')?.value?.trim().toUpperCase() || 'NVDA';
      qState.benchmark = container.querySelector('#quantBenchInput')?.value?.trim().toUpperCase() || '';
      qState.rfPctInput = container.querySelector('#quantRfInput')?.value?.trim() || '';
      qState.rangeStr = container.querySelector('#quantRangeSelect')?.value || '2y';
      loadAnalysis();
    });

    container.querySelectorAll('.quant-preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        qState.searchOpen = false;
        qState.symbol = btn.dataset.sym || 'NVDA';
        qState.benchmark = '';
        loadAnalysis();
      });
    });

    container.querySelector('#quantCorrForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      qState.corrSymbols = container.querySelector('#quantCorrInput')?.value?.trim().toUpperCase() || 'NVDA,^BSESN,SPY,GC=F';
      qState.corrWindow = Number(container.querySelector('#quantCorrWin')?.value) || 60;
      loadCorrelation();
    });

    container.querySelector('#quantPdfForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      qState.pdfTarget = container.querySelector('#quantPdfInput')?.value || '';
      runPdfExtract();
    });

    container.querySelector('#quantExportJsonBtn')?.addEventListener('click', () => {
      if (!qState.data) return;
      downloadBlob(JSON.stringify(qState.data, null, 2), `${qState.symbol}-quant-report.json`, 'application/json');
      helpers.showToast?.('Quant JSON report downloaded');
    });

    container.querySelector('#quantExportCsvBtn')?.addEventListener('click', () => {
      const q = qState.data?.quant;
      if (!q) return;
      const rows = [
        ['metric', 'value'],
        ['symbol', q.symbol],
        ['currency', q.currency],
        ['asOfDate', q.asOfDate],
        ['latestPrice', q.latestPrice],
        ['return1dPct', q.returnsPct?.['1d']],
        ['return5dPct', q.returnsPct?.['5d']],
        ['return20dPct', q.returnsPct?.['20d']],
        ['annualizedCagrPct', q.returnsPct?.annualizedCagr],
        ['vol20dAnnualPct', q.volatilityAnnualPct?.['20d']],
        ['vol60dAnnualPct', q.volatilityAnnualPct?.['60d']],
        ['zScore1dSigma', q.sigma?.zScore1d],
        ['signedPercentileRank1d', q.sigma?.percentileRank1d],
        ['signalRegime', q.sigma?.signalRegime],
        ['sharpeRatio', q.risk?.sharpeRatio],
        ['sortinoRatioFullPeriodTDD', q.risk?.sortinoRatio],
        ['riskFreeAnnualPct', q.risk?.riskFreeAnnualPct],
        ['riskFreeSource', q.risk?.riskFreeSource],
        ['historicalVar95DailyPct', q.risk?.historicalVar95DailyPct],
        ['maxDrawdownPct', q.risk?.maxDrawdownPct],
        ['beta', q.benchmarkRelative?.beta ?? '']
      ];
      const csv = rows.map(r => r.map(csvCell).join(',')).join('\n');
      downloadBlob(csv, `${q.symbol}-quant-metrics.csv`, 'text/csv;charset=utf-8');
      helpers.showToast?.('Quant CSV summary downloaded');
    });
  };

  paint();

  if (!qState.bootstrapped) {
    qState.bootstrapped = true;
    loadAnalysis();
    loadCorrelation();
  }
}
