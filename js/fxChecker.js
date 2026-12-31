/**
 * TRINITY9 Global Cross-Border FX & Hidden Bank-Fee Checker UI
 * Uses TRINITY9 live telemetry FX + Open ER global fallback with full validation & A11y.
 */

import {
  FX_CURRENCY_META,
  FX_PRESETS,
  formatFxMoney,
  formatExchangeRate,
  getCrossRate,
  computeTransferCheck,
  computeCardSpendCheck,
  getRecommendedFixes,
  detectRegionalFxDefault
} from './fxCore.js';

const EXTRA_FX_CACHE_KEY = 'trinity_fx_extended_rates_v1';

function esc(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildRmScript(res) {
  if (!res || !res.valid) {
    return 'Enter a valid bank rate above to generate a message you can send to your bank.';
  }
  if (res.markupPct <= 0.25) {
    return `Good news — what you are getting (${formatFxMoney(res.actualReceive, res.toCode)}) is already within 0.25% of today's real exchange rate (${formatFxMoney(res.midMarketReceive, res.toCode)}). No need to negotiate with your bank on this one.`;
  }

  const amtTxt = formatFxMoney(res.amount, res.fromCode);
  const spotTxt = formatExchangeRate(res.midMarketRate, res.toCode);
  const recvTxt = formatFxMoney(res.actualReceive, res.toCode);
  const midRecvTxt = formatFxMoney(res.midMarketReceive, res.toCode);
  const spreadTxt = `${res.markupPct.toFixed(2)}%`;

  return `Hi [Bank Manager Name],

I am sending ${amtTxt} (${res.fromCode} to ${res.toCode}). Right now the quote works out to ${recvTxt} received, while the real exchange rate today is around 1 ${res.fromCode} = ${spotTxt} ${res.toCode} (${midRecvTxt} before bank markups) — a hidden fee gap of about ${spreadTxt}.

Before I use another service for this transfer, could you ask your FX desk for a better rate (around 0.25%–0.40% off the live rate) and waive the wire fee?

Thanks,
[Your Name]`;
}

async function fetchExtendedGlobalRates(forceRefresh = false) {
  if (!forceRefresh) {
    try {
      const raw = localStorage.getItem(EXTRA_FX_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.rates && typeof parsed.rates === 'object' && parsed.fetchedAt && (Date.now() - Number(parsed.fetchedAt) < 10 * 60 * 1000)) {
          const cleanRates = {};
          for (const [k, v] of Object.entries(parsed.rates)) {
            const num = Number(v);
            if (Number.isFinite(num) && num > 0) cleanRates[k] = num;
          }
          if (Object.keys(cleanRates).length) {
            return { rates: cleanRates, updatedUtc: parsed.updatedUtc || '', fetchedAt: parsed.fetchedAt };
          }
        }
      }
    } catch { }
  }

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      cache: 'no-store',
      signal: controller ? controller.signal : undefined
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    if (json && json.result === 'success' && json.rates && typeof json.rates === 'object') {
      const cleanRates = {};
      for (const [k, v] of Object.entries(json.rates)) {
        const num = Number(v);
        if (Number.isFinite(num) && num > 0) cleanRates[k] = num;
      }
      const payload = {
        rates: cleanRates,
        updatedUtc: json.time_last_update_utc || new Date().toUTCString(),
        fetchedAt: Date.now()
      };
      try { localStorage.setItem(EXTRA_FX_CACHE_KEY, JSON.stringify(payload)); } catch { }
      return payload;
    }
  } catch { }
  return null;
}

export function renderFxCheckerView(container, telemetry = {}, helpers = {}) {
  if (!container) return;
  const showToast = typeof helpers.showToast === 'function' ? helpers.showToast : () => {};
  const isSpaRoute = typeof window !== 'undefined' && String(window.location.hash || '').startsWith('#/');

  const coreFx = telemetry?.wealthBenchmarks?.current?.fxPerUsd || {
    USD: 1,
    INR: 93.67,
    EUR: 0.9431,
    GBP: 0.787,
    AED: 3.6725,
    SGD: 1.3018,
    AUD: 1.5444,
    CAD: 1.4418,
    JPY: 162.35
  };

  const fxPerUsd = {};
  const coreKeys = new Set();
  for (const [k, v] of Object.entries(coreFx)) {
    const num = Number(v);
    if (Number.isFinite(num) && num > 0) {
      fxPerUsd[k] = num;
      coreKeys.add(k);
    }
  }

  let telemetryUpdatedMs = telemetry?.updatedAt ? new Date(telemetry.updatedAt).getTime() : 0;
  let telemetrySourceText = telemetryUpdatedMs
    ? `Live Rates (${new Date(telemetryUpdatedMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
    : 'TRINITY9 Rate Snapshot';
  let extSourceText = '';

  let browserTz = '';
  let browserLocale = '';
  try {
    if (typeof Intl !== 'undefined') browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (typeof navigator !== 'undefined') browserLocale = navigator.language || '';
  } catch { }

  const regionalDefault = detectRegionalFxDefault(browserTz, browserLocale);
  const initSpot = getCrossRate(fxPerUsd, regionalDefault.fromCode, regionalDefault.toCode) || 1;
  const initSampleRate = initSpot * (1 + (regionalDefault.rateOffsetPct / 100));

  const state = {
    tab: 'transfer',
    fromCode: regionalDefault.fromCode,
    toCode: regionalDefault.toCode,
    amount: regionalDefault.amount,
    inputMode: 'rate',
    quotedRate: Number(initSampleRate >= 10 ? initSampleRate.toFixed(2) : initSampleRate.toFixed(4)),
    quotedReceive: Math.round(Math.max(0, regionalDefault.amount - regionalDefault.upfrontFee) * initSampleRate),
    upfrontFee: regionalDefault.upfrontFee,
    cardSpend: regionalDefault.cardSpend,
    cardCurrency: regionalDefault.cardCurrency,
    cardFeePct: 3.5,
    cardCadence: 'monthly'
  };

  function getAvailableCurrencyCodes() {
    return Object.keys(FX_CURRENCY_META).filter(code => Number.isFinite(Number(fxPerUsd[code])) && Number(fxPerUsd[code]) > 0);
  }

  function renderCurrencyOptions(selected, excludedCode = null) {
    return getAvailableCurrencyCodes()
      .filter(code => code !== excludedCode)
      .map(code => {
        const meta = FX_CURRENCY_META[code];
        const tag = !coreKeys.has(code) ? ' (Global ER)' : '';
        return `<option value="${esc(code)}" ${code === selected ? 'selected' : ''}>${esc(code)} — ${esc(meta.name)}${tag}</option>`;
      })
      .join('');
  }

  function isTelemetryStale() {
    return !telemetryUpdatedMs || (Date.now() - telemetryUpdatedMs > 60 * 60 * 1000);
  }

  container.innerHTML = `
    <div class="fx-lab-wrap">
      <div class="section-head" style="margin-bottom:0.25rem;">
        <div>
          <div class="wealth-kicker">TRINITY9 HIDDEN BANK-FEE CHECKER &bull; REAL EXCHANGE RATES</div>
          <h1 class="section-title" style="margin-top:0.25rem;">Did Your Bank Overcharge Your Exchange Rate?</h1>
          <p class="section-subtitle">Banks and money apps rarely say &ldquo;we're charging you 3.5%.&rdquo; They hide that cut inside a lower exchange rate. Enter what they offered you below to see the real cost—and how to keep more of your money.</p>
        </div>
        <div class="wealth-head-actions">
          <div class="wealth-fx-badge ${isTelemetryStale() ? 'fx-stale-badge' : ''}" id="fxSpotLiveBadge">${isTelemetryStale() ? 'Delayed' : 'Live'} &bull; ${esc(telemetrySourceText)}</div>
          <button type="button" class="btn-scrape-now" id="fxRefreshRatesBtn" title="Refresh live exchange rates">Refresh Rates</button>
          <a href="${isSpaRoute ? '#/wealth' : '/wealth.html'}" class="btn-scrape-now">Real Wealth Check &rarr;</a>
        </div>
      </div>

      <div class="wealth-mode-bar" role="tablist" aria-label="FX Checker Tool Mode">
        <button type="button" class="wealth-mode-btn active" id="fxTabTransferBtn" data-fx-tab="transfer" role="tab" aria-selected="true" aria-controls="fxTransferPanel" tabindex="0">
          <span class="wealth-mode-title">Sending / Receiving Money</span>
          <span class="wealth-mode-desc">Check bank wires, PayPal, or client payouts</span>
        </button>
        <button type="button" class="wealth-mode-btn" id="fxTabCardBtn" data-fx-tab="card" role="tab" aria-selected="false" aria-controls="fxCardPanel" tabindex="-1">
          <span class="wealth-mode-title">Card &amp; Travel Fees</span>
          <span class="wealth-mode-desc">See yearly hidden fees on foreign card spending</span>
        </button>
      </div>

      <!-- TAB 1: Transfer / Invoice Quote Check -->
      <section id="fxTransferPanel" role="tabpanel" aria-labelledby="fxTabTransferBtn">
        <div class="wealth-panel">
          <div class="wealth-presets-row" aria-label="Quick Transfer Examples">
            <span class="fx-preset-label">Quick examples:</span>
            ${FX_PRESETS.map((p, idx) => `<button type="button" class="wealth-preset-chip" data-preset-idx="${idx}">${esc(p.label)}</button>`).join('')}
          </div>

          <div class="fx-input-grid">
            <div class="wealth-field">
              <label for="fxSendAmount">Amount You Send / Invoice</label>
              <input type="number" id="fxSendAmount" min="1" step="any" value="${state.amount}">
            </div>

            <div class="wealth-field">
              <label for="fxFromSelect">From Currency</label>
              <select id="fxFromSelect">${renderCurrencyOptions(state.fromCode, state.toCode)}</select>
            </div>

            <div class="fx-swap-wrap">
              <button type="button" id="fxSwapBtn" class="fx-swap-btn" title="Swap currencies" aria-label="Swap From and To currencies">&#8644;</button>
            </div>

            <div class="wealth-field">
              <label for="fxToSelect">To Currency</label>
              <select id="fxToSelect">${renderCurrencyOptions(state.toCode, state.fromCode)}</select>
            </div>
          </div>

          <div class="fx-corridor-spot-strip" id="fxCorridorSpotStrip"></div>

          <div class="fx-quote-mode-row">
            <div class="fx-quote-toggle-group" role="group" aria-label="How do you want to enter your quote?">
              <button type="button" class="fx-tab-btn active" data-quote-mode="rate" aria-pressed="true">I know the rate they offered</button>
              <button type="button" class="fx-tab-btn" data-quote-mode="receive" aria-pressed="false">I know how much lands in the account</button>
            </div>
          </div>

          <div class="fx-quote-inputs" id="fxRateModeGroup">
            <div class="wealth-field">
              <label for="fxQuotedRate" id="fxQuotedRateLabel">Rate Offered by Bank / App (1 ${esc(state.fromCode)} in ${esc(state.toCode)})</label>
              <input type="number" id="fxQuotedRate" min="0.0001" step="any" value="${state.quotedRate}">
            </div>
            <div class="wealth-field">
              <label for="fxUpfrontFee" id="fxUpfrontFeeLabel">Extra Transfer / Wire Fee (${esc(state.fromCode)})</label>
              <input type="number" id="fxUpfrontFee" min="0" step="any" value="${state.upfrontFee}">
            </div>
          </div>

          <div class="fx-quote-inputs hidden" id="fxReceiveModeGroup">
            <div class="wealth-field">
              <label for="fxQuotedReceive" id="fxQuotedReceiveLabel">Final Amount Received After All Fees (${esc(state.toCode)})</label>
              <input type="number" id="fxQuotedReceive" min="0" step="any" value="${state.quotedReceive}">
            </div>
            <div class="wealth-field">
              <span>How This Compares</span>
              <div class="fx-inline-hint">Compares what actually lands in the account against today's real exchange rate with $0 fees.</div>
            </div>
          </div>
        </div>

        <!-- Results Strip -->
        <div class="fx-results-grid" id="fxTransferResults" aria-live="polite"></div>
        <div class="fx-breakdown-wrap" id="fxBreakdownStrip"></div>

        <!-- Actionable Fixes (Balanced Grid — Zero Dead Empty Space) -->
        <section class="wealth-panel fx-providers-panel" style="margin-top:1rem;">
          <div class="wealth-panel-header">
            <div>
              <div class="wealth-kicker" style="margin-bottom:0.2rem;">FIX #1 &bull; CHEAPER WAYS TO SEND</div>
              <h2 class="wealth-panel-title">Lower-Fee Alternatives for This Transfer</h2>
            </div>
          </div>
          <p class="fx-helper-copy">Estimated savings for <strong><span id="fxCorridorLabel">${esc(state.fromCode)} &rarr; ${esc(state.toCode)}</span></strong> using typical public fee ranges. Always double-check the final quote before you send.</p>
          <div class="fx-provider-list" id="fxProviderList"></div>
        </section>

        <div class="fx-actions-layout">
          <section class="wealth-panel">
            <div class="wealth-panel-header">
              <div>
                <div class="wealth-kicker" style="margin-bottom:0.2rem;">FIX #2 &bull; ASK YOUR BANK</div>
                <h2 class="wealth-panel-title">Ask Your Bank Manager for a Better Rate</h2>
              </div>
              <button type="button" class="btn-scrape-now" id="fxCopyScriptBtn">Copy Message</button>
            </div>
            <p class="fx-helper-copy" id="fxRmHelperCopy">Sending more than $3,000–$5,000? Your bank manager can often lower their hidden FX cut down to ~0.3% if you ask directly. Edit the brackets and send this:</p>
            <label for="fxRmTextarea" class="sr-only">Message to Ask Your Bank for a Better Rate</label>
            <textarea id="fxRmTextarea" class="fx-script-box" rows="8" readonly></textarea>
          </section>

          <section class="wealth-panel fx-checklist-panel" aria-label="Wire Cost Checklist">
            <div class="wealth-kicker" style="margin-bottom:0.2rem;">BEFORE YOU SEND &bull; 3 QUICK CHECKS</div>
            <h2 class="wealth-panel-title" style="margin-bottom:0.65rem;">3 Hidden Traps to Watch Out For</h2>
            <ul class="fx-checklist-list">
              <li><strong>Ask about middleman bank fees ($15–$45):</strong> Regular international bank wires often pass through another bank that quietly deducts an extra cut before the money arrives.</li>
              <li><strong>Avoid sending money on weekends:</strong> When currency markets close Friday night, most banks and apps silently add an extra 0.5%–1.5% safety buffer to the rate.</li>
              <li><strong>Always pick the local currency abroad:</strong> When a card machine or ATM asks &ldquo;Pay in your home currency?&rdquo;, always say no and pick local currency—otherwise they add 4%–8% extra.</li>
            </ul>
          </section>
        </div>
      </section>

      <!-- TAB 2: Card & Travel Foreign Markup -->
      <section id="fxCardPanel" class="hidden" role="tabpanel" aria-labelledby="fxTabCardBtn">
        <div class="wealth-panel">
          <div class="fx-input-grid" style="grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));">
            <div class="wealth-field">
              <label for="fxCardSpend">Foreign Card / Software / Travel Spend</label>
              <input type="number" id="fxCardSpend" min="1" step="any" value="${state.cardSpend}">
            </div>
            <div class="wealth-field">
              <label for="fxCardCurrency">Currency You Spend In</label>
              <select id="fxCardCurrency">${renderCurrencyOptions(state.cardCurrency)}</select>
            </div>
            <div class="wealth-field">
              <label for="fxCardCadence">How Often</label>
              <select id="fxCardCadence">
                <option value="monthly" selected>Every Month (x12/yr)</option>
                <option value="yearly">Total Per Year</option>
              </select>
            </div>
            <div class="wealth-field">
              <label for="fxCardFeePct">Your Card's Foreign Fee (%)</label>
              <input type="number" id="fxCardFeePct" min="0" max="15" step="0.1" value="${state.cardFeePct}">
            </div>
          </div>
          <p class="fx-helper-copy" style="margin-top:0.75rem;">Most standard credit and debit cards silently charge a <strong>2.5% to 3.5% foreign fee</strong> every time you pay for foreign software, ads, flights, or hotels.</p>
        </div>

        <div class="fx-results-grid" id="fxCardResults" aria-live="polite"></div>

        <section class="wealth-panel" style="margin-top:1rem;">
          <h2 class="wealth-panel-title" style="margin-bottom:0.5rem;">How to Stop Paying Card Foreign Fees</h2>
          <div class="fx-provider-list">
            <div class="fx-provider-card">
              <div class="fx-provider-main">
                <div class="fx-provider-name">1. Use a Zero-Forex Card for Foreign Bills</div>
                <div class="fx-provider-desc">Move recurring USD/EUR software, ads, and travel bookings onto a 0% foreign-fee card once and save that 3.5% automatically every month.</div>
              </div>
            </div>
            <div class="fx-provider-card">
              <div class="fx-provider-main">
                <div class="fx-provider-name">2. Always Pay in Local Currency Abroad</div>
                <div class="fx-provider-desc">If a card terminal or ATM asks &ldquo;Convert to your home currency?&rdquo;, decline it — choosing local currency avoids an extra 4%–8% machine markup.</div>
              </div>
            </div>
          </div>
        </section>
      </section>

      <section class="wealth-panel" style="margin-top:1rem;">
        <div class="wealth-source-note fx-source-note">
          <div><span>Live Rate Source:</span><strong id="fxSourceAuditLabel">${esc(telemetrySourceText)}</strong></div>
          <div><span>How We Calculate:</span><strong>Hidden Cost = (What You Should Get at Real Rate) &minus; (What You Actually Get)</strong></div>
          <div><span>Note:</span><strong>Informational estimates only — always check final checkout prices before sending money</strong></div>
        </div>
      </section>
    </div>
  `;

  const fromSelect = container.querySelector('#fxFromSelect');
  const toSelect = container.querySelector('#fxToSelect');
  const sendInput = container.querySelector('#fxSendAmount');
  const quotedRateInput = container.querySelector('#fxQuotedRate');
  const upfrontFeeInput = container.querySelector('#fxUpfrontFee');
  const quotedReceiveInput = container.querySelector('#fxQuotedReceive');
  const rmTextarea = container.querySelector('#fxRmTextarea');
  const copyScriptBtn = container.querySelector('#fxCopyScriptBtn');
  const rmHelperCopy = container.querySelector('#fxRmHelperCopy');
  const providerList = container.querySelector('#fxProviderList');
  const transferResultsEl = container.querySelector('#fxTransferResults');
  const breakdownStripEl = container.querySelector('#fxBreakdownStrip');
  const spotStripEl = container.querySelector('#fxCorridorSpotStrip');
  const cardResultsEl = container.querySelector('#fxCardResults');
  const refreshBtn = container.querySelector('#fxRefreshRatesBtn');

  function syncCurrencyDropdowns() {
    fromSelect.innerHTML = renderCurrencyOptions(state.fromCode, state.toCode);
    toSelect.innerHTML = renderCurrencyOptions(state.toCode, state.fromCode);
    cardCurrEl.innerHTML = renderCurrencyOptions(state.cardCurrency);
  }

  function syncQuotedDefaultFromSpot(pctOffset = -0.035) {
    const spot = getCrossRate(fxPerUsd, state.fromCode, state.toCode);
    if (!spot) return;
    const sampleRate = spot * (1 + pctOffset);
    state.quotedRate = Number(sampleRate >= 10 ? sampleRate.toFixed(2) : sampleRate.toFixed(4));
    state.quotedReceive = Math.round(Math.max(0, state.amount - state.upfrontFee) * state.quotedRate);
    quotedRateInput.value = state.quotedRate;
    quotedReceiveInput.value = state.quotedReceive;
  }

  function updateSourceBadges() {
    const usingExtended = !coreKeys.has(state.fromCode) || !coreKeys.has(state.toCode) || (state.tab === 'card' && !coreKeys.has(state.cardCurrency));
    const badgeText = usingExtended && extSourceText
      ? `Mixed Spot (${telemetrySourceText} + ${extSourceText})`
      : `${isTelemetryStale() ? 'Delayed' : 'Live'} • ${telemetrySourceText}${extSourceText ? ' + Open ER Ready' : ''}`;
    const liveBadge = container.querySelector('#fxSpotLiveBadge');
    const auditLabel = container.querySelector('#fxSourceAuditLabel');
    if (liveBadge) liveBadge.textContent = badgeText;
    if (auditLabel) auditLabel.textContent = usingExtended && extSourceText ? `${telemetrySourceText} + ${extSourceText}` : telemetrySourceText;
  }

  function refreshTransferUi() {
    updateSourceBadges();

    const res = computeTransferCheck({
      amount: state.amount,
      fromCode: state.fromCode,
      toCode: state.toCode,
      inputMode: state.inputMode,
      quotedRate: state.quotedRate,
      quotedReceive: state.quotedReceive,
      upfrontFee: state.upfrontFee,
      fxPerUsd
    });

    container.querySelector('#fxQuotedRateLabel').textContent = `Rate Your Bank Offered (1 ${state.fromCode} in ${state.toCode})`;
    container.querySelector('#fxUpfrontFeeLabel').textContent = `Extra Transfer / Wire Fee (${state.fromCode})`;
    container.querySelector('#fxQuotedReceiveLabel').textContent = `Final Amount Received After All Fees (${state.toCode})`;
    container.querySelector('#fxCorridorLabel').innerHTML = `${esc(state.fromCode)} &rarr; ${esc(state.toCode)}`;

    const liveCross = getCrossRate(fxPerUsd, state.fromCode, state.toCode);
    const usesExt = !coreKeys.has(state.fromCode) || !coreKeys.has(state.toCode);
    spotStripEl.innerHTML = liveCross ? `
      <span>Real rate right now: <strong>1 ${esc(state.fromCode)} = ${esc(formatExchangeRate(liveCross, state.toCode))} ${esc(state.toCode)}</strong></span>
      <span>Reverse: <strong>1 ${esc(state.toCode)} = ${esc(formatExchangeRate(1 / liveCross, state.fromCode))} ${esc(state.fromCode)}</strong></span>
      ${usesExt ? '<span class="fx-cross-note">Includes Open ER global currency rate</span>' : ''}
    ` : '';

    if (!res.valid) {
      transferResultsEl.innerHTML = `<div class="wealth-metric-card"><div class="wealth-metric-label">Input Check Needed</div><div class="wealth-metric-val">--</div><div class="wealth-metric-sub">${esc(res.reason)}</div></div>`;
      breakdownStripEl.innerHTML = '';
      rmTextarea.value = buildRmScript(res);
      copyScriptBtn.disabled = true;
      providerList.innerHTML = '';
      return;
    }

    const isOverpaying = res.hiddenCostTo > 0.01;
    const lossDisplay = isOverpaying ? formatFxMoney(res.hiddenCostTo, res.toCode) : formatFxMoney(0, res.toCode);
    const annualDisplay = isOverpaying ? formatFxMoney(res.annual12xTo, res.toCode) : formatFxMoney(0, res.toCode);
    const usdEq = isOverpaying && res.hiddenCostUsd ? `(~${formatFxMoney(res.hiddenCostUsd, 'USD')} USD)` : 'No hidden loss detected';

    transferResultsEl.innerHTML = `
      <div class="wealth-metric-card fx-alert-card">
        <div class="wealth-metric-label">Hidden Bank Fee You Lose <span class="fx-tier-pill fx-tier-${esc(res.tier.id)}">${esc(res.tier.label)}</span></div>
        <div class="wealth-metric-val ${isOverpaying ? 'neg' : 'pos'}">${esc(lossDisplay)}</div>
        <div class="wealth-metric-sub">${isOverpaying ? `${res.markupPct.toFixed(2)}% lost compared to real rate ${esc(usdEq)}` : 'Offered rate matches or beats today\'s real rate'}</div>
      </div>

      <div class="wealth-metric-card">
        <div class="wealth-metric-label">Fair Value at Real Rate ($0 Fee)</div>
        <div class="wealth-metric-val">${esc(formatFxMoney(res.midMarketReceive, res.toCode))}</div>
        <div class="wealth-metric-sub">1 ${esc(res.fromCode)} = ${esc(formatExchangeRate(res.midMarketRate, res.toCode))} ${esc(res.toCode)}</div>
      </div>

      <div class="wealth-metric-card">
        <div class="wealth-metric-label">What Actually Lands in Account</div>
        <div class="wealth-metric-val">${esc(formatFxMoney(res.actualReceive, res.toCode))}</div>
        <div class="wealth-metric-sub">Real rate after all fees: ${esc(formatExchangeRate(res.effectiveRate, res.toCode))} ${esc(res.toCode)}</div>
      </div>

      <div class="wealth-metric-card">
        <div class="wealth-metric-label">If You Send Monthly (12x / Year)</div>
        <div class="wealth-metric-val ${isOverpaying ? 'neg' : ''}">${esc(annualDisplay)}</div>
        <div class="wealth-metric-sub">Total hidden cost per year (${esc(formatFxMoney(isOverpaying ? res.annual12xFrom : 0, res.fromCode))} / yr)</div>
      </div>
    `;

    // Cost attribution split bar in rate mode when paying hidden cost
    if (isOverpaying && res.inputMode === 'rate' && (res.rateSpreadTo > 0 || res.wireFeeTo > 0)) {
      const spreadPct = Math.round(res.spreadSharePct);
      const feePct = Math.max(0, 100 - spreadPct);
      breakdownStripEl.innerHTML = `
        <div class="wealth-panel fx-breakdown-card">
          <div class="fx-breakdown-head">
            <span>How the <strong>${esc(lossDisplay)}</strong> cost breaks down:</span>
            <span class="fx-breakdown-nums">
              Hidden Rate Cut: <strong>${esc(formatFxMoney(Math.max(0, res.rateSpreadTo), res.toCode))} (${spreadPct}%)</strong>
              &middot;
              Upfront Wire Fee: <strong>${esc(formatFxMoney(Math.max(0, res.wireFeeTo), res.toCode))} (${feePct}%)</strong>
            </span>
          </div>
          <div class="fx-breakdown-bar" role="img" aria-label="Hidden rate cut ${spreadPct}% versus upfront wire fee ${feePct}%">
            <div class="fx-bar-spread" style="width:${spreadPct}%"></div>
            <div class="fx-bar-fee" style="width:${feePct}%"></div>
          </div>
        </div>
      `;
    } else {
      breakdownStripEl.innerHTML = '';
    }

    const canNegotiate = res.markupPct > 0.25;
    rmTextarea.value = buildRmScript(res);
    copyScriptBtn.disabled = !canNegotiate;
    rmHelperCopy.textContent = canNegotiate
      ? 'Sending over $3,000–$5,000? Your bank manager can often lower their hidden FX cut down to ~0.3% if you ask directly. Edit the brackets and send this:'
      : 'Your quoted rate is already great compared to today\'s real exchange rate — no need to ask the bank for a better deal.';

    const fixes = getRecommendedFixes({
      fromCode: state.fromCode,
      toCode: state.toCode,
      sendUsd: res.sendUsd || 0,
      midMarketReceive: res.midMarketReceive,
      actualReceive: res.actualReceive,
      midMarketRate: res.midMarketRate
    });

    providerList.innerHTML = fixes.map(p => {
      const estPill = isOverpaying && p.estimate && p.estimate.hasGain
        ? `<span class="fx-provider-est">Est. keep ~${esc(formatFxMoney(p.estimate.gainVsBank, res.toCode))} more vs this quote</span>`
        : '';
      return `
        <div class="fx-provider-card">
          <div class="fx-provider-main">
            <div class="fx-provider-name">${esc(p.name)} <span class="fx-provider-fit">&bull; ${esc(p.fit)}</span></div>
            <div class="fx-provider-desc">${esc(p.howItSaves)}</div>
            <div class="fx-provider-meta-row">
              <span class="fx-provider-note">${esc(p.typicalFeeNote)}</span>
              ${estPill}
            </div>
          </div>
          <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" class="btn-scrape-now fx-provider-cta">Check Rate &rarr;</a>
        </div>
      `;
    }).join('');
  }

  function refreshCardUi() {
    updateSourceBadges();
    const c = computeCardSpendCheck({
      spendAmount: state.cardSpend,
      currencyCode: state.cardCurrency,
      cardFeePct: state.cardFeePct,
      spendCadence: state.cardCadence,
      fxPerUsd
    });

    if (!c.valid) {
      cardResultsEl.innerHTML = '<div class="wealth-metric-card"><div class="wealth-metric-label">Input Check Needed</div><div class="wealth-metric-val">--</div><div class="wealth-metric-sub">Enter an overseas spend amount greater than 0.</div></div>';
      return;
    }

    cardResultsEl.innerHTML = `
      <div class="wealth-metric-card fx-alert-card">
        <div class="wealth-metric-label">Hidden Card Fees Per Year</div>
        <div class="wealth-metric-val neg">${esc(formatFxMoney(c.annualFeeLoss, c.currencyCode))}</div>
        <div class="wealth-metric-sub">${c.cardFeePct.toFixed(1)}% extra fee on ${esc(formatFxMoney(c.annualSpend, c.currencyCode))}/yr${c.annualLossUsd ? ` (~${formatFxMoney(c.annualLossUsd, 'USD')})` : ''}</div>
      </div>
      <div class="wealth-metric-card">
        <div class="wealth-metric-label">Lost Every Month on Average</div>
        <div class="wealth-metric-val neg">${esc(formatFxMoney(c.monthlyFeeLoss, c.currencyCode))}</div>
        <div class="wealth-metric-sub">Saved with a 0% foreign-fee card</div>
      </div>
      <div class="wealth-metric-card">
        <div class="wealth-metric-label">Lost Over 3 Years</div>
        <div class="wealth-metric-val neg">${esc(formatFxMoney(c.annualFeeLoss * 3, c.currencyCode))}</div>
        <div class="wealth-metric-sub">Just from card markup (before taxes or ATM conversion fees)</div>
      </div>
    `;
  }

  function activateTab(tabName) {
    state.tab = tabName;
    const tabs = [...container.querySelectorAll('[data-fx-tab]')];
    tabs.forEach(b => {
      const active = b.dataset.fxTab === state.tab;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
      b.setAttribute('tabindex', active ? '0' : '-1');
    });
    container.querySelector('#fxTransferPanel').classList.toggle('hidden', state.tab !== 'transfer');
    container.querySelector('#fxCardPanel').classList.toggle('hidden', state.tab !== 'card');
    updateSourceBadges();
  }

  // Tab clicks + keyboard ArrowLeft / ArrowRight navigation
  const tabs = [...container.querySelectorAll('[data-fx-tab]')];
  tabs.forEach((btn, idx) => {
    btn.addEventListener('click', () => activateTab(btn.dataset.fxTab));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
        tabs[nextIdx].focus();
        activateTab(tabs[nextIdx].dataset.fxTab);
      }
    });
  });

  container.querySelectorAll('[data-quote-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.quoteMode;
      if (nextMode === state.inputMode) return;
      if (nextMode === 'receive') {
        const cur = computeTransferCheck({
          amount: state.amount,
          fromCode: state.fromCode,
          toCode: state.toCode,
          inputMode: 'rate',
          quotedRate: state.quotedRate,
          upfrontFee: state.upfrontFee,
          fxPerUsd
        });
        if (cur.valid) {
          state.quotedReceive = Math.round(cur.actualReceive);
          quotedReceiveInput.value = state.quotedReceive;
        }
      }
      state.inputMode = nextMode;
      container.querySelectorAll('[data-quote-mode]').forEach(b => {
        const active = b.dataset.quoteMode === state.inputMode;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      container.querySelector('#fxRateModeGroup').classList.toggle('hidden', state.inputMode !== 'rate');
      container.querySelector('#fxReceiveModeGroup').classList.toggle('hidden', state.inputMode !== 'receive');
      refreshTransferUi();
    });
  });

  container.querySelectorAll('[data-preset-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = FX_PRESETS[Number(btn.dataset.presetIdx)];
      if (!p || !fxPerUsd[p.from] || !fxPerUsd[p.to]) return;
      state.fromCode = p.from;
      state.toCode = p.to;
      state.amount = p.amount;
      state.upfrontFee = p.upfrontFee;
      syncCurrencyDropdowns();
      sendInput.value = p.amount;
      upfrontFeeInput.value = p.upfrontFee;
      syncQuotedDefaultFromSpot(p.rateOffsetPct / 100);
      refreshTransferUi();
    });
  });

  fromSelect.addEventListener('change', () => {
    const nextFrom = fromSelect.value;
    if (nextFrom === state.toCode) state.toCode = state.fromCode;
    state.fromCode = nextFrom;
    syncCurrencyDropdowns();
    syncQuotedDefaultFromSpot(-0.032);
    refreshTransferUi();
  });

  toSelect.addEventListener('change', () => {
    const nextTo = toSelect.value;
    if (nextTo === state.fromCode) state.fromCode = state.toCode;
    state.toCode = nextTo;
    syncCurrencyDropdowns();
    syncQuotedDefaultFromSpot(-0.032);
    refreshTransferUi();
  });

  container.querySelector('#fxSwapBtn').addEventListener('click', () => {
    const tmp = state.fromCode;
    state.fromCode = state.toCode;
    state.toCode = tmp;
    syncCurrencyDropdowns();
    syncQuotedDefaultFromSpot(-0.032);
    refreshTransferUi();
  });

  sendInput.addEventListener('input', () => {
    state.amount = Number(sendInput.value) || 0;
    if (state.inputMode === 'rate') {
      state.quotedReceive = Math.round(Math.max(0, state.amount - state.upfrontFee) * state.quotedRate);
      quotedReceiveInput.value = state.quotedReceive;
    }
    refreshTransferUi();
  });

  quotedRateInput.addEventListener('input', () => {
    state.quotedRate = Number(quotedRateInput.value) || 0;
    refreshTransferUi();
  });

  upfrontFeeInput.addEventListener('input', () => {
    state.upfrontFee = Math.max(0, Number(upfrontFeeInput.value) || 0);
    refreshTransferUi();
  });

  quotedReceiveInput.addEventListener('input', () => {
    state.quotedReceive = Number(quotedReceiveInput.value);
    refreshTransferUi();
  });

  copyScriptBtn.addEventListener('click', async () => {
    if (copyScriptBtn.disabled) return;
    try {
      await navigator.clipboard.writeText(rmTextarea.value);
      showToast('Copied Bank Treasury email script');
    } catch {
      rmTextarea.select();
      document.execCommand('copy');
      showToast('Copied Bank Treasury email script');
    }
  });

  const cardSpendEl = container.querySelector('#fxCardSpend');
  const cardCurrEl = container.querySelector('#fxCardCurrency');
  const cardCadEl = container.querySelector('#fxCardCadence');
  const cardFeeEl = container.querySelector('#fxCardFeePct');

  cardSpendEl.addEventListener('input', () => { state.cardSpend = Number(cardSpendEl.value) || 0; refreshCardUi(); });
  cardCurrEl.addEventListener('change', () => { state.cardCurrency = cardCurrEl.value; refreshCardUi(); });
  cardCadEl.addEventListener('change', () => { state.cardCadence = cardCadEl.value; refreshCardUi(); });
  cardFeeEl.addEventListener('input', () => { state.cardFeePct = Math.max(0, Number(cardFeeEl.value) || 0); refreshCardUi(); });

  async function loadExtendedAndRefresh(force = false) {
    if (force) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = 'Refreshing...';
      try {
        const res = await fetch('/api/telemetry?refresh=1', { cache: 'no-store' });
        if (res.ok) {
          const freshTel = await res.json();
          const freshFx = freshTel?.wealthBenchmarks?.current?.fxPerUsd;
          if (freshFx && typeof freshFx === 'object') {
            for (const [k, v] of Object.entries(freshFx)) {
              const num = Number(v);
              if (Number.isFinite(num) && num > 0) {
                fxPerUsd[k] = num;
                coreKeys.add(k);
              }
            }
            if (freshTel.updatedAt) {
              telemetryUpdatedMs = new Date(freshTel.updatedAt).getTime();
              telemetrySourceText = `TRINITY9 Spot (${new Date(telemetryUpdatedMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
            }
          }
        }
      } catch { }
    }

    const ext = await fetchExtendedGlobalRates(force);
    if (ext && ext.rates) {
      for (const code of Object.keys(FX_CURRENCY_META)) {
        const val = Number(ext.rates[code]);
        if ((!coreKeys.has(code) || force) && Number.isFinite(val) && val > 0 && !coreKeys.has(code)) {
          fxPerUsd[code] = val;
        }
      }
      extSourceText = `Open ER (${new Date(ext.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
    }

    syncCurrencyDropdowns();
    refreshTransferUi();
    refreshCardUi();

    if (force) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = 'Refresh Rates';
      showToast('Live FX spot rates refreshed');
    }
  }

  refreshBtn.addEventListener('click', () => loadExtendedAndRefresh(true));

  refreshTransferUi();
  refreshCardUi();
  loadExtendedAndRefresh(false);
}
