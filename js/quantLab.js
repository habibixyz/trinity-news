/**
 * TRINITY9 Risk & Research — Plain-English Historical Risk & Filing Screen (`#/quant` & `/quant.html`)
 * Default view highlights 3 plain-English questions:
 *   1. How much does the price usually swing?
 *   2. What was its biggest past drop?
 *   3. How does it compare with a benchmark?
 * Live price charts, watchlists, volume & RSI stay on Markets & Charts (`#/charts`).
 * Specialist quant metrics, correlations, SEC filing studies & PDF extraction live under "More detail".
 */

const PRESET_TICKERS = [
  { label: 'NVDA · NVIDIA', sym: 'NVDA' },
  { label: 'AAPL · Apple', sym: 'AAPL' },
  { label: 'TSLA · Tesla', sym: 'TSLA' },
  { label: 'MSFT · Microsoft', sym: 'MSFT' },
  { label: '^BSESN · SENSEX', sym: '^BSESN' },
  { label: '^NSEI · NIFTY 50', sym: '^NSEI' },
  { label: 'RELIANCE.NS · India', sym: 'RELIANCE.NS' },
  { label: 'GC=F · Gold', sym: 'GC=F' },
  { label: 'BTC-USD · Bitcoin', sym: 'BTC-USD' },
  { label: 'SOL-USD · Solana', sym: 'SOL-USD' }
];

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

function swingSummary(q) {
  const vol = q?.volatilityAnnualPct?.['60d'] ?? q?.volatilityAnnualPct?.fullPeriod;
  const dailyTyp = vol != null ? (vol / Math.sqrt(252)).toFixed(1) : null;
  if (dailyTyp == null) {
    return { badge: 'Not enough history', cls: 'plain', dailyTyp: '--', desc: 'There is not enough daily price history to estimate typical movement.' };
  }
  return {
    badge: `About ±${dailyTyp}% on a typical day`,
    cls: 'plain',
    dailyTyp,
    desc: 'Estimated from the last 60 daily moves. Future moves can be larger or smaller.'
  };
}

function drawdownExample(maxDdPct, currency) {
  if (maxDdPct == null || Number.isNaN(Number(maxDdPct))) {
    return 'No drawdown data available for this window.';
  }
  const remainRatio = Math.max(0, 1 + Number(maxDdPct) / 100);
  if (String(currency).toUpperCase() === 'INR') {
    const startAmt = 10000;
    const endAmt = Math.round(startAmt * remainRatio).toLocaleString('en-IN');
    return `Worst peak-to-bottom fall in this window. ₹10,000 invested at the peak fell to ~₹${endAmt}.`;
  }
  const startAmt = 1000;
  const endAmt = Math.round(startAmt * remainRatio).toLocaleString('en-US');
  return `Worst peak-to-bottom fall in this window. $1,000 invested at the peak fell to ~$${endAmt}.`;
}

function relationshipText(correlation) {
  if (correlation === null || correlation === undefined || correlation === '') return 'There is not enough shared history to compare their movement.';
  const c = Number(correlation);
  if (!Number.isFinite(c)) return 'There is not enough shared history to compare their movement.';
  if (c >= 0.6) return 'They often moved in the same direction.';
  if (c >= 0.2) return 'They sometimes moved in the same direction.';
  if (c <= -0.6) return 'They often moved in opposite directions.';
  if (c <= -0.2) return 'They sometimes moved in opposite directions.';
  return 'Their daily moves showed little consistent relationship.';
}

function benchmarkSummary(benchRel, assetSymbol = 'This asset') {
  if (!benchRel) {
    return {
      headline: 'No benchmark comparison',
      sub: 'Choose a benchmark in More detail to compare historical movement.'
    };
  }
  const bName = benchRel.benchmark === '^NSEI' ? 'NIFTY 50' : (benchRel.benchmark === 'SPY' ? 'S&P 500' : benchRel.benchmark);
  const beta = benchRel.beta == null ? Number.NaN : Number(benchRel.beta);
  const corr = benchRel.correlationFull;
  let sub = relationshipText(corr);
  if (Number.isFinite(beta)) {
    const size = Math.abs(beta).toFixed(2);
    const direction = beta < 0 ? 'in the opposite direction' : 'in the same direction';
    sub = `When ${bName} moved 1%, ${assetSymbol} moved about ${size}% ${direction}, on average. ${relationshipText(corr)}`;
  }
  return {
    headline: `Compared with ${bName}`,
    sub,
    recent: relationshipText(benchRel.correlation30d)
  };
}

function chartRouteForSymbol(sym) {
  const upper = String(sym || '').toUpperCase().trim();
  const q = upper ? `?symbol=${encodeURIComponent(upper)}` : '';
  if (upper.endsWith('.NS') || upper.endsWith('.BO') || upper === '^NSEI' || upper === '^BSESN') {
    return `/#/charts/india${q}`;
  }
  if (upper.includes('-USD') || upper.includes('-INR')) {
    return `/#/charts/crypto${q}`;
  }
  return `/#/charts/stocks${q}`;
}

function csvCell(val) {
  const s = String(val ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

let _activeAbort = null;
const _reportCache = new Map();
const REPORT_CACHE_TTL_MS = 120_000;

export function renderQuantLabView(container, state = {}, helpers = {}) {
  if (!container) return;

  if (_activeAbort) {
    try { _activeAbort.abort(); } catch { }
    _activeAbort = null;
  }
  if (state.quantLab) {
    state.quantLab.loading = false;
  }

  const querySym = (() => {
    try {
      const fromOpt = String(helpers?.initialSymbol || '').trim().toUpperCase();
      if (fromOpt) return fromOpt;
      const qs = new URLSearchParams(window.location.search).get('symbol');
      return String(qs || '').trim().toUpperCase();
    } catch {
      return '';
    }
  })();

  if (!state.quantLab) {
    const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    state.quantLab = {
      symbol: querySym || 'NVDA',
      draftSymbol: querySym || 'NVDA',
      benchmark: '',
      draftBenchmark: '',
      rangeStr: '1y',
      rfPctInput: '',
      draftRfPct: '',
      corrSymbols: 'NVDA,^BSESN,SPY,GC=F',
      draftCorrSymbols: 'NVDA,^BSESN,SPY,GC=F',
      corrWindow: 60,
      pythonBaseUrl: isLocalHost ? 'http://127.0.0.1:8000' : '',
      engineMode: 'checking',
      moreDetailOpen: false,
      _analyzeSeq: 0,
      searchResults: [],
      searchOpen: false,
      loading: false,
      corrLoading: false,
      pdfLoading: false,
      error: '',
      data: null,
      corrData: null,
      pdfData: null,
      pdfTarget: '',
      draftPdfTarget: '',
      bootstrapped: false,
      _searchTimer: null
    };
  } else if (querySym && (querySym !== state.quantLab.symbol || !state.quantLab.data || state.quantLab.error)) {
    state.quantLab.symbol = querySym;
    state.quantLab.draftSymbol = querySym;
    state.quantLab.benchmark = '';
    state.quantLab.draftBenchmark = '';
    state.quantLab.data = null;
    state.quantLab.error = '';
    state.quantLab.bootstrapped = false;
  } else if (!state.quantLab.data && !state.quantLab.error) {
    state.quantLab.bootstrapped = false;
  }
  const qState = state.quantLab;

  const renderSearchDropdown = () => {
    const wrap = container.querySelector('.quant-search-wrap');
    if (!wrap) return;
    const oldDrop = wrap.querySelector('#quantSearchDropdown');
    if (oldDrop) oldDrop.remove();
    if (!qState.searchOpen || !qState.searchResults.length) return;
    const div = document.createElement('div');
    div.id = 'quantSearchDropdown';
    div.className = 'quant-search-dropdown';
    div.setAttribute('role', 'listbox');
    div.innerHTML = qState.searchResults.map(item => `
      <button type="button" class="quant-search-item" data-pick-sym="${escHtml(item.symbol)}">
        <strong>${escHtml(item.symbol)}</strong>
        <span class="quant-search-name">${escHtml(item.name)}</span>
        <span class="quant-search-meta">${escHtml([item.type, item.exchange].filter(Boolean).join(' · '))}</span>
      </button>
    `).join('');
    wrap.appendChild(div);
    bindSearchClicks();
  };

  const paint = () => {
    const activeEl = document.activeElement;
    const restoreId = activeEl && container.contains(activeEl) && activeEl.id ? activeEl.id : null;
    const selStart = restoreId && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
    const selEnd = restoreId && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;

    const d = qState.data;
    const q = d?.quant || null;
    const qt = q?.quote || d?.intraday?.quote || {};
    const cur = q?.currency || qt?.currency || 'USD';
    const swing = q ? swingSummary(q) : null;
    const bench = q ? benchmarkSummary(q.benchmarkRelative, q.symbol) : null;
    const ev = d?.eventStudy || null;
    const filings = d?.filings || null;
    const filingFacts = filings?.latestExtracted?.facts || filings?.latestExtractedFacts || [];
    const rfPct = q?.risk?.riskFreeAnnualPct ?? (cur === 'INR' ? 6.5 : 4.5);
    const rfTag = q?.risk?.riskFreeSource === 'user_override'
      ? `Custom rate: ${rfPct}% ${cur}`
      : `Assumed rate: ${rfPct}% ${cur}`;

    container.innerHTML = `
      <div class="quant-lab-wrap">
        <div class="section-head quant-view-head">
          <div>
            <div class="header-edition-tag">TRINITY9 &middot; MARKET RESEARCH</div>
            <h1 class="section-title">Risk &amp; Research</h1>
            <p class="section-subtitle">See how an asset moved in the past, its biggest fall, and how it compared with a benchmark. For charts and technical indicators, open Markets &amp; Charts.</p>
          </div>
          <div class="quant-head-actions">
            <a href="${chartRouteForSymbol(qState.symbol)}" class="quant-pill-btn">Open Markets &amp; Charts &rarr;</a>
          </div>
        </div>

        <!-- Simple Clean Research Controls -->
        <section class="quant-controls-card">
          <form id="quantAnalyzeForm" class="quant-form-row quant-form-simple" autocomplete="off">
            <div class="quant-field quant-search-wrap">
              <span>Search Stock, Index or Coin</span>
              <input id="quantSymbolInput" type="text" value="${escHtml(qState.draftSymbol ?? qState.symbol)}" placeholder="Type NVDA, SOL-USD, Sensex, RELIANCE.NS..." required />
              ${qState.searchOpen && qState.searchResults.length ? `
                <div class="quant-search-dropdown" id="quantSearchDropdown" role="listbox">
                  ${qState.searchResults.map(item => `
                    <button type="button" class="quant-search-item" data-pick-sym="${escHtml(item.symbol)}">
                      <strong>${escHtml(item.symbol)}</strong>
                      <span class="quant-search-name">${escHtml(item.name)}</span>
                      <span class="quant-search-meta">${escHtml([item.type, item.exchange].filter(Boolean).join(' · '))}</span>
                    </button>
                  `).join('')}
                </div>
              ` : ''}
            </div>
            <label class="quant-field quant-field-xs">
              <span>History Window</span>
              <select id="quantRangeSelect">
                ${['6mo', '1y', '2y', '5y'].map(r => `<option value="${r}" ${qState.rangeStr === r ? 'selected' : ''}>${r.toUpperCase()}</option>`).join('')}
              </select>
            </label>
            <div class="quant-form-btns">
              <button type="submit" class="quant-primary-btn" ${qState.loading ? 'disabled' : ''}>
                ${qState.loading ? 'Checking&hellip;' : 'Check Risk'}
              </button>
            </div>
          </form>

          <div class="quant-chips-row">
            <span class="quant-chips-label">Popular:</span>
            ${PRESET_TICKERS.map(p => `
              <button type="button" class="quant-preset-chip ${qState.symbol === p.sym ? 'active' : ''}" data-sym="${escHtml(p.sym)}">
                ${escHtml(p.label)}
              </button>
            `).join('')}
          </div>
          <div class="quant-preset-hint">Swipe to explore more popular assets &rarr;</div>
          ${qState.error ? `<div class="quant-error-banner" role="alert">${escHtml(qState.error)}</div>` : ''}
        </section>

        ${q ? `
          <!-- Single Compact Source & Date Context Bar (No Duplicate Live Quote Card) -->
          <div class="quant-basis-bar">
            <span><strong>${escHtml(q.symbol)}</strong> (${escHtml(cur)}) &middot; ${escHtml(qt.exchangeName || 'Global Market')}</span>
            <span>Daily history through <strong>${escHtml(q.asOfDate)}</strong> (${q.barsAnalyzed} sessions) &middot; Latest close: <strong>${escHtml(cur)} ${escHtml(q.latestPrice)}</strong></span>
            <span>Source: ${escHtml(qt.provider || 'Yahoo Finance daily closes')}</span>
          </div>

          <!-- Default Plain-English 3-Card Research View -->
          <div class="quant-simple-grid">
            <article class="quant-simple-card quant-swing-${swing.cls}">
              <div class="quant-simple-kicker">1. TYPICAL DAILY MOVEMENT</div>
              <div class="quant-simple-headline">${escHtml(swing.badge)}</div>
              <p class="quant-simple-desc">${escHtml(swing.desc)}</p>
              <div class="quant-simple-foot">Lookback move: <strong>${fmtSigned(q.returnsPct?.totalPeriod)}</strong> over ${escHtml(qState.rangeStr.toUpperCase())}</div>
            </article>

            <article class="quant-simple-card">
              <div class="quant-simple-kicker">2. BIGGEST PAST DROP</div>
              <div class="quant-simple-headline down">${fmtSigned(q.risk?.maxDrawdownPct)}</div>
              <p class="quant-simple-desc">${escHtml(drawdownExample(q.risk?.maxDrawdownPct, cur))}</p>
              <div class="quant-simple-foot">Peak ${escHtml(q.risk?.drawdownPeakDate || '--')} &rarr; Bottom ${escHtml(q.risk?.drawdownTroughDate || '--')}</div>
            </article>

            <article class="quant-simple-card">
              <div class="quant-simple-kicker">3. COMPARED WITH A BENCHMARK</div>
              <div class="quant-simple-headline">${escHtml(bench.headline)}</div>
              <p class="quant-simple-desc">${escHtml(bench.sub)}</p>
              <div class="quant-simple-foot">Recent 30 days: <strong>${escHtml(bench.recent || relationshipText(q.benchmarkRelative?.correlation30d))}</strong></div>
            </article>
          </div>
        ` : `
          <div class="quant-loading-card">${qState.loading ? 'Loading historical swings, past drops &amp; benchmark comparison&hellip;' : 'Pick or search any stock, index, or coin above to understand its historical risk.'}</div>
        `}

        <!-- Specialist Controls & Research Behind "More detail" -->
        <div class="quant-more-bar">
          <button type="button" id="quantMoreDetailBtn" class="quant-more-btn" aria-expanded="${qState.moreDetailOpen ? 'true' : 'false'}">
            <span>${qState.moreDetailOpen ? 'Hide detail &#9652;' : 'Explore deeper metrics &amp; research &#9662;'}</span>
          </button>
          ${q ? `<span class="quant-more-note">Includes detailed statistics, filing history, comparisons, and data downloads. Historical information, not a forecast.</span>` : ''}
        </div>

        ${qState.moreDetailOpen ? `
          <div class="quant-advanced-section">
            <!-- Benchmark Override, Risk-Free Rate & Data Exports -->
            <section class="quant-panel">
              <div class="quant-panel-head">
                <h2>Compare With Another Benchmark &amp; Download Data</h2>
                <span>${escHtml(rfTag)}</span>
              </div>
              <form id="quantAdvForm" class="quant-form-row">
                <label class="quant-field quant-field-sm">
                  <span>Compare Against Ticker</span>
                  <input id="quantBenchInput" type="text" value="${escHtml(qState.draftBenchmark ?? qState.benchmark)}" placeholder="Auto (SPY / ^NSEI)" />
                </label>
                <label class="quant-field quant-field-xs">
                  <span>Cash Rate %</span>
                  <input id="quantRfInput" type="number" step="0.1" min="0" max="25" value="${escHtml(qState.draftRfPct ?? qState.rfPctInput)}" placeholder="Auto" />
                </label>
                <div class="quant-form-btns">
                  <button type="submit" class="quant-primary-btn">Update</button>
                  <button type="button" id="quantExportCsvBtn" class="quant-secondary-btn" ${q ? '' : 'disabled'}>Export CSV</button>
                  <button type="button" id="quantExportJsonBtn" class="quant-secondary-btn" ${d ? '' : 'disabled'}>Export JSON</button>
                </div>
              </form>
            </section>

            ${q ? `
              <!-- Specialist Quantitative Risk Metrics -->
              <div class="quant-kpi-grid">
                <div class="quant-kpi-card">
                  <div class="quant-kpi-label">Sharpe / Sortino (Full-Period TDD)</div>
                  <div class="quant-kpi-val">${q.risk?.sharpeRatio ?? '--'} <span class="quant-muted-slash">/</span> ${q.risk?.sortinoRatio ?? '--'}</div>
                  <div class="quant-kpi-sub">${escHtml(rfTag)} · 0 downside above target</div>
                </div>
                <div class="quant-kpi-card">
                  <div class="quant-kpi-label">Daily 95% Value at Risk (1-in-20 Day)</div>
                  <div class="quant-kpi-val down">${fmtSigned(q.risk?.historicalVar95DailyPct)}</div>
                  <div class="quant-kpi-sub">5th percentile historical daily return</div>
                </div>
                <div class="quant-kpi-card">
                  <div class="quant-kpi-label">Signed 1D Z-Score (&sigma;)</div>
                  <div class="quant-kpi-val ${clsSigned(q.sigma?.zScore1d)}">${fmtSigned(q.sigma?.zScore1d, 'σ')}</div>
                  <div class="quant-kpi-sub">5D &sigma;: ${fmtSigned(q.sigma?.zScore5d, 'σ')} · Signed Pct: ${q.sigma?.percentileRank1d ?? '--'}%</div>
                </div>
                <div class="quant-kpi-card">
                  <div class="quant-kpi-label">Realized Vol &amp; CAGR</div>
                  <div class="quant-kpi-val">${q.volatilityAnnualPct?.['20d'] ?? '--'}%</div>
                  <div class="quant-kpi-sub">20D Vol (60D: ${q.volatilityAnnualPct?.['60d'] ?? '--'}%) · CAGR ${fmtSigned(q.returnsPct?.annualizedCagr)}</div>
                </div>
              </div>

              <!-- SEC Filings & Post-Filing Study (US SEC Equities) -->
              <div class="quant-two-col">
                <section class="quant-panel">
                  <div class="quant-panel-head">
                    <h2>Descriptive Post-Filing Returns</h2>
                    <span>${ev ? `${ev.eventsMatched} filings matched` : 'US SEC Filers Only'}</span>
                  </div>
                  ${ev && ev.eventsMatched ? `
                    <p class="quant-panel-note">Descriptive historical record only (<strong>T0</strong> = first exchange session on/after filing date; close-to-close basis without intraday release timestamps or a factor model — not predictive alpha).</p>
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
                        : 'SEC filing studies apply to US SEC-reporting companies (e.g. NVDA, AAPL, MSFT, TSLA). Non-US stocks, indices, and crypto show full risk & benchmark stats above.'}
                    </p>
                  `}
                </section>

                <section class="quant-panel">
                  <div class="quant-panel-head">
                    <h2>Verified SEC Filings &amp; Key Figures</h2>
                    <span>${filings?.found ? escHtml(filings.companyName || filings.entityName || filings.symbol) : 'EDGAR Index'}</span>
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
            ` : ''}

            <!-- Cross-Asset Correlation Matrix & PDF Extractor -->
            <div class="quant-two-col">
              <section class="quant-panel">
                <div class="quant-panel-head">
                  <h2>Cross-Asset Correlation Matrix</h2>
                  <span>Daily Return Comovement</span>
                </div>
                <form id="quantCorrForm" class="quant-inline-form">
                  <input id="quantCorrInput" type="text" value="${escHtml(qState.draftCorrSymbols ?? qState.corrSymbols)}" placeholder="NVDA,^BSESN,SPY,GC=F" />
                  <select id="quantCorrWin">
                    ${[30, 60, 120].map(w => `<option value="${w}" ${qState.corrWindow === w ? 'selected' : ''}>${w}D</option>`).join('')}
                  </select>
                  <button type="submit" class="quant-secondary-btn" ${qState.corrLoading ? 'disabled' : ''}>
                    ${qState.corrLoading ? 'Running&hellip;' : 'Run Matrix'}
                  </button>
                </form>
                ${qState.corrData?.matrix ? `
                  <div class="quant-table-wrap">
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
                ` : '<p class="quant-empty-msg">Compare how different stocks, indexes, gold, and crypto move together.</p>'}
              </section>

              <section class="quant-panel">
                <div class="quant-panel-head">
                  <h2>Deterministic PDF Table &amp; Fact Extractor</h2>
                  <span>${qState.engineMode === 'python' ? 'Local FastAPI Connected' : 'Local Python Mode'}</span>
                </div>
                <p class="quant-panel-note">Paste a public <code>https://...pdf</code> press release / central bank release URL or local file path to pull figures with page provenance.</p>
                <form id="quantPdfForm" class="quant-inline-form">
                  <input id="quantPdfInput" type="text" value="${escHtml(qState.draftPdfTarget ?? qState.pdfTarget)}" placeholder="https://.../earnings-release.pdf" />
                  <button type="submit" class="quant-secondary-btn" ${qState.pdfLoading || qState.engineMode !== 'python' ? 'disabled' : ''}>
                    ${qState.pdfLoading ? 'Extracting&hellip;' : 'Extract PDF'}
                  </button>
                </form>
                ${qState.engineMode !== 'python' ? `
                  <div class="quant-local-hint">
                    Running on cloud serverless (<code>/api/quant</code>). To unlock heavy PDF table parsing via <code>pdfplumber</code>, run:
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
        ` : ''}
      </div>
    `;

    bindEvents();
    if (restoreId) {
      const target = document.getElementById(restoreId);
      if (target) {
        target.focus({ preventScroll: true });
        if (selStart !== null && typeof target.setSelectionRange === 'function') {
          try { target.setSelectionRange(selStart, selEnd ?? selStart); } catch { }
        }
      }
    }
  };

  const loadAnalysis = async (forceFull = false) => {
    const sym = qState.symbol.trim().toUpperCase();
    const bench = qState.benchmark.trim().toUpperCase();
    const range = qState.rangeStr;
    const wantLite = !forceFull && !qState.moreDetailOpen;
    const rfVal = String(qState.rfPctInput ?? '').trim();
    const rfNum = rfVal !== '' ? Number(rfVal) : null;
    const cacheKey = `${sym}|${bench}|${range}|${rfNum ?? 'auto'}|${wantLite ? 'lite' : 'full'}`;
    const fullCacheKey = `${sym}|${bench}|${range}|${rfNum ?? 'auto'}|full`;

    // Instant 0ms hit from session cache (prefer full cached report if available)
    const cachedFull = _reportCache.get(fullCacheKey);
    const cachedAny = cachedFull || _reportCache.get(cacheKey);
    if (cachedAny && (Date.now() - cachedAny.ts) < REPORT_CACHE_TTL_MS) {
      qState.data = cachedAny.payload;
      qState.loading = false;
      qState.error = '';
      paint();
      return;
    }

    const seq = ++qState._analyzeSeq;
    if (_activeAbort) {
      try { _activeAbort.abort(); } catch { }
    }
    const ctrl = new AbortController();
    _activeAbort = ctrl;
    const hardTimer = setTimeout(() => {
      try { ctrl.abort(new Error('Request timed out')); } catch { }
    }, 10000);

    if (String(qState.data?.symbol || '').toUpperCase() !== sym) {
      qState.data = null;
    }

    qState.loading = true;
    qState.error = '';
    paint();

    const rfParamNode = rfNum !== null && Number.isFinite(rfNum) ? `&rf=${encodeURIComponent(rfNum)}` : '';
    const rfParamPy = rfNum !== null && Number.isFinite(rfNum) ? `&rf_pct=${encodeURIComponent(rfNum)}` : '';
    const liteParamNode = wantLite ? '&lite=1' : '';
    const liteParamPy = wantLite ? '&lite=true' : '';

    const serverlessUrl = `/api/quant?symbol=${encodeURIComponent(sym)}&range=${encodeURIComponent(range)}${bench ? `&benchmark=${encodeURIComponent(bench)}` : ''}${rfParamNode}${liteParamNode}`;
    let payload = null;
    let cancelledByNewReq = false;

    try {
      if (qState.pythonBaseUrl && qState.engineMode !== 'serverless') {
        const pyCtrl = new AbortController();
        const onOuterAbort = () => pyCtrl.abort();
        ctrl.signal.addEventListener('abort', onOuterAbort, { once: true });
        const pyTimer = setTimeout(() => pyCtrl.abort(), qState.engineMode === 'checking' ? 1400 : 4500);
        try {
          const pyUrl = `${qState.pythonBaseUrl.replace(/\/+$/, '')}/v1/analyze/${encodeURIComponent(sym)}?range_str=${encodeURIComponent(range)}${bench ? `&benchmark=${encodeURIComponent(bench)}` : ''}${rfParamPy}${liteParamPy}`;
          const pyRes = await fetch(pyUrl, { signal: pyCtrl.signal });
          if (pyRes.ok) {
            payload = await pyRes.json();
            qState.engineMode = 'python';
          }
        } catch {
          if (seq !== qState._analyzeSeq) {
            cancelledByNewReq = true;
          }
        } finally {
          clearTimeout(pyTimer);
          ctrl.signal.removeEventListener('abort', onOuterAbort);
        }
      }

      if (!cancelledByNewReq && !payload && seq === qState._analyzeSeq) {
        const nodeCtrl = new AbortController();
        const nodeTimer = setTimeout(() => nodeCtrl.abort(), 7000);
        try {
          const res = await fetch(serverlessUrl, { signal: nodeCtrl.signal });
          const body = await res.json();
          if (!res.ok) throw new Error(body?.error || `HTTP ${res.status}`);
          payload = body;
          qState.engineMode = 'serverless';
        } catch (err) {
          if (seq !== qState._analyzeSeq) {
            cancelledByNewReq = true;
          } else if (err?.name === 'AbortError') {
            qState.error = `Timed out loading data for ${sym}. Yahoo Finance may not have history for this symbol yet — try BTC-USD, SOL-USD, ^BSESN, or NVDA.`;
          } else {
            const msg = String(err?.message || '');
            qState.error = /Unable to fetch market history/i.test(msg)
              ? `Yahoo Finance does not have historical daily data for "${sym}" yet. Try BTC-USD, ETH-USD, SOL-USD, ^BSESN, or NVDA.`
              : (msg || 'Unable to compute risk & research metrics.');
          }
        } finally {
          clearTimeout(nodeTimer);
        }
      }
    } finally {
      clearTimeout(hardTimer);
      if (seq === qState._analyzeSeq) {
        qState.loading = false;
      }
    }

    if (cancelledByNewReq || seq !== qState._analyzeSeq || qState.symbol.trim().toUpperCase() !== sym) {
      return;
    }

    if (payload) {
      const payloadSym = String(payload?.symbol || payload?.quant?.symbol || '').trim().toUpperCase();
      if (!payloadSym || payloadSym === sym) {
        if (_reportCache.size >= 60) _reportCache.clear();
        _reportCache.set(cacheKey, { ts: Date.now(), payload });
        qState.data = payload;
      }
    }
    paint();
  };

  const runSymbolSearch = async (query) => {
    const clean = String(query || '').trim();
    if (clean.length < 2) {
      qState.searchResults = [];
      qState.searchOpen = false;
      renderSearchDropdown();
      return;
    }
    try {
      const url = qState.engineMode === 'python' && qState.pythonBaseUrl
        ? `${qState.pythonBaseUrl.replace(/\/+$/, '')}/v1/search?q=${encodeURIComponent(clean)}&limit=8`
        : `/api/quant?mode=search&q=${encodeURIComponent(clean)}&limit=8`;
      const res = await fetch(url);
      if (!res.ok) return;
      const body = await res.json();
      if (String(qState.draftSymbol || '').trim().toLowerCase() !== clean.toLowerCase()) return;
      qState.searchResults = body?.quotes || [];
      qState.searchOpen = qState.searchResults.length > 0;
      renderSearchDropdown();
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
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        const picked = btn.dataset.pickSym || 'NVDA';
        qState.symbol = picked;
        qState.draftSymbol = picked;
        qState.benchmark = '';
        qState.draftBenchmark = '';
        qState.searchOpen = false;
        qState.searchResults = [];
        loadAnalysis();
      });
    });
  };

  const bindEvents = () => {
    bindSearchClicks();

    container.querySelector('#quantMoreDetailBtn')?.addEventListener('click', () => {
      qState.moreDetailOpen = !qState.moreDetailOpen;
      paint();
      if (qState.moreDetailOpen) {
        if (qState.data?.lite) {
          loadAnalysis(true);
        }
        if (!qState.corrData && !qState.corrLoading) {
          loadCorrelation();
        }
      }
    });

    const symInput = container.querySelector('#quantSymbolInput');
    symInput?.addEventListener('input', () => {
      if (qState._searchTimer) clearTimeout(qState._searchTimer);
      const val = symInput.value;
      qState.draftSymbol = val;
      qState._searchTimer = setTimeout(() => runSymbolSearch(val), 280);
    });

    container.querySelector('#quantRangeSelect')?.addEventListener('change', (e) => {
      qState.rangeStr = e.target.value || '1y';
      loadAnalysis();
    });

    container.querySelector('#quantBenchInput')?.addEventListener('input', (e) => {
      qState.draftBenchmark = e.target.value;
    });
    container.querySelector('#quantRfInput')?.addEventListener('input', (e) => {
      qState.draftRfPct = e.target.value;
    });
    container.querySelector('#quantCorrInput')?.addEventListener('input', (e) => {
      qState.draftCorrSymbols = e.target.value;
    });
    container.querySelector('#quantPdfInput')?.addEventListener('input', (e) => {
      qState.draftPdfTarget = e.target.value;
    });

    container.querySelector('#quantAnalyzeForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      qState.searchOpen = false;
      qState.searchResults = [];
      qState.symbol = container.querySelector('#quantSymbolInput')?.value?.trim().toUpperCase() || 'NVDA';
      qState.draftSymbol = qState.symbol;
      qState.rangeStr = container.querySelector('#quantRangeSelect')?.value || '1y';
      loadAnalysis();
    });

    container.querySelector('#quantAdvForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      qState.benchmark = container.querySelector('#quantBenchInput')?.value?.trim().toUpperCase() || '';
      qState.draftBenchmark = qState.benchmark;
      qState.rfPctInput = container.querySelector('#quantRfInput')?.value?.trim() || '';
      qState.draftRfPct = qState.rfPctInput;
      loadAnalysis();
    });

    container.querySelectorAll('.quant-preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        qState.searchOpen = false;
        qState.searchResults = [];
        qState.symbol = btn.dataset.sym || 'NVDA';
        qState.draftSymbol = qState.symbol;
        qState.benchmark = '';
        qState.draftBenchmark = '';
        loadAnalysis();
      });
    });

    container.querySelector('#quantCorrForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      qState.corrSymbols = container.querySelector('#quantCorrInput')?.value?.trim().toUpperCase() || 'NVDA,^BSESN,SPY,GC=F';
      qState.draftCorrSymbols = qState.corrSymbols;
      qState.corrWindow = Number(container.querySelector('#quantCorrWin')?.value) || 60;
      loadCorrelation();
    });

    container.querySelector('#quantPdfForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      qState.pdfTarget = container.querySelector('#quantPdfInput')?.value || '';
      qState.draftPdfTarget = qState.pdfTarget;
      runPdfExtract();
    });

    container.querySelector('#quantExportJsonBtn')?.addEventListener('click', () => {
      if (!qState.data) return;
      downloadBlob(JSON.stringify(qState.data, null, 2), `${qState.symbol}-risk-research.json`, 'application/json');
      helpers.showToast?.('Risk & Research JSON downloaded');
    });

    container.querySelector('#quantExportCsvBtn')?.addEventListener('click', () => {
      const q = qState.data?.quant;
      if (!q) return;
      const rows = [
        ['metric', 'value'],
        ['symbol', q.symbol],
        ['currency', q.currency],
        ['asOfDate', q.asOfDate],
        ['latestClose', q.latestPrice],
        ['returnTotalPeriodPct', q.returnsPct?.totalPeriod],
        ['annualizedCagrPct', q.returnsPct?.annualizedCagr],
        ['vol20dAnnualPct', q.volatilityAnnualPct?.['20d']],
        ['vol60dAnnualPct', q.volatilityAnnualPct?.['60d']],
        ['maxDrawdownPct', q.risk?.maxDrawdownPct],
        ['beta', q.benchmarkRelative?.beta ?? ''],
        ['correlation30d', q.benchmarkRelative?.correlation30d ?? ''],
        ['sharpeRatio', q.risk?.sharpeRatio],
        ['sortinoRatioFullPeriodTDD', q.risk?.sortinoRatio],
        ['riskFreeAnnualPct', q.risk?.riskFreeAnnualPct],
        ['riskFreeSource', q.risk?.riskFreeSource],
        ['historicalVar95DailyPct', q.risk?.historicalVar95DailyPct]
      ];
      const csv = rows.map(r => r.map(csvCell).join(',')).join('\n');
      downloadBlob(csv, `${q.symbol}-risk-research.csv`, 'text/csv;charset=utf-8');
      helpers.showToast?.('Risk & Research CSV downloaded');
    });
  };

  paint();

  if (!qState.bootstrapped) {
    qState.bootstrapped = true;
    loadAnalysis();
  }
}
