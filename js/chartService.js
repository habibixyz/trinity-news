/**
 * TRINITY MARKETS — Institutional Financial Chart Engine
 * Powered by TradingView Lightweight Charts (Apache-2.0) with HTML5 Canvas fallback.
 * Supports: Candlestick & Area Line modes, SMA 10/20, Volume Histograms,
 * synced RSI (14) pane, Touch/Pinch & Wheel Zoom, Live OHLC Legend, and SVG Sparklines.
 */

let _lwcLoadPromise = null;

function loadLightweightChartsLib() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.LightweightCharts && typeof window.LightweightCharts.createChart === 'function') {
    return Promise.resolve(window.LightweightCharts);
  }
  if (_lwcLoadPromise) return _lwcLoadPromise;

  const urls = [
    'https://unpkg.com/lightweight-charts@4.2.3/dist/lightweight-charts.standalone.production.js',
    'https://cdn.jsdelivr.net/npm/lightweight-charts@4.2.3/dist/lightweight-charts.standalone.production.js'
  ];

  const loadScript = (src) => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    const timer = setTimeout(() => {
      script.remove();
      reject(new Error('timeout'));
    }, 6000);
    script.onload = () => {
      clearTimeout(timer);
      if (window.LightweightCharts && typeof window.LightweightCharts.createChart === 'function') {
        resolve(window.LightweightCharts);
      } else {
        reject(new Error('missing_global'));
      }
    };
    script.onerror = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error('load_error'));
    };
    document.head.appendChild(script);
  });

  _lwcLoadPromise = (async () => {
    for (const url of urls) {
      try {
        return await loadScript(url);
      } catch { }
    }
    _lwcLoadPromise = null;
    return null;
  })();

  return _lwcLoadPromise;
}

export class ChartService {
  constructor() {
    this.activeTimeframe = '1M';
    this.chartMode = 'candlestick'; // 'line' | 'candlestick'
    this.showSMA = true;
    this.showRSI = true;
    this.showVolume = true;
    this.currentData = null;
    this.canvas = null;
    this.ctx = null;
    this.container = null;
    this.tooltipEl = null;
    this.tvHostEl = null;
    this.tvLegendEl = null;
    this.tvStatusEl = null;
    this._pinnedBar = null;
    this.tvChart = null;
    this.tvRsiChart = null;
    this.tvMainPaneEl = null;
    this.tvRsiPaneEl = null;
    this.tvSeriesMap = {};
    this._resizeObserver = null;
    this._barLookup = new Map();
    this.hoverIndex = null;
    this.hoverPos = null;

    let savedTheme = 'light';
    try {
      if (typeof localStorage !== 'undefined') {
        savedTheme = localStorage.getItem('trinity_theme') || 'light';
      }
    } catch {}
    this.theme = savedTheme;
    this.resizeHandler = null;
    this._liveCandleCache = new Map();
  }

  /**
   * Generates a crisp SVG Sparkline for CoinGecko/Stocks/Sensex tables
   */
  generateSvgSparkline(basePrice, symbol = 'ASSET', isPositive = true, width = 135, height = 40, realSeries = null) {
    let values = null;
    if (Array.isArray(realSeries) && realSeries.length >= 3) {
      values = realSeries.map(Number).filter(n => Number.isFinite(n) && n > 0);
    }

    if (!values || values.length < 3) {
      return `<span class="sparkline-empty" aria-hidden="true"></span>`;
    }

    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = (max - min) || 1;
    const pad = 5;
    const chartH = height - pad * 2;
    const chartW = width - pad * 2;

    const coords = values.map((val, idx) => {
      const x = pad + (idx / Math.max(1, values.length - 1)) * chartW;
      const y = pad + chartH - ((val - min) / range) * chartH;
      return [x, y];
    });

    const pathD = coords.reduce((acc, pt, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${pt[0].toFixed(1)},${pt[1].toFixed(1)}`, '');
    const areaD = `${pathD} L ${coords[coords.length - 1][0].toFixed(1)},${height - 1} L ${coords[0][0].toFixed(1)},${height - 1} Z`;

    const strokeColor = isPositive ? '#2ebd85' : '#f6465d';
    const gradId = `spark_${symbol.replace(/[^a-zA-Z0-9]/g, '')}_${isPositive ? 'pos' : 'neg'}`;

    return `
      <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" class="trinity-sparkline-svg" preserveAspectRatio="none" aria-label="7-Day ${symbol} Sparkline">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        <path d="${areaD}" fill="url(#${gradId})" />
        <path d="${pathD}" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="${coords[coords.length - 1][0].toFixed(1)}" cy="${coords[coords.length - 1][1].toFixed(1)}" r="2.5" fill="${strokeColor}" />
      </svg>
    `;
  }

  /**
   * Deterministic fallback series generator (used only if direct caller requests synthetic series)
   */
  generateTimeSeries(basePrice, symbol, timeframe = '1M') {
    const numericBase = parseFloat(String(basePrice).replace(/[^0-9.-]+/g, '')) || 100;
    const isCrypto = symbol.includes('BTC') || symbol.includes('ETH') || symbol.includes('SOL') || symbol.includes('BNB') || symbol.includes('XRP');
    const volatility = isCrypto ? 0.032 : 0.012;

    let points = 50;
    let timeIntervalMs = 24 * 60 * 60 * 1000;
    let formatType = 'date';

    switch (timeframe) {
      case '1H':
        points = 60;
        timeIntervalMs = 60 * 1000;
        formatType = 'time';
        break;
      case '24H':
      case '1D':
        points = 60;
        timeIntervalMs = 15 * 60 * 1000;
        formatType = 'time';
        break;
      case '7D':
      case '1W':
        points = 56;
        timeIntervalMs = 3 * 60 * 60 * 1000;
        formatType = 'date';
        break;
      case '1Y':
        points = 52;
        timeIntervalMs = 7 * 24 * 60 * 60 * 1000;
        formatType = 'month';
        break;
      case 'ALL':
      case '5Y':
        points = 60;
        timeIntervalMs = 30 * 24 * 60 * 60 * 1000;
        formatType = 'year';
        break;
      default:
        points = 45;
    }

    const now = Date.now();
    let seed = 0;
    for (let i = 0; i < symbol.length; i++) {
      seed += symbol.charCodeAt(i) * (i + 1);
    }
    const pseudoRandom = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };

    let current = numericBase;
    const rawWalk = [current];
    for (let i = 1; i < points; i++) {
      const step = (pseudoRandom() - 0.48) * volatility * current;
      current = Math.max(current * 0.4, current + step);
      rawWalk.unshift(current);
    }

    const scaleFactor = numericBase / rawWalk[rawWalk.length - 1];
    const series = [];

    for (let i = 0; i < points; i++) {
      const timestamp = new Date(now - (points - 1 - i) * timeIntervalMs);
      const close = rawWalk[i] * scaleFactor;
      const prevClose = i > 0 ? series[i - 1].close : close * (1 - (pseudoRandom() - 0.5) * volatility);
      const open = prevClose;
      const spread = Math.abs(close - open) + (close * volatility * 0.5);
      const high = Math.max(open, close) + pseudoRandom() * spread;
      const low = Math.min(open, close) - pseudoRandom() * spread;
      const volume = (pseudoRandom() * 0.8 + 0.2) * (numericBase * 10000);

      series.push({
        time: timestamp,
        open,
        high,
        low,
        close,
        price: close,
        volume,
        formatType
      });
    }

    this.calculateSMA(series, 10, 'sma10');
    this.calculateSMA(series, 20, 'sma20');
    this.calculateRSI(series, 14);
    return series;
  }

  calculateSMA(series, period, key) {
    for (let i = 0; i < series.length; i++) {
      if (i < period - 1) {
        series[i][key] = null;
      } else {
        let sum = 0;
        for (let j = i - period + 1; j <= i; j++) {
          sum += series[j].close;
        }
        series[i][key] = sum / period;
      }
    }
  }

  calculateRSI(series, period = 14) {
    let gains = 0;
    let losses = 0;

    for (let i = 1; i <= period && i < series.length; i++) {
      const diff = series[i].close - series[i - 1].close;
      if (diff >= 0) gains += diff;
      else losses += Math.abs(diff);
    }

    let avgGain = gains / period;
    let avgLoss = losses / period;

    for (let i = 0; i < series.length; i++) {
      if (i < period) {
        series[i].rsi = 50;
      } else {
        const diff = series[i].close - series[i - 1].close;
        const gain = diff >= 0 ? diff : 0;
        const loss = diff < 0 ? Math.abs(diff) : 0;

        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;

        if (avgLoss === 0) {
          series[i].rsi = 100;
        } else {
          const rs = avgGain / avgLoss;
          series[i].rsi = 100 - (100 / (1 + rs));
        }
      }
    }
  }

  destroy() {
    if (this._resizeObserver) {
      try { this._resizeObserver.disconnect(); } catch { }
      this._resizeObserver = null;
    }
    this._pinnedBar = null;
    if (this.tvRsiChart) {
      try { this.tvRsiChart.remove(); } catch { }
      this.tvRsiChart = null;
    }
    if (this.tvChart) {
      try { this.tvChart.remove(); } catch { }
      this.tvChart = null;
    }
    this.tvSeriesMap = {};
  }

  setTheme(theme) {
    this.theme = theme === 'dark' ? 'dark' : 'light';
    this.drawChart();
  }

  draw() {
    try {
      const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('trinity_theme') : null;
      if (stored === 'dark' || stored === 'light') {
        this.theme = stored;
      }
    } catch {}
    this.drawChart();
  }

  mount(containerId, asset, initialTimeframe = '1M') {
    this.container = typeof containerId === 'string' ? document.getElementById(containerId) : containerId;
    if (!this.container) return;

    this.destroy();
    this.activeTimeframe = initialTimeframe;
    this.currentAsset = asset;
    try {
      this.theme = localStorage.getItem('trinity_theme') || this.theme || 'light';
    } catch {}

    this.renderContainerStructure();
    this.updateChart();

    if (!this.resizeHandler && typeof window !== 'undefined') {
      this.resizeHandler = () => this._resizeActiveChart();
      window.addEventListener('resize', this.resizeHandler);
    }
  }

  _resizeActiveChart() {
    if (this.tvChart && this.tvMainPaneEl) {
      const w = this.tvHostEl?.clientWidth || this.tvMainPaneEl.clientWidth;
      const mainH = this.tvMainPaneEl.clientHeight;
      if (w > 40 && mainH > 40) {
        this.tvChart.applyOptions({ width: w, height: mainH });
      }
      if (this.tvRsiChart && this.tvRsiPaneEl && this.tvRsiPaneEl.style.display !== 'none') {
        const rsiH = this.tvRsiPaneEl.clientHeight;
        if (w > 40 && rsiH > 30) {
          this.tvRsiChart.applyOptions({ width: w, height: rsiH });
        }
      }
    } else if (this.canvas && this.currentData?.length) {
      this._drawFallbackCanvas();
    }
  }

  renderContainerStructure() {
    this.container.innerHTML = `
      <div class="chart-wrapper-inner">
        <div class="chart-control-bar">
          <div class="timeframe-selector">
            <button class="tf-btn ${this.activeTimeframe === '24H' || this.activeTimeframe === '1D' ? 'active' : ''}" data-tf="24H">24H</button>
            <button class="tf-btn ${this.activeTimeframe === '7D' || this.activeTimeframe === '1W' ? 'active' : ''}" data-tf="7D">7D</button>
            <button class="tf-btn ${this.activeTimeframe === '1M' ? 'active' : ''}" data-tf="1M">1M</button>
            <button class="tf-btn ${this.activeTimeframe === '1Y' ? 'active' : ''}" data-tf="1Y">1Y</button>
            <button class="tf-btn ${this.activeTimeframe === 'ALL' || this.activeTimeframe === '5Y' ? 'active' : ''}" data-tf="ALL">ALL</button>
          </div>

          <div class="chart-mode-selector">
            <button class="mode-btn ${this.chartMode === 'candlestick' ? 'active' : ''}" data-mode="candlestick" title="Candlestick OHLC"><span class="tv-lbl-full">🕯️ Candles</span><span class="tv-lbl-short">Candles</span></button>
            <button class="mode-btn ${this.chartMode === 'line' ? 'active' : ''}" data-mode="line" title="Smooth Area Line"><span class="tv-lbl-full">📈 Line</span><span class="tv-lbl-short">Line</span></button>
            <button class="indicator-btn ${this.showSMA ? 'active' : ''}" id="toggleSMABtn"><span class="tv-lbl-full">SMA (10/20)</span><span class="tv-lbl-short">SMA</span></button>
            <button class="indicator-btn ${this.showVolume ? 'active' : ''}" id="toggleVolBtn"><span class="tv-lbl-full">Volume</span><span class="tv-lbl-short">Vol</span></button>
            <button class="indicator-btn ${this.showRSI ? 'active' : ''}" id="toggleRSIBtn"><span class="tv-lbl-full">RSI (14)</span><span class="tv-lbl-short">RSI</span></button>
          </div>
        </div>
        <div class="tv-ohlc-legend" id="trinityTvLegend" style="display: none;"></div>
        <div class="canvas-container chart-canvas-box">
          <div class="tv-chart-host" id="trinityTvChartHost">
            <div class="tv-main-pane" id="trinityTvMainPane"></div>
            <div class="tv-rsi-pane" id="trinityTvRsiPane" style="display: none;">
              <span class="tv-rsi-pane-label">RSI (14)</span>
            </div>
          </div>
          <div class="tv-chart-status" id="trinityTvStatus" style="display: none;"></div>
          <canvas id="trinityChartCanvas" style="display: none; cursor: crosshair;"></canvas>
          <div class="chart-tooltip" id="chartTooltip" style="display: none; position: absolute; pointer-events: none; z-index: 20;"></div>
        </div>
      </div>
    `;

    this.tvHostEl = this.container.querySelector('#trinityTvChartHost');
    this.tvMainPaneEl = this.container.querySelector('#trinityTvMainPane');
    this.tvRsiPaneEl = this.container.querySelector('#trinityTvRsiPane');
    this.tvLegendEl = this.container.querySelector('#trinityTvLegend');
    this.tvStatusEl = this.container.querySelector('#trinityTvStatus');
    this.canvas = this.container.querySelector('#trinityChartCanvas');
    this.ctx = this.canvas?.getContext('2d') || null;
    this.tooltipEl = this.container.querySelector('#chartTooltip');

    if (typeof ResizeObserver !== 'undefined' && this.tvHostEl?.parentElement) {
      this._resizeObserver = new ResizeObserver(() => this._resizeActiveChart());
      this._resizeObserver.observe(this.tvHostEl.parentElement);
    }

    this.container.querySelectorAll('.tf-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget;
        this.container.querySelectorAll('.tf-btn').forEach(b => b.classList.remove('active'));
        target.classList.add('active');
        this.activeTimeframe = target.getAttribute('data-tf');
        this.updateChart();
      });
    });

    this.container.querySelectorAll('.mode-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget;
        this.container.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
        target.classList.add('active');
        this.chartMode = target.getAttribute('data-mode');
        this.drawChart();
      });
    });

    const smaBtn = this.container.querySelector('#toggleSMABtn');
    if (smaBtn) {
      smaBtn.addEventListener('click', () => {
        this.showSMA = !this.showSMA;
        smaBtn.classList.toggle('active', this.showSMA);
        this.drawChart();
      });
    }

    const volBtn = this.container.querySelector('#toggleVolBtn');
    if (volBtn) {
      volBtn.addEventListener('click', () => {
        this.showVolume = !this.showVolume;
        volBtn.classList.toggle('active', this.showVolume);
        this.drawChart();
      });
    }

    const rsiBtn = this.container.querySelector('#toggleRSIBtn');
    if (rsiBtn) {
      rsiBtn.addEventListener('click', () => {
        this.showRSI = !this.showRSI;
        rsiBtn.classList.toggle('active', this.showRSI);
        this.drawChart();
      });
    }

    if (this.canvas) {
      this.canvas.addEventListener('mousemove', (e) => this.handleCanvasMouseMove(e));
      this.canvas.addEventListener('mouseleave', () => this.handleCanvasMouseLeave());
    }
  }

  _getPriceSpec(candles = []) {
    const sym = String(this.currentAsset?.symbol || '').toUpperCase();
    const isPointUnit = ['SENSEX', 'NIFTY50', 'SP500', 'NASDAQ', 'DOW', 'DXY'].includes(sym);
    const isPctUnit = ['US10Y', 'IN10Y'].includes(sym);
    const isInrUnit = !isPointUnit && !isPctUnit && (sym.includes('INR') || sym.endsWith('.NS') || sym.endsWith('.BO') || this.currentAsset?.category === 'India');
    const unitPrefix = isPointUnit || isPctUnit ? '' : (isInrUnit ? '₹' : '$');
    const unitSuffix = isPctUnit ? '%' : '';

    const samplePrice = candles.length ? candles[candles.length - 1].close : (parseFloat(String(this.currentAsset?.rawPrice || this.currentAsset?.value || '100').replace(/[^0-9.-]/g, '')) || 100);
    let precision = 2;
    let minMove = 0.01;
    if (samplePrice > 0 && samplePrice < 0.01) {
      precision = 6;
      minMove = 0.000001;
    } else if (samplePrice > 0 && samplePrice < 1) {
      precision = 4;
      minMove = 0.0001;
    }

    const formatNum = (n) => {
      if (!Number.isFinite(n)) return '--';
      if (isInrUnit) {
        return n.toLocaleString('en-IN', { minimumFractionDigits: precision, maximumFractionDigits: precision });
      }
      if (n >= 1000) {
        return n.toLocaleString('en-US', { minimumFractionDigits: precision, maximumFractionDigits: precision });
      }
      return n.toFixed(precision);
    };

    const formatPrice = (n) => `${unitPrefix}${formatNum(n)}${unitSuffix}`;
    return { precision, minMove, unitPrefix, unitSuffix, formatNum, formatPrice };
  }

  _setStatus(message) {
    if (this.tvStatusEl) {
      this.tvStatusEl.textContent = message;
      this.tvStatusEl.style.display = message ? 'flex' : 'none';
    }
    if (this.tvLegendEl && message) {
      this.tvLegendEl.style.display = 'none';
    }
    this._pinnedBar = null;
    if (this.tvRsiChart) {
      try { this.tvRsiChart.remove(); } catch { }
      this.tvRsiChart = null;
    }
    if (this.tvChart) {
      try { this.tvChart.remove(); } catch { }
      this.tvChart = null;
    }
    if (this.canvas && !this.tvHostEl) {
      this._drawCanvasStatus(message);
    }
  }

  _updateLegend(bar, spec, isPinned = false) {
    if (!this.tvLegendEl || !bar) return;
    const isBull = bar.close >= bar.open;
    const chgPct = bar.open ? ((bar.close - bar.open) / bar.open) * 100 : 0;
    const color = isBull ? '#22c55e' : '#fb7185';
    const sign = chgPct >= 0 ? '+' : '';
    const sma10Txt = Number.isFinite(bar.sma10) ? `<span><i style="color:#3b82f6;">SMA10</i> ${spec.formatNum(bar.sma10)}</span>` : '';
    const sma20Txt = Number.isFinite(bar.sma20) ? `<span><i style="color:#f59e0b;">SMA20</i> ${spec.formatNum(bar.sma20)}</span>` : '';
    const rsiTxt = this.showRSI && Number.isFinite(bar.rsi) ? `<span><i style="color:#8b5cf6;">RSI</i> ${bar.rsi.toFixed(1)}</span>` : '';
    const dtMs = Number(bar.timeSec) ? Number(bar.timeSec) * 1000 : (bar.time ? new Date(bar.time).getTime() : 0);
    const dtObj = dtMs ? new Date(dtMs) : null;
    const dtLabel = dtObj && !isNaN(dtObj.getTime())
      ? (['1H', '24H', '1D', '7D', '1W'].includes(String(this.activeTimeframe || '').toUpperCase())
        ? dtObj.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        : dtObj.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }))
      : '';
    const pinHtml = isPinned
      ? `<span class="tv-leg-pinned"><span>${dtLabel || 'PINNED'}</span><button type="button" class="tv-leg-unpin" title="Unpin back to live price">&times;</button></span>`
      : (dtLabel ? `<span style="color:var(--text-muted);font-size:0.68rem;">${dtLabel}</span>` : '');

    this.tvLegendEl.style.display = 'flex';
    this.tvLegendEl.innerHTML = `
      <span class="tv-leg-ohlc">
        ${pinHtml}
        <span><em>O</em> ${spec.formatNum(bar.open)}</span>
        <span><em>H</em> ${spec.formatNum(bar.high)}</span>
        <span><em>L</em> ${spec.formatNum(bar.low)}</span>
        <span style="color:${color};font-weight:700;"><em>C</em> ${spec.formatNum(bar.close)} (${sign}${chgPct.toFixed(2)}%)</span>
      </span>
      ${(sma10Txt || sma20Txt || rsiTxt) ? `<span class="tv-leg-ind">${sma10Txt}${sma20Txt}${rsiTxt}</span>` : ''}
    `;

    if (isPinned) {
      const unpinBtn = this.tvLegendEl.querySelector('.tv-leg-unpin');
      if (unpinBtn) {
        unpinBtn.onclick = (ev) => {
          ev.stopPropagation();
          this._pinnedBar = null;
          const latest = this.currentData?.[this.currentData.length - 1];
          try { this.tvChart?.clearCrosshairPosition(); } catch { }
          try { this.tvRsiChart?.clearCrosshairPosition(); } catch { }
          if (latest) this._updateLegend(latest, spec, false);
        };
      }
    }
  }

  _applyLiveCandles(candles, targetSymbol, targetTf) {
    if (!Array.isArray(candles) || candles.length < 5) return false;
    if (!this.currentAsset || this.currentAsset.symbol !== targetSymbol || this.activeTimeframe !== targetTf) return false;

    // Sort chronologically & deduplicate timestamps (required by TradingView Lightweight Charts)
    const dedup = new Map();
    for (const c of candles) {
      const tMs = c.time instanceof Date ? c.time.getTime() : Number(new Date(c.time).getTime());
      const close = Number(c.close);
      if (!Number.isFinite(tMs) || !Number.isFinite(close) || close <= 0) continue;
      const tSec = Math.floor(tMs / 1000);
      const open = Number.isFinite(Number(c.open)) ? Number(c.open) : close;
      const high = Number.isFinite(Number(c.high)) ? Number(c.high) : Math.max(open, close);
      const low = Number.isFinite(Number(c.low)) ? Number(c.low) : Math.min(open, close);
      const vol = Number.isFinite(Number(c.volume)) ? Number(c.volume) : 0;
      dedup.set(tSec, {
        ...c,
        timeSec: tSec,
        time: new Date(tSec * 1000),
        open,
        high: Math.max(high, open, close),
        low: Math.min(low, open, close),
        close,
        volume: Math.max(0, vol)
      });
    }

    const normalized = Array.from(dedup.values()).sort((a, b) => a.timeSec - b.timeSec);
    if (normalized.length < 5) return false;

    this.calculateSMA(normalized, 10, 'sma10');
    this.calculateSMA(normalized, 20, 'sma20');
    this.calculateRSI(normalized, 14);
    this.currentData = normalized;
    this.drawChart();
    return true;
  }

  _resolveCoinGeckoId() {
    if (this.currentAsset?.coingeckoId) return this.currentAsset.coingeckoId;
    const ms = typeof window !== 'undefined' ? window.trinityApp?.marketService : null;
    if (!ms?.data) return '';
    const raw = String(this.currentAsset?.symbol || '').toUpperCase().trim();
    const withUsd = raw.includes('-') ? raw : `${raw}-USD`;
    const match = ms.data.find(m => m.symbol === raw || m.symbol === withUsd);
    return match?.coingeckoId || '';
  }

  updateChart() {
    if (!this.currentAsset) return;
    const targetSymbol = this.currentAsset.symbol || 'ASSET';
    const targetTf = this.activeTimeframe;
    const cacheKey = `${targetSymbol}:${targetTf}`;
    const reqId = (this._chartReqSeq = (this._chartReqSeq || 0) + 1);

    // Preload TradingView Lightweight Charts in parallel with data fetch
    const libPromise = loadLightweightChartsLib();

    const cached = this._liveCandleCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < 60_000) {
      libPromise.then(() => {
        if (reqId === this._chartReqSeq) {
          this._applyLiveCandles(cached.candles, targetSymbol, targetTf);
        }
      });
      return;
    }

    this.currentData = [];
    this._setStatus(`Loading TradingView chart for ${targetSymbol} (${targetTf})...`);

    const cgId = this._resolveCoinGeckoId();
    const ms = typeof window !== 'undefined' ? window.trinityApp?.marketService : null;

    Promise.all([
      libPromise,
      fetch(`/api/chart?symbol=${encodeURIComponent(targetSymbol)}&tf=${encodeURIComponent(targetTf)}`)
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null)
    ])
      .then(([, res]) => {
        if (reqId !== this._chartReqSeq) return true;
        if (res && Array.isArray(res.candles) && res.candles.length >= 5) {
          this._liveCandleCache.set(cacheKey, { ts: Date.now(), candles: res.candles });
          this._applyLiveCandles(res.candles, targetSymbol, targetTf);
          return true;
        }
        return false;
      })
      .then((applied) => {
        if (reqId !== this._chartReqSeq || applied) return;
        if (cgId && ms && typeof ms.fetchCoinMarketChart === 'function') {
          return ms.fetchCoinMarketChart(cgId, targetTf).then((liveSeries) => {
            if (reqId !== this._chartReqSeq) return;
            if (liveSeries && liveSeries.length >= 5) {
              this._liveCandleCache.set(cacheKey, { ts: Date.now(), candles: liveSeries });
              this._applyLiveCandles(liveSeries, targetSymbol, targetTf);
            } else {
              this._setStatus(`Live OHLC data temporarily unavailable for ${targetSymbol} (${targetTf})`);
            }
          });
        }
        this._setStatus(`Live OHLC data temporarily unavailable for ${targetSymbol} (${targetTf})`);
      })
      .catch(() => {
        if (reqId === this._chartReqSeq) {
          this._setStatus(`Live OHLC data temporarily unavailable for ${targetSymbol} (${targetTf})`);
        }
      });
  }

  drawChart() {
    if (!this.currentData || this.currentData.length === 0) return;
    if (this.tvStatusEl) this.tvStatusEl.style.display = 'none';

    const LWC = typeof window !== 'undefined' ? window.LightweightCharts : null;
    if (LWC && typeof LWC.createChart === 'function' && this.tvHostEl) {
      if (this.canvas) this.canvas.style.display = 'none';
      if (this.tooltipEl) this.tooltipEl.style.display = 'none';
      this.tvHostEl.style.display = 'block';
      this._drawTradingViewChart(LWC);
      return;
    }

    // Fallback to HTML5 canvas renderer if Lightweight Charts CDN is unreachable
    if (this.tvHostEl) this.tvHostEl.style.display = 'none';
    if (this.canvas) {
      this.canvas.style.display = 'block';
      this._drawFallbackCanvas();
    }
  }

  _drawTradingViewChart(LWC) {
    if (!this.tvMainPaneEl) return;
    const parent = this.tvHostEl.parentElement;
    const width = Math.max(240, parent?.clientWidth || this.tvHostEl.clientWidth || 600);
    const totalHeight = Math.max(240, parent?.clientHeight || this.tvHostEl.clientHeight || 380);
    const isDark = (this.theme === 'dark');
    const tf = String(this.activeTimeframe || '1M').toUpperCase();
    const isIntraday = ['1H', '24H', '1D', '7D', '1W'].includes(tf);
    const spec = this._getPriceSpec(this.currentData);
    const hasVolume = this.showVolume && this.currentData.some(d => Number(d.volume) > 0);
    const showRsiPane = Boolean(this.showRSI && this.currentData.length >= 15 && this.tvRsiPaneEl);

    this._pinnedBar = null;
    if (this.tvRsiChart) {
      try { this.tvRsiChart.remove(); } catch { }
      this.tvRsiChart = null;
    }
    if (this.tvChart) {
      try { this.tvChart.remove(); } catch { }
      this.tvChart = null;
    }

    const rsiHeight = showRsiPane ? (width < 520 ? 84 : 96) : 0;
    const mainHeight = Math.max(160, totalHeight - rsiHeight);
    if (this.tvRsiPaneEl) {
      this.tvRsiPaneEl.style.display = showRsiPane ? 'block' : 'none';
      this.tvRsiPaneEl.style.height = showRsiPane ? `${rsiHeight}px` : '0px';
    }
    this.tvMainPaneEl.style.height = showRsiPane ? `${mainHeight}px` : '100%';

    const commonOpts = {
      width,
      layout: {
        background: { type: LWC.ColorType?.Solid ?? 'solid', color: isDark ? '#000000' : '#ffffff' },
        textColor: isDark ? '#71767b' : '#475569',
        fontFamily: '"JetBrains Mono", "Inter", monospace',
        fontSize: width < 520 ? 10 : 11,
        attributionLogo: false
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(15, 23, 42, 0.05)' },
        horzLines: { color: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.05)' }
      },
      crosshair: {
        mode: LWC.CrosshairMode?.Normal ?? 0,
        vertLine: {
          color: isDark ? 'rgba(231, 233, 234, 0.32)' : 'rgba(15, 23, 42, 0.32)',
          labelBackgroundColor: isDark ? '#16181c' : '#0f172a'
        },
        horzLine: {
          color: isDark ? 'rgba(231, 233, 234, 0.32)' : 'rgba(15, 23, 42, 0.32)',
          labelBackgroundColor: isDark ? '#16181c' : '#0f172a'
        }
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true
      }
    };

    const chart = LWC.createChart(this.tvMainPaneEl, {
      ...commonOpts,
      height: mainHeight,
      rightPriceScale: {
        borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)',
        minimumWidth: width < 520 ? 64 : 76,
        scaleMargins: {
          top: 0.08,
          bottom: hasVolume ? 0.22 : 0.08
        }
      },
      timeScale: {
        visible: !showRsiPane,
        borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)',
        timeVisible: isIntraday,
        secondsVisible: false,
        rightOffset: 2,
        minBarSpacing: 3
      }
    });

    this.tvChart = chart;
    this._barLookup = new Map(this.currentData.map(d => [d.timeSec, d]));

    const priceFormat = {
      type: 'custom',
      minMove: spec.minMove,
      formatter: spec.formatPrice
    };
    let mainSeries = null;

    if (this.chartMode === 'candlestick') {
      mainSeries = chart.addCandlestickSeries({
        upColor: '#10b981',
        downColor: '#ef4444',
        borderVisible: false,
        wickUpColor: '#10b981',
        wickDownColor: '#ef4444',
        priceFormat
      });
      mainSeries.setData(this.currentData.map(d => ({
        time: d.timeSec,
        open: d.open,
        high: d.high,
        low: d.low,
        close: d.close
      })));
    } else {
      mainSeries = chart.addAreaSeries({
        lineColor: '#1d9bf0',
        topColor: 'rgba(29, 155, 240, 0.22)',
        bottomColor: 'rgba(29, 155, 240, 0.00)',
        lineWidth: 2,
        priceFormat
      });
      mainSeries.setData(this.currentData.map(d => ({
        time: d.timeSec,
        value: d.close
      })));
    }

    if (this.showSMA) {
      const sma10Data = this.currentData.filter(d => Number.isFinite(d.sma10)).map(d => ({ time: d.timeSec, value: d.sma10 }));
      if (sma10Data.length >= 2) {
        const sma10 = chart.addLineSeries({
          color: '#3b82f6',
          lineWidth: 1.5,
          priceFormat,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false
        });
        sma10.setData(sma10Data);
      }

      const sma20Data = this.currentData.filter(d => Number.isFinite(d.sma20)).map(d => ({ time: d.timeSec, value: d.sma20 }));
      if (sma20Data.length >= 2) {
        const sma20 = chart.addLineSeries({
          color: '#f59e0b',
          lineWidth: 1.5,
          priceFormat,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false
        });
        sma20.setData(sma20Data);
      }
    }

    if (hasVolume) {
      const volSeries = chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: 'vol',
        priceLineVisible: false,
        lastValueVisible: false
      });
      chart.priceScale('vol').applyOptions({
        scaleMargins: { top: 0.80, bottom: 0.0 }
      });
      volSeries.setData(this.currentData.map(d => ({
        time: d.timeSec,
        value: d.volume,
        color: d.close >= d.open ? 'rgba(46, 189, 133, 0.32)' : 'rgba(246, 70, 93, 0.32)'
      })));
    }

    let rsiChart = null;
    let rsiSeries = null;
    if (showRsiPane) {
      rsiChart = LWC.createChart(this.tvRsiPaneEl, {
        ...commonOpts,
        height: rsiHeight,
        rightPriceScale: {
          borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)',
          minimumWidth: width < 520 ? 64 : 76,
          scaleMargins: { top: 0.14, bottom: 0.14 }
        },
        timeScale: {
          visible: true,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)',
          timeVisible: isIntraday,
          secondsVisible: false,
          rightOffset: 2,
          minBarSpacing: 3
        }
      });
      this.tvRsiChart = rsiChart;

      rsiSeries = rsiChart.addLineSeries({
        color: '#8b5cf6',
        lineWidth: 1.5,
        priceLineVisible: false,
        lastValueVisible: true,
        priceFormat: { type: 'custom', minMove: 0.1, formatter: (v) => Number(v).toFixed(1) },
        autoscaleInfoProvider: () => ({
          priceRange: { minValue: 15, maxValue: 85 }
        })
      });
      rsiSeries.setData(this.currentData.map(d => ({
        time: d.timeSec,
        value: Number.isFinite(d.rsi) ? d.rsi : 50
      })));
      rsiSeries.createPriceLine({
        price: 70,
        color: 'rgba(239, 68, 68, 0.38)',
        lineWidth: 1,
        lineStyle: LWC.LineStyle?.Dashed ?? 2,
        axisLabelVisible: false
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: 'rgba(16, 185, 129, 0.38)',
        lineWidth: 1,
        lineStyle: LWC.LineStyle?.Dashed ?? 2,
        axisLabelVisible: false
      });
    }

    const total = this.currentData.length;
    if (tf === '1M' && total > 34) {
      const visRange = { from: total - 32, to: total + 1 };
      chart.timeScale().setVisibleLogicalRange(visRange);
      if (rsiChart) rsiChart.timeScale().setVisibleLogicalRange(visRange);
    } else {
      chart.timeScale().fitContent();
      if (rsiChart) rsiChart.timeScale().fitContent();
    }

    if (rsiChart) {
      let syncingRange = false;
      chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (syncingRange || !range) return;
        syncingRange = true;
        try { rsiChart.timeScale().setVisibleLogicalRange(range); } catch { }
        syncingRange = false;
      });
      rsiChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (syncingRange || !range) return;
        syncingRange = true;
        try { chart.timeScale().setVisibleLogicalRange(range); } catch { }
        syncingRange = false;
      });
    }

    const latestBar = this.currentData[total - 1];
    this._updateLegend(latestBar, spec, false);

    let syncingCrosshair = false;
    const applyBarSelection = (bar, pin = false) => {
      if (!bar) return;
      if (pin) {
        this._pinnedBar = (this._pinnedBar?.timeSec === bar.timeSec) ? null : bar;
      }
      const targetBar = bar || this._pinnedBar || latestBar;
      const isPinned = Boolean(this._pinnedBar && targetBar?.timeSec === this._pinnedBar.timeSec);
      this._updateLegend(targetBar, spec, isPinned);
      if (rsiChart && rsiSeries && targetBar && !syncingCrosshair) {
        syncingCrosshair = true;
        try { rsiChart.setCrosshairPosition(targetBar.rsi ?? 50, targetBar.timeSec, rsiSeries); } catch { }
        syncingCrosshair = false;
      }
      if (pin && this._pinnedBar && !syncingCrosshair) {
        syncingCrosshair = true;
        try { chart.setCrosshairPosition(this._pinnedBar.close, this._pinnedBar.timeSec, mainSeries); } catch { }
        syncingCrosshair = false;
      }
    };

    chart.subscribeCrosshairMove((param) => {
      if (!param || !param.time) {
        const fallback = this._pinnedBar || latestBar;
        this._updateLegend(fallback, spec, Boolean(this._pinnedBar));
        if (this._pinnedBar && !syncingCrosshair) {
          syncingCrosshair = true;
          try { chart.setCrosshairPosition(this._pinnedBar.close, this._pinnedBar.timeSec, mainSeries); } catch { }
          if (rsiChart && rsiSeries) {
            try { rsiChart.setCrosshairPosition(this._pinnedBar.rsi ?? 50, this._pinnedBar.timeSec, rsiSeries); } catch { }
          }
          syncingCrosshair = false;
        } else if (rsiChart && !syncingCrosshair) {
          syncingCrosshair = true;
          try { rsiChart.clearCrosshairPosition(); } catch { }
          syncingCrosshair = false;
        }
        return;
      }
      const bar = this._barLookup.get(param.time);
      this._updateLegend(bar || this._pinnedBar || latestBar, spec, Boolean(!bar && this._pinnedBar));
      if (rsiChart && rsiSeries && bar && !syncingCrosshair) {
        syncingCrosshair = true;
        try { rsiChart.setCrosshairPosition(bar.rsi ?? 50, bar.timeSec, rsiSeries); } catch { }
        syncingCrosshair = false;
      }
    });

    if (typeof chart.subscribeClick === 'function') {
      chart.subscribeClick((param) => {
        const bar = param?.time ? this._barLookup.get(param.time) : null;
        if (bar) applyBarSelection(bar, true);
      });
    }

    if (rsiChart) {
      rsiChart.subscribeCrosshairMove((param) => {
        if (!param || !param.time) {
          const fallback = this._pinnedBar || latestBar;
          this._updateLegend(fallback, spec, Boolean(this._pinnedBar));
          if (!this._pinnedBar && !syncingCrosshair) {
            syncingCrosshair = true;
            try { chart.clearCrosshairPosition(); } catch { }
            syncingCrosshair = false;
          }
          return;
        }
        const bar = this._barLookup.get(param.time);
        this._updateLegend(bar || this._pinnedBar || latestBar, spec, Boolean(!bar && this._pinnedBar));
        if (bar && !syncingCrosshair) {
          syncingCrosshair = true;
          try { chart.setCrosshairPosition(bar.close, bar.timeSec, mainSeries); } catch { }
          syncingCrosshair = false;
        }
      });

      if (typeof rsiChart.subscribeClick === 'function') {
        rsiChart.subscribeClick((param) => {
          const bar = param?.time ? this._barLookup.get(param.time) : null;
          if (bar) applyBarSelection(bar, true);
        });
      }
    }
  }

  /* ==================== Legacy Canvas Fallback Renderer ==================== */
  handleCanvasMouseMove(e) {
    if (!this.currentData || this.currentData.length === 0 || !this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const parent = this.canvas.parentElement;
    const width = parent.clientWidth;
    const margin = { top: 25, right: 75, bottom: this.showRSI ? 85 : 30, left: 15 };
    const chartW = width - margin.left - margin.right;

    const clampedX = Math.max(margin.left, Math.min(margin.left + chartW, x));
    const ratio = (clampedX - margin.left) / chartW;
    const index = Math.round(ratio * (this.currentData.length - 1));

    if (index >= 0 && index < this.currentData.length) {
      this.hoverIndex = index;
      this.hoverPos = { x, y };
      this._drawFallbackCanvas();
      this.updateTooltip(this.currentData[index], x, y, width);
    }
  }

  handleCanvasMouseLeave() {
    this.hoverIndex = null;
    this.hoverPos = null;
    if (this.tooltipEl) this.tooltipEl.style.display = 'none';
    this._drawFallbackCanvas();
  }

  updateTooltip(point, mouseX, mouseY, containerWidth) {
    if (!this.tooltipEl) return;
    const isDark = (this.theme === 'dark');
    const isBullish = point.close >= point.open;
    const changePct = ((point.close - point.open) / point.open) * 100;
    const changeSign = changePct >= 0 ? '+' : '';
    const color = isBullish ? '#2ebd85' : '#f6465d';
    const spec = this._getPriceSpec(this.currentData);

    const dObj = point.time instanceof Date ? point.time : new Date(point.time);
    let dateStr = point.label || dObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    if (point.formatType === 'time') {
      dateStr = dObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }

    this.tooltipEl.innerHTML = `
      <div style="background: ${isDark ? '#0c0c12' : '#ffffff'}; border: 1px solid ${isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.18)'}; padding: 0.65rem 0.85rem; border-radius: 6px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; min-width: 170px;">
        <div style="color: var(--text-muted); font-size: 0.65rem; margin-bottom: 0.35rem; display: flex; justify-content: space-between;">
          <span>${dateStr}</span>
          <span style="color: ${color}; font-weight: 700;">${changeSign}${changePct.toFixed(2)}%</span>
        </div>
        <div style="font-size: 1.05rem; font-weight: 800; color: ${color}; margin-bottom: 0.4rem;">
          ${spec.formatPrice(point.close)}
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.25rem 0.5rem; color: var(--text-secondary); font-size: 0.68rem;">
          <div><span style="color: var(--text-muted);">Open:</span> ${spec.formatNum(point.open)}</div>
          <div><span style="color: var(--text-muted);">High:</span> ${spec.formatNum(point.high)}</div>
          <div><span style="color: var(--text-muted);">Low:</span> ${spec.formatNum(point.low)}</div>
          <div><span style="color: var(--text-muted);">Vol:</span> ${(point.volume / 1000000).toFixed(1)}M</div>
          ${point.rsi ? `<div style="grid-column: 1/-1; padding-top: 0.2rem; border-top: 1px solid var(--border-subtle);"><span style="color: #8b5cf6;">RSI(14):</span> ${point.rsi.toFixed(1)}</div>` : ''}
        </div>
      </div>
    `;

    this.tooltipEl.style.display = 'block';
    const tooltipWidth = 190;
    let leftPos = mouseX + 15;
    if (leftPos + tooltipWidth > containerWidth - 20) {
      leftPos = mouseX - tooltipWidth - 15;
    }
    this.tooltipEl.style.left = `${leftPos}px`;
    this.tooltipEl.style.top = `${Math.max(10, mouseY - 60)}px`;
  }

  _drawCanvasStatus(message) {
    if (!this.canvas || !this.ctx) return;
    const parent = this.canvas.parentElement;
    const width = parent?.clientWidth || 600;
    const height = parent?.clientHeight || 320;
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    this.canvas.width = width * dpr;
    this.canvas.height = height * dpr;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.scale(dpr, dpr);

    const isDark = (this.theme === 'dark');
    this.ctx.fillStyle = isDark ? '#000000' : '#ffffff';
    this.ctx.fillRect(0, 0, width, height);

    this.ctx.fillStyle = isDark ? '#71767b' : '#64748b';
    this.ctx.font = '600 13px "JetBrains Mono", monospace';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(message, width / 2, height / 2);
    this.ctx.textAlign = 'left';
  }

  _drawFallbackCanvas() {
    if (!this.canvas || !this.ctx || !this.currentData || this.currentData.length === 0) return;

    const parent = this.canvas.parentElement;
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    const dpr = window.devicePixelRatio || 1;

    this.canvas.width = width * dpr;
    this.canvas.height = height * dpr;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.scale(dpr, dpr);

    const isDark = (this.theme === 'dark');
    const bgColor = isDark ? '#000000' : '#ffffff';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.06)';
    const textColor = '#71767b';
    const greenColor = '#00ba7c';
    const redColor = '#ef4444';
    const accentColor = isDark ? '#ffffff' : '#000000';

    this.ctx.fillStyle = bgColor;
    this.ctx.fillRect(0, 0, width, height);

    const margin = { top: 25, right: 75, bottom: this.showRSI ? 85 : 30, left: 15 };
    const chartW = width - margin.left - margin.right;
    const chartH = height - margin.top - margin.bottom;

    const highs = this.currentData.map(d => d.high);
    const lows = this.currentData.map(d => d.low);
    const minP = Math.min(...lows) * 0.995;
    const maxP = Math.max(...highs) * 1.005;

    this.ctx.strokeStyle = gridColor;
    this.ctx.lineWidth = 1;

    const gridLines = 4;
    for (let i = 0; i <= gridLines; i++) {
      const y = margin.top + (chartH / gridLines) * i;
      this.ctx.beginPath();
      this.ctx.moveTo(margin.left, y);
      this.ctx.lineTo(margin.left + chartW, y);
      this.ctx.stroke();

      const priceVal = maxP - ((maxP - minP) / gridLines) * i;
      this.ctx.fillStyle = textColor;
      this.ctx.font = '10px "JetBrains Mono", monospace';
      this.ctx.fillText(priceVal >= 1000 ? priceVal.toFixed(1) : priceVal.toFixed(2), margin.left + chartW + 8, y + 3);
    }

    const getX = (idx) => margin.left + (chartW / (this.currentData.length - 1)) * idx;
    const getY = (val) => margin.top + chartH - ((val - minP) / (maxP - minP)) * chartH;

    if (this.showVolume) {
      const maxVol = Math.max(...this.currentData.map(d => d.volume)) || 1;
      const volH = chartH * 0.22;
      const barW = Math.max(2, (chartW / this.currentData.length) * 0.6);

      this.currentData.forEach((d, i) => {
        const x = getX(i) - barW / 2;
        const vH = (d.volume / maxVol) * volH;
        const y = margin.top + chartH - vH;
        this.ctx.fillStyle = d.close >= d.open ? 'rgba(16, 185, 129, 0.22)' : 'rgba(239, 68, 68, 0.22)';
        this.ctx.fillRect(x, y, barW, vH);
      });
    }

    if (this.chartMode === 'candlestick') {
      const candleW = Math.max(3, (chartW / this.currentData.length) * 0.65);

      this.currentData.forEach((d, i) => {
        const x = getX(i);
        const openY = getY(d.open);
        const closeY = getY(d.close);
        const highY = getY(d.high);
        const lowY = getY(d.low);
        const isBullish = d.close >= d.open;
        const color = isBullish ? greenColor : redColor;

        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = 1.4;
        this.ctx.beginPath();
        this.ctx.moveTo(x, highY);
        this.ctx.lineTo(x, lowY);
        this.ctx.stroke();

        this.ctx.fillStyle = color;
        const topY = Math.min(openY, closeY);
        const bH = Math.max(2, Math.abs(closeY - openY));
        this.ctx.fillRect(x - candleW / 2, topY, candleW, bH);
      });
    } else {
      this.ctx.strokeStyle = accentColor;
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();

      this.currentData.forEach((d, i) => {
        const x = getX(i);
        const y = getY(d.close);
        if (i === 0) this.ctx.moveTo(x, y);
        else this.ctx.lineTo(x, y);
      });
      this.ctx.stroke();

      const grad = this.ctx.createLinearGradient(0, margin.top, 0, margin.top + chartH);
      grad.addColorStop(0, isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(0, 0, 0, 0.12)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      this.ctx.fillStyle = grad;
      this.ctx.lineTo(margin.left + chartW, margin.top + chartH);
      this.ctx.lineTo(margin.left, margin.top + chartH);
      this.ctx.closePath();
      this.ctx.fill();
    }

    if (this.showSMA) {
      this.drawSMALine(this.currentData, 'sma10', '#3b82f6', getX, getY);
      this.drawSMALine(this.currentData, 'sma20', '#f59e0b', getX, getY);
    }

    if (this.showRSI) {
      const rsiYTop = height - 68;
      const rsiH = 46;

      this.ctx.fillStyle = isDark ? '#0c0c11' : '#f4f4f7';
      this.ctx.fillRect(margin.left, rsiYTop, chartW, rsiH);

      this.ctx.strokeStyle = gridColor;
      this.ctx.strokeRect(margin.left, rsiYTop, chartW, rsiH);

      this.ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
      this.ctx.setLineDash([3, 3]);
      this.ctx.beginPath();
      const y70 = rsiYTop + rsiH - (70 / 100) * rsiH;
      this.ctx.moveTo(margin.left, y70);
      this.ctx.lineTo(margin.left + chartW, y70);
      this.ctx.stroke();

      this.ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
      this.ctx.beginPath();
      const y30 = rsiYTop + rsiH - (30 / 100) * rsiH;
      this.ctx.moveTo(margin.left, y30);
      this.ctx.lineTo(margin.left + chartW, y30);
      this.ctx.stroke();
      this.ctx.setLineDash([]);

      this.ctx.fillStyle = textColor;
      this.ctx.font = '9px "JetBrains Mono", monospace';
      this.ctx.fillText('RSI(14)', margin.left + 5, rsiYTop + 12);
      this.ctx.fillText('70', margin.left + chartW + 5, y70 + 3);
      this.ctx.fillText('30', margin.left + chartW + 5, y30 + 3);

      this.ctx.strokeStyle = '#8b5cf6';
      this.ctx.lineWidth = 1.5;
      this.ctx.beginPath();
      this.currentData.forEach((d, i) => {
        const x = getX(i);
        const rsiVal = d.rsi || 50;
        const rY = rsiYTop + rsiH - (rsiVal / 100) * rsiH;
        if (i === 0) this.ctx.moveTo(x, rY);
        else this.ctx.lineTo(x, rY);
      });
      this.ctx.stroke();
    }

    if (this.hoverIndex !== null && this.hoverIndex >= 0 && this.hoverIndex < this.currentData.length) {
      const activePoint = this.currentData[this.hoverIndex];
      const hX = getX(this.hoverIndex);
      const hY = getY(activePoint.close);

      this.ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.4)' : 'rgba(0, 0, 0, 0.4)';
      this.ctx.lineWidth = 1;
      this.ctx.setLineDash([4, 4]);

      this.ctx.beginPath();
      this.ctx.moveTo(hX, margin.top);
      this.ctx.lineTo(hX, margin.top + chartH);
      this.ctx.stroke();

      this.ctx.beginPath();
      this.ctx.moveTo(margin.left, hY);
      this.ctx.lineTo(margin.left + chartW, hY);
      this.ctx.stroke();
      this.ctx.setLineDash([]);

      this.ctx.fillStyle = activePoint.close >= activePoint.open ? greenColor : redColor;
      this.ctx.beginPath();
      this.ctx.arc(hX, hY, 4, 0, Math.PI * 2);
      this.ctx.fill();

      const badgeText = activePoint.close.toFixed(2);
      this.ctx.fillStyle = activePoint.close >= activePoint.open ? greenColor : redColor;
      this.ctx.fillRect(margin.left + chartW + 2, hY - 9, 68, 18);
      this.ctx.fillStyle = '#ffffff';
      this.ctx.font = 'bold 9px "JetBrains Mono", monospace';
      this.ctx.fillText(badgeText, margin.left + chartW + 6, hY + 4);
    }
  }

  drawSMALine(data, key, color, getX, getY) {
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 1.5;
    this.ctx.beginPath();
    let started = false;

    data.forEach((d, i) => {
      if (d[key] !== null && d[key] !== undefined) {
        const x = getX(i);
        const y = getY(d[key]);
        if (!started) {
          this.ctx.moveTo(x, y);
          started = true;
        } else {
          this.ctx.lineTo(x, y);
        }
      }
    });
    if (started) this.ctx.stroke();
  }
}

export const chartService = new ChartService();
