"""Standalone Human Web UI served at `/` for the TRINITY Quant & Filing Extractor API."""


def render_quant_home_html() -> str:
    """Return a responsive dark-obsidian single-page dashboard for humans."""
    return """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>TRINITY9 Quant &amp; Filing Lab</title>
  <style>
    :root {
      --bg: #09090b;
      --card: #111115;
      --card-2: #18181d;
      --text: #f4f4f5;
      --muted: #a1a1aa;
      --border: rgba(255, 255, 255, 0.1);
      --accent: #c8102e;
      --up: #2ebd85;
      --down: #f6465d;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .wrap { max-width: 1120px; margin: 0 auto; padding: 1.25rem 1rem 3rem; }
    header {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 0.75rem; padding-bottom: 1rem; border-bottom: 1px solid var(--border); margin-bottom: 1.25rem;
    }
    .brand { display: flex; align-items: center; gap: 0.6rem; font-weight: 800; font-size: 1.1rem; }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); display: inline-block; }
    .nav-links { display: flex; gap: 0.65rem; flex-wrap: wrap; }
    .pill-link {
      font-size: 0.78rem; font-weight: 600; color: var(--text); text-decoration: none;
      border: 1px solid var(--border); padding: 0.38rem 0.75rem; border-radius: 999px;
      background: var(--card);
    }
    .pill-link:hover { border-color: rgba(255,255,255,0.3); }
    .guide-box {
      background: var(--card); border: 1px solid var(--border); border-radius: 12px;
      padding: 1rem 1.15rem; margin-bottom: 1.15rem;
    }
    .guide-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.75rem; margin-top: 0.65rem;
    }
    .guide-step {
      background: var(--card-2); border: 1px solid var(--border); border-radius: 8px;
      padding: 0.65rem 0.8rem; font-size: 0.82rem; color: var(--muted);
    }
    .guide-step strong { color: var(--text); display: block; margin-bottom: 0.2rem; }
    .controls {
      background: var(--card); border: 1px solid var(--border); border-radius: 12px;
      padding: 1rem; margin-bottom: 1.15rem;
    }
    .row { display: flex; gap: 0.6rem; flex-wrap: wrap; align-items: center; }
    input, select {
      background: var(--bg); color: var(--text); border: 1px solid var(--border);
      border-radius: 8px; padding: 0.6rem 0.8rem; font-size: 0.92rem;
    }
    input[type="text"] { flex: 1 1 220px; }
    button {
      background: var(--text); color: #09090b; border: none; border-radius: 8px;
      padding: 0.62rem 1rem; font-weight: 700; font-size: 0.88rem; cursor: pointer;
    }
    button.secondary {
      background: var(--card-2); color: var(--text); border: 1px solid var(--border);
    }
    button:disabled { opacity: 0.55; cursor: wait; }
    .chips { display: flex; gap: 0.4rem; flex-wrap: wrap; margin-top: 0.7rem; }
    .chip {
      background: transparent; color: var(--muted); border: 1px solid var(--border);
      padding: 0.28rem 0.65rem; border-radius: 999px; font-size: 0.76rem; font-weight: 600;
    }
    .chip:hover { color: var(--text); border-color: rgba(255,255,255,0.32); }
    .kpi-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 0.75rem;
      margin-bottom: 1.15rem;
    }
    .kpi {
      background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 0.85rem 0.95rem;
    }
    .kpi-label { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
    .kpi-val { font-size: 1.35rem; font-weight: 800; margin: 0.2rem 0; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 0.76rem; color: var(--muted); }
    .up { color: var(--up); } .down { color: var(--down); }
    .panel {
      background: var(--card); border: 1px solid var(--border); border-radius: 12px;
      padding: 1rem 1.1rem; margin-bottom: 1.1rem; overflow-x: auto;
    }
    .panel-head {
      display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;
      flex-wrap: wrap; margin-bottom: 0.75rem;
    }
    h2 { font-size: 1rem; margin: 0; }
    table { width: 100%; border-collapse: collapse; font-size: 0.83rem; }
    th, td { padding: 0.52rem 0.6rem; border-bottom: 1px solid var(--border); text-align: left; }
    th { color: var(--muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; }
    a { color: #e4e4e7; }
    .err { color: var(--down); background: rgba(246,70,93,0.1); border: 1px solid rgba(246,70,93,0.3); padding: 0.75rem; border-radius: 8px; }
    .muted { color: var(--muted); font-size: 0.82rem; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand"><span class="dot"></span> TRINITY9 Quant &amp; Filing Lab <span class="muted">(Python Engine)</span></div>
      <div class="nav-links">
        <a class="pill-link" href="http://localhost:5500/#/quant">Open inside TRINITY9 Site</a>
        <a class="pill-link" href="/docs">Developer API (/docs)</a>
      </div>
    </header>

    <section class="guide-box">
      <strong>How to Use This Tool (No Coding Needed)</strong>
      <div class="guide-grid">
        <div class="guide-step"><strong>1. Pick Any Asset</strong>Click a chip (<code>NVDA</code>, <code>RELIANCE.NS</code>, <code>BTC-USD</code>) or type any US/India ticker and press <em>Analyze</em>.</div>
        <div class="guide-step"><strong>2. Read Real Math + Filings</strong>See how unusual today&rsquo;s move is (<code>&sigma;</code> Z-score), drawdown risk, beta, and real SEC filing dates + post-filing returns.</div>
        <div class="guide-step"><strong>3. Extract Any PDF or Export</strong>Paste an RBI/SEC/earnings PDF URL or local path below to pull real figures with page numbers, then download JSON/CSV.</div>
      </div>
    </section>

    <section class="controls">
      <div class="row">
        <input id="symInput" type="text" value="NVDA" placeholder="Ticker: NVDA, AAPL, RELIANCE.NS, TCS.NS, ^NSEI, BTC-USD">
        <select id="rangeSelect">
          <option value="1y" selected>1 Year</option>
          <option value="2y">2 Years</option>
          <option value="6mo">6 Months</option>
        </select>
        <button id="runBtn" onclick="runAnalyze()">Analyze Asset</button>
        <button class="secondary" onclick="exportJson()">Export JSON</button>
        <button class="secondary" onclick="exportCsv()">Export Event CSV</button>
      </div>
      <div class="chips">
        <button class="chip" onclick="quickPick('NVDA')">NVDA</button>
        <button class="chip" onclick="quickPick('AAPL')">AAPL</button>
        <button class="chip" onclick="quickPick('TSLA')">TSLA</button>
        <button class="chip" onclick="quickPick('RELIANCE.NS')">RELIANCE.NS</button>
        <button class="chip" onclick="quickPick('TCS.NS')">TCS.NS</button>
        <button class="chip" onclick="quickPick('^BSESN')">SENSEX (^BSESN)</button>
        <button class="chip" onclick="quickPick('^NSEI')">NIFTY 50 (^NSEI)</button>
        <button class="chip" onclick="quickPick('GC=F')">Gold (GC=F)</button>
        <button class="chip" onclick="quickPick('BTC-USD')">Bitcoin (BTC-USD)</button>
      </div>
    </section>

    <div id="statusMsg" class="muted" style="margin-bottom:0.85rem;"></div>
    <div id="resultsRoot"></div>

    <section class="panel">
      <div class="panel-head">
        <h2>PDF Filing &amp; Table Extractor (RBI / SEC / Earnings PDFs)</h2>
      </div>
      <div class="row" style="margin-bottom:0.75rem;">
        <input id="pdfInput" type="text" placeholder="Paste HTTPS PDF link (https://...) or local PDF file path">
        <button id="pdfBtn" onclick="runPdfExtract()">Extract PDF Facts</button>
      </div>
      <div id="pdfRoot" class="muted">Paste any public HTTPS PDF URL or local file path to pull structured tables and numbers with page provenance.</div>
    </section>
  </div>

  <script>
    let lastReport = null;
    function esc(s) {
      return String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
    }
    function quickPick(sym) {
      document.getElementById('symInput').value = sym;
      runAnalyze();
    }
    async function runAnalyze() {
      const sym = (document.getElementById('symInput').value || 'NVDA').trim();
      const range = document.getElementById('rangeSelect').value;
      const btn = document.getElementById('runBtn');
      const status = document.getElementById('statusMsg');
      const root = document.getElementById('resultsRoot');
      btn.disabled = true;
      status.textContent = 'Running live quantitative analysis and SEC filing audit for ' + sym + '...';
      try {
        const res = await fetch('/v1/analyze/' + encodeURIComponent(sym) + '?range_str=' + encodeURIComponent(range));
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Request failed');
        lastReport = data;
        renderReport(data);
        status.textContent = 'Loaded live analysis for ' + data.symbol + ' (as of ' + (data.quant?.asOfDate || '--') + ').';
      } catch (err) {
        root.innerHTML = '<div class="err">' + esc(err.message) + '</div>';
        status.textContent = '';
      } finally {
        btn.disabled = false;
      }
    }
    function fmtPct(v) {
      if (v === null || v === undefined) return '--';
      const cls = v >= 0 ? 'up' : 'down';
      return '<span class="' + cls + '">' + (v >= 0 ? '+' : '') + v + '%</span>';
    }
    function renderReport(d) {
      const q = d.quant || {};
      const r = q.returnsPct || {};
      const s = q.sigma || {};
      const rk = q.risk || {};
      const b = q.benchmarkRelative || {};
      const qt = q.quote || d.intraday?.quote || {};
      const es = d.eventStudy || null;
      const fil = d.filings || null;
      const curLabel = q.currency || qt.currency || 'USD';
      const rfSrcText = rk.riskFreeSource === 'user_override' ? 'custom rate' : 'assumed rate';
      const rfLabel = (rk.riskFreeAnnualPct ?? 4.5) + '% ' + curLabel + ' ' + rfSrcText + ' (full-period TDD)';

      let html = '<div class="muted" style="margin-bottom:0.65rem;">' + esc(curLabel) + ' &middot; ' + esc(qt.exchangeName || 'Market') + ' &middot; ' + esc(qt.dataBasis || 'END_OF_DAY') + (qt.regularMarketTimeIso ? ' &middot; ' + esc(qt.regularMarketTimeIso) : '') + '</div>'
        + '<div class="kpi-grid">'
        + '<div class="kpi"><div class="kpi-label">' + esc(q.symbol) + ' Price (' + esc(curLabel) + ')</div><div class="kpi-val">' + esc(q.latestPrice) + '</div><div class="kpi-sub">1D: ' + fmtPct(r['1d']) + ' &middot; 20D: ' + fmtPct(r['20d']) + '</div></div>'
        + '<div class="kpi"><div class="kpi-label">Signed 1D Return Z-Score (&sigma;)</div><div class="kpi-val">' + esc(s.zScore1d ?? '--') + '&sigma;</div><div class="kpi-sub">' + esc(s.signalRegime || '--') + ' (signed return pct: ' + esc(s.percentileRank1d ?? '--') + '%)</div></div>'
        + '<div class="kpi"><div class="kpi-label">Risk &amp; Volatility</div><div class="kpi-val">' + esc(q.volatilityAnnualPct?.['20d'] ?? '--') + '%</div><div class="kpi-sub">Sharpe: ' + esc(rk.sharpeRatio ?? '--') + ' &middot; Sortino: ' + esc(rk.sortinoRatio ?? '--') + ' (' + esc(rfLabel) + ') &middot; Max DD: ' + fmtPct(rk.maxDrawdownPct) + '</div></div>'
        + '<div class="kpi"><div class="kpi-label">vs ' + esc(b.benchmark || 'Benchmark') + '</div><div class="kpi-val">&beta; ' + esc(b.beta ?? '--') + '</div><div class="kpi-sub">30D Corr: ' + esc(b.correlation30d ?? '--') + ' (Full: ' + esc(b.correlationFull ?? '--') + ')</div></div>'
        + '</div>';

      if (es && es.rawReturnSummary) {
        const sum = es.rawReturnSummary;
        html += '<div class="panel"><div class="panel-head"><h2>Descriptive Historical Post-Filing Performance (' + esc(es.eventsMatched) + ' SEC Filings)</h2><span class="muted">Descriptive T0 close-to-close history (not a causal/predictive model)</span></div>'
          + '<table><thead><tr><th>Window</th><th>Filings</th><th>Median Move</th><th>Mean Move</th><th>Positive %</th><th>Min / Max</th></tr></thead><tbody>'
          + ['eventDay','post1d','post5d','post20d'].map(k => {
              const row = sum[k] || {};
              return '<tr><td><strong>' + esc(k) + '</strong></td><td>' + esc(row.count || 0) + '</td><td>' + fmtPct(row.medianPct) + '</td><td>' + fmtPct(row.meanPct) + '</td><td>' + esc(row.winRatePct ?? '--') + '%</td><td>' + fmtPct(row.minPct) + ' / ' + fmtPct(row.maxPct) + '</td></tr>';
            }).join('')
          + '</tbody></table></div>';
      }

      if (fil && fil.filings && fil.filings.length) {
        const facts = (fil.latestExtracted && fil.latestExtracted.facts) || [];
        html += '<div class="panel"><div class="panel-head"><h2>Recent SEC Filings &amp; Extracted Figures (' + esc(fil.companyName || q.symbol) + ')</h2><span class="muted">Direct links &amp; deterministic figures</span></div>'
          + (facts.length ? '<div style="margin-bottom:0.85rem;"><strong>Latest Filing Highlights:</strong><ul style="margin:0.4rem 0 0;padding-left:1.2rem;font-size:0.83rem;">' + facts.slice(0, 6).map(f => '<li style="margin-bottom:0.25rem;">' + esc(f.context) + '</li>').join('') + '</ul></div>' : '')
          + '<table><thead><tr><th>Date</th><th>Form</th><th>Accession</th><th>Document</th></tr></thead><tbody>'
          + fil.filings.slice(0, 8).map(f => '<tr><td>' + esc(f.filingDate) + '</td><td><strong>' + esc(f.form) + '</strong></td><td class="muted">' + esc(f.accessionNumber) + '</td><td><a href="' + esc(f.documentUrl) + '" target="_blank" rel="noopener">Open SEC Document &#8599;</a></td></tr>').join('')
          + '</tbody></table></div>';
      }
      document.getElementById('resultsRoot').innerHTML = html;
    }
    async function runPdfExtract() {
      const target = (document.getElementById('pdfInput').value || '').trim();
      const pdfRoot = document.getElementById('pdfRoot');
      if (!target) return;
      pdfRoot.innerHTML = 'Extracting tables and verified figures...';
      try {
        const res = await fetch('/v1/extract/pdf', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'PDF extraction failed');
        const facts = (data.facts || []).slice(0, 12);
        pdfRoot.innerHTML = '<div style="margin-bottom:0.5rem;">Scanned <strong>' + esc(data.scannedPages) + '/' + esc(data.totalPages) + '</strong> pages &middot; Found <strong>' + esc(data.tableCount) + '</strong> tables &amp; <strong>' + esc(data.factCount) + '</strong> numeric facts.</div>'
          + (facts.length ? '<table><thead><tr><th>Page</th><th>Figures</th><th>Source Context</th></tr></thead><tbody>' + facts.map(f => '<tr><td>p.' + esc(f.page) + '</td><td><strong>' + esc((f.figures || []).join(', ')) + '</strong></td><td>' + esc(f.context) + '</td></tr>').join('') + '</tbody></table>' : '<div class="muted">No numeric statements detected in scanned pages.</div>');
      } catch (err) {
        pdfRoot.innerHTML = '<div class="err">' + esc(err.message) + '</div>';
      }
    }
    function exportJson() {
      if (!lastReport) return;
      const blob = new Blob([JSON.stringify(lastReport, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (lastReport.symbol || 'quant') + '_trinity9_report.json';
      a.click();
    }
    function exportCsv() {
      const rows = lastReport?.eventStudy?.events || [];
      if (!rows.length) { alert('Run a US stock with SEC filings first to export Event Study CSV.'); return; }
      const cols = Object.keys(rows[0]);
      const csv = [cols.join(','), ...rows.map(r => cols.map(c => JSON.stringify(r[c] ?? '')).join(','))].join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = (lastReport.symbol || 'quant') + '_event_study.csv';
      a.click();
    }
    runAnalyze();
  </script>
</body>
</html>
"""
