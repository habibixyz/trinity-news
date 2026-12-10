/**
 * TRINITY MARKETS — Live Market Data Service
 * Sources: CoinGecko (crypto), Alpha Vantage (stocks/commodities/forex), Open Exchange Rates (FX)
 * Micro-tick simulation between real API refreshes for live exchange feel.
 */

import { MARKET_DATA } from './newsData.js';
import { TOP_100_STOCKS } from './top100Stocks.js';
import { CONFIG } from './config.js';

export class MarketService {
  constructor(onUpdateCallback) {
    this.data = JSON.parse(JSON.stringify(MARKET_DATA));
    const bySymbol = new Map(this.data.map(m => [m.symbol, m]));
    for (const s of TOP_100_STOCKS) {
      const existing = bySymbol.get(s.symbol);
      if (!existing) {
        this.data.push(s);
        bySymbol.set(s.symbol, s);
      } else {
        existing.rank = s.rank;
        existing.marketCap = s.marketCap;
        existing.exchange = s.exchange;
        existing.category = 'Stocks';
      }
    }

    // Seed full 30 BSE SENSEX constituents so India & SENSEX desk + #/charts work immediately on load
    const bse30Seed = [
      ['RELIANCE', 'Reliance Industries', 'Energy & Jio', 1278.8],
      ['HDFCBANK', 'HDFC Bank Ltd', 'Private Banking', 854.0],
      ['ICICIBANK', 'ICICI Bank Ltd', 'Private Banking', 1660.0],
      ['INFY', 'Infosys Limited', 'IT Services', 1228.0],
      ['TCS', 'Tata Consultancy Services', 'IT Services', 2670.1],
      ['BHARTIARTL', 'Bharti Airtel Ltd', 'Telecom', 1620.0],
      ['SBIN', 'State Bank of India', 'PSU Banking', 780.0],
      ['LT', 'Larsen & Toubro Ltd', 'Infrastructure', 3520.0],
      ['ITC', 'ITC Limited', 'FMCG', 435.0],
      ['AXISBANK', 'Axis Bank Ltd', 'Private Banking', 1140.0],
      ['KOTAKBANK', 'Kotak Mahindra Bank', 'Private Banking', 1780.0],
      ['BAJFINANCE', 'Bajaj Finance Ltd', 'NBFC / Financials', 7100.0],
      ['M&M', 'Mahindra & Mahindra', 'Automobiles', 2890.0],
      ['SUNPHARMA', 'Sun Pharmaceutical', 'Pharmaceuticals', 1790.0],
      ['MARUTI', 'Maruti Suzuki India', 'Automobiles', 11850.0],
      ['HCLTECH', 'HCL Technologies Ltd', 'IT Services', 1740.0],
      ['TITAN', 'Titan Company Ltd', 'Consumer / Retail', 3290.0],
      ['NTPC', 'NTPC Limited', 'Power & Utilities', 365.0],
      ['HINDUNILVR', 'Hindustan Unilever Ltd', 'FMCG', 2380.0],
      ['ULTRACEMCO', 'UltraTech Cement Ltd', 'Cement & Materials', 11250.0],
      ['TATASTEEL', 'Tata Steel Ltd', 'Metals & Mining', 148.0],
      ['POWERGRID', 'Power Grid Corp India', 'Power Transmission', 315.0],
      ['ADANIPORTS', 'Adani Ports & SEZ Ltd', 'Ports & Logistics', 1240.0],
      ['BAJAJFINSV', 'Bajaj Finserv Ltd', 'Financial Services', 1720.0],
      ['ASIANPAINT', 'Asian Paints Ltd', 'Paints & Coatings', 2480.0],
      ['TECHM', 'Tech Mahindra Ltd', 'IT Services', 1640.0],
      ['NESTLEIND', 'Nestle India Ltd', 'FMCG', 2260.0],
      ['JSWSTEEL', 'JSW Steel Ltd', 'Metals & Mining', 960.0],
      ['BEL', 'Bharat Electronics Ltd', 'Defence & Aerospace', 295.0],
      ['TRENT', 'Trent Limited', 'Retail & Lifestyle', 5850.0]
    ];
    bse30Seed.forEach(([sym, name, sector, price], idx) => {
      if (!bySymbol.has(sym)) {
        const entry = {
          rank: 10 + idx,
          symbol: sym,
          name,
          category: 'India',
          value: `₹${price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          rawPrice: price,
          change1h: '0.00%',
          change: '0.00%',
          change7d: '0.00%',
          positive: true,
          volume: 'BSE / NSE',
          marketCap: sector,
          exchange: 'BSE / NSE',
          description: `${name} — ${sector} constituent tracked in S&P BSE SENSEX 30.`
        };
        this.data.push(entry);
        bySymbol.set(sym, entry);
      }
    });
    try {
      if (typeof localStorage !== 'undefined') {
        const cached = JSON.parse(localStorage.getItem('trinity_top100_crypto_cache') || 'null');
        if (cached && Array.isArray(cached.coins)) {
          this.applyCoinGeckoCoins(cached.coins);
        }
      }
    } catch {}
    this.onUpdate = onUpdateCallback;
    this.isFetching = false;
    this.lastUpdated = new Date();
    this.syncInterval = null;
    this.tickInterval = null;
    this.status = 'initializing';
    let avCalls = 0;
    try {
      if (typeof sessionStorage !== 'undefined') {
        avCalls = parseInt(sessionStorage.getItem('av_calls') || '0') || 0;
      }
    } catch {}
    this.alphaVantageCallCount = avCalls;
    this.MAX_AV_CALLS_PER_SESSION = 60;
  }

  start() {
    // First fetch immediately on start
    this.fetchLivePrices();

    // Refresh genuine real-time exchange/API quotes automatically every 45 seconds
    if (this.syncInterval) clearInterval(this.syncInterval);
    this.syncInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      this.fetchLivePrices();
    }, 45000);

    if (!this._visHandler && typeof document !== 'undefined') {
      this._visHandler = () => {
        if (!document.hidden && (Date.now() - this.lastUpdated.getTime()) >= 30000) {
          this.fetchLivePrices();
        }
      };
      document.addEventListener('visibilitychange', this._visHandler);
    }
  }

  stop() {
    if (this.syncInterval) clearInterval(this.syncInterval);
    if (this.tickInterval) clearInterval(this.tickInterval);
  }

  getMarkets() {
    return this.data;
  }

  getLastUpdatedTime() {
    return this.lastUpdated.toLocaleTimeString('en-US', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    });
  }

  async fetchLivePrices() {
    if (this.isFetching) return;
    this.isFetching = true;
    this.status = 'syncing';

    if (this.onUpdate) this.onUpdate(this.data, { isSyncing: true, lastUpdated: this.lastUpdated });

    // Run all fast real-time live sources in parallel (~2s total, non-blocking)
    await Promise.allSettled([
      this.fetchCryptoFromCoinGecko(),
      this.fetchForexFromOpenER(),
      this.fetchFromTrinityTelemetry()
    ]);

    this.lastUpdated = new Date();
    this.isFetching = false;
    this.status = 'live';

    if (this.onUpdate) {
      this.onUpdate(this.data, { isSyncing: false, lastUpdated: this.lastUpdated });
    }
  }

  applyCoinGeckoCoins(coins) {
    if (!Array.isArray(coins)) return;
    coins.forEach((coin, idx) => {
        const sym = `${String(coin.symbol || '').toUpperCase()}-USD`;
        if (!sym || sym === '-USD') return;

        const price = coin.current_price || 0;
        const change1h = coin.price_change_percentage_1h_in_currency ?? 0;
        const change24h = coin.price_change_percentage_24h ?? 0;
        const change7d = coin.price_change_percentage_7d_in_currency ?? 0;
        const high = coin.high_24h || price * 1.02;
        const low = coin.low_24h || price * 0.98;
        const fmtCirc = coin.circulating_supply
          ? `${this.formatLargeNumber(coin.circulating_supply).replace(/^\$/, '')} ${String(coin.symbol || '').toUpperCase()}`
          : 'Global';

        let target = this.data.find(m => m.symbol === sym);
        const rawSpark = coin.sparkline_in_7d && Array.isArray(coin.sparkline_in_7d.price) ? coin.sparkline_in_7d.price : null;
        let sparkline7d = null;
        if (rawSpark && rawSpark.length >= 6) {
          const step = Math.max(1, Math.floor(rawSpark.length / 24));
          sparkline7d = rawSpark.filter((_, i) => i % step === 0 || i === rawSpark.length - 1);
        }
        if (!target) {
          target = {
            symbol: sym,
            coingeckoId: coin.id || '',
            name: coin.name || sym,
            category: 'Crypto',
            exchange: 'SPOT',
            rank: coin.market_cap_rank || idx + 1,
            rawPrice: price,
            value: this.formatPrice(price, true),
            change: `${change24h >= 0 ? '+' : ''}${change24h.toFixed(2)}%`,
            change1h: `${change1h >= 0 ? '+' : ''}${change1h.toFixed(2)}%`,
            change7d: `${change7d >= 0 ? '+' : ''}${change7d.toFixed(2)}%`,
            positive: change24h >= 0,
            high24h: this.formatPrice(high, true),
            low24h: this.formatPrice(low, true),
            ath: coin.ath ? this.formatPrice(coin.ath, true) : '--',
            marketCap: this.formatLargeNumber(coin.market_cap || 0),
            volume: this.formatLargeNumber(coin.total_volume || 0),
            circulating: fmtCirc,
            sparkline7d,
            image: coin.image || '',
            dataSource: 'CoinGecko Live'
          };
          this.data.push(target);
        } else {
          if (coin.id) target.coingeckoId = coin.id;
          target.rank = coin.market_cap_rank || target.rank || idx + 1;
          target.direction = price >= target.rawPrice ? 'up' : 'down';
          target.rawPrice = price;
          target.value = this.formatPrice(price, true);
          target.change = `${change24h >= 0 ? '+' : ''}${change24h.toFixed(2)}%`;
          target.change1h = `${change1h >= 0 ? '+' : ''}${change1h.toFixed(2)}%`;
          target.change7d = `${change7d >= 0 ? '+' : ''}${change7d.toFixed(2)}%`;
          target.changeVal = coin.price_change_24h || 0;
          target.positive = change24h >= 0;
          target.high24h = this.formatPrice(high, true);
          target.low24h = this.formatPrice(low, true);
          if (coin.ath) target.ath = this.formatPrice(coin.ath, true);
          target.marketCap = this.formatLargeNumber(coin.market_cap || 0);
          target.volume = this.formatLargeNumber(coin.total_volume || 0);
          target.circulating = fmtCirc;
          if (sparkline7d) target.sparkline7d = sparkline7d;
          if (coin.image) target.image = coin.image;
          target.lastTick = Date.now();
          target.dataSource = 'CoinGecko Live';
        }
      });
  }

  /* ==================== SOURCE 1: CoinGecko Top 100 Crypto (No Key Required) ==================== */
  async fetchCryptoFromCoinGecko() {
    try {
      const url = `${CONFIG.COINGECKO_BASE}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=1h,24h,7d`;

      const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'Accept': 'application/json' } });
      if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`);
      const coins = await res.json();
      this.applyCoinGeckoCoins(coins);

      try {
        if (typeof localStorage !== 'undefined' && Array.isArray(coins) && coins.length > 0) {
          localStorage.setItem('trinity_top100_crypto_cache', JSON.stringify({ ts: Date.now(), coins }));
        }
      } catch {}

      console.log(`[TRINITY] ✅ CoinGecko Top ${coins.length} crypto prices updated`);
    } catch (e) {
      console.warn('[TRINITY] CoinGecko fetch failed, falling back to Binance:', e.message);
      await this.fetchCryptoFromBinanceFallback();
    }
  }

  async fetchCryptoFromBinanceFallback() {
    try {
      const symbols = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT', 'LINKUSDT', 'DOTUSDT', 'TONUSDT', 'TRXUSDT', 'SUIUSDT'];
      const url = `https://api.binance.com/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(symbols))}`;
      const res = await fetch(url);
      if (!res.ok) return;
      const json = await res.json();

      const map = {
        BTCUSDT: 'BTC-USD', ETHUSDT: 'ETH-USD', SOLUSDT: 'SOL-USD',
        BNBUSDT: 'BNB-USD', XRPUSDT: 'XRP-USD', DOGEUSDT: 'DOGE-USD',
        ADAUSDT: 'ADA-USD', AVAXUSDT: 'AVAX-USD', LINKUSDT: 'LINK-USD',
        DOTUSDT: 'DOT-USD', TONUSDT: 'TON-USD', TRXUSDT: 'TRX-USD',
        SUIUSDT: 'SUI-USD'
      };

      json.forEach(item => {
        const sym = map[item.symbol];
        if (!sym) return;
        const target = this.data.find(m => m.symbol === sym);
        if (!target) return;

        const price = parseFloat(item.lastPrice);
        const changePct = parseFloat(item.priceChangePercent);

        target.direction = price >= target.rawPrice ? 'up' : 'down';
        target.rawPrice = price;
        target.value = this.formatPrice(price, true);
        target.change = `${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%`;
        target.positive = changePct >= 0;
        target.high24h = this.formatPrice(parseFloat(item.highPrice), true);
        target.low24h = this.formatPrice(parseFloat(item.lowPrice), true);
        if (item.quoteVolume) target.volume = this.formatLargeNumber(parseFloat(item.quoteVolume));
        target.lastTick = Date.now();
        target.dataSource = 'Binance Live';
      });

      console.log('[TRINITY] ✅ Binance fallback crypto prices updated');
    } catch (e) {
      console.warn('[TRINITY] Binance fallback also failed:', e.message);
    }
  }

  /* ==================== SOURCE 2: Alpha Vantage Stocks & Commodities ==================== */
  async fetchStocksFromAlphaVantage() {
    // Prioritized symbols — most important first given rate limits
    const stockSymbols = [
      { avSym: 'NVDA', trinSym: 'NVDA', prefix: '$' },
      { avSym: 'AAPL', trinSym: 'AAPL', prefix: '$' },
      { avSym: 'MSFT', trinSym: 'MSFT', prefix: '$' },
      { avSym: 'SPY', trinSym: 'SP500', prefix: '', isIndex: true },   // SPY as S&P 500 proxy
      { avSym: 'QQQ', trinSym: 'NASDAQ', prefix: '', isIndex: true },  // QQQ as NASDAQ proxy
      { avSym: 'VNQ', trinSym: 'VNQ', prefix: '$' },
      { avSym: 'PLD', trinSym: 'PLD', prefix: '$' },
      { avSym: 'EQIX', trinSym: 'EQIX', prefix: '$' },
    ];

    // Space out AV calls to respect rate limits (max ~5 req/min on free tier)
    for (let i = 0; i < stockSymbols.length; i++) {
      if (this.alphaVantageCallCount >= this.MAX_AV_CALLS_PER_SESSION) {
        console.warn('[TRINITY] Alpha Vantage session limit reached — using cached/simulated data');
        break;
      }

      const item = stockSymbols[i];
      await this.fetchSingleAlphaVantageQuote(item);

      // Wait 12 seconds between calls to respect 5 req/min free tier limit
      if (i < stockSymbols.length - 1) {
        await this.sleep(12000);
      }
    }

    // Fetch Gold and Oil via Alpha Vantage commodity endpoints
    await this.fetchCommoditiesAlphaVantage();
  }

  async fetchSingleAlphaVantageQuote({ avSym, trinSym, prefix, isIndex }) {
    try {
      const url = `${CONFIG.ALPHA_VANTAGE_BASE}?function=GLOBAL_QUOTE&symbol=${avSym}&apikey=${CONFIG.ALPHA_VANTAGE_KEY}`;
      const res = await fetch(url);
      if (!res.ok) return;
      const json = await res.json();

      this.alphaVantageCallCount++;
      sessionStorage.setItem('av_calls', this.alphaVantageCallCount.toString());

      const q = json['Global Quote'];
      if (!q || !q['05. price']) {
        console.warn(`[TRINITY] Alpha Vantage: no data for ${avSym}`, json);
        return;
      }

      const price = parseFloat(q['05. price']);
      const changePct = parseFloat(q['10. change percent']?.replace('%', '') || '0');
      const changeAmt = parseFloat(q['09. change'] || '0');
      const high = parseFloat(q['03. high'] || price);
      const low = parseFloat(q['04. low'] || price);
      const volume = q['06. volume'];

      const target = this.data.find(m => m.symbol === trinSym);
      if (!target) return;

      target.direction = price >= target.rawPrice ? 'up' : 'down';
      target.rawPrice = price;
      target.value = isIndex
        ? price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : `${prefix}${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      target.change = `${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%`;
      target.changeVal = changeAmt;
      target.positive = changePct >= 0;
      target.high24h = `${prefix}${high.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      target.low24h = `${prefix}${low.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      if (volume) target.volume = this.formatLargeNumber(parseInt(volume));
      target.lastTick = Date.now();
      target.dataSource = 'Alpha Vantage Live';

      console.log(`[TRINITY] ✅ Alpha Vantage ${avSym}: ${target.value} (${target.change})`);
    } catch (e) {
      console.warn(`[TRINITY] Alpha Vantage failed for ${avSym}:`, e.message);
    }
  }

  async fetchCommoditiesAlphaVantage() {
    // Gold via Alpha Vantage GLOBAL_QUOTE on XAU (uses forex endpoint)
    try {
      if (this.alphaVantageCallCount >= this.MAX_AV_CALLS_PER_SESSION) return;

      const goldUrl = `${CONFIG.ALPHA_VANTAGE_BASE}?function=CURRENCY_EXCHANGE_RATE&from_currency=XAU&to_currency=USD&apikey=${CONFIG.ALPHA_VANTAGE_KEY}`;
      const res = await fetch(goldUrl);
      if (res.ok) {
        const json = await res.json();
        this.alphaVantageCallCount++;
        sessionStorage.setItem('av_calls', this.alphaVantageCallCount.toString());

        const rate = json['Realtime Currency Exchange Rate'];
        if (rate && rate['5. Exchange Rate']) {
          const price = parseFloat(rate['5. Exchange Rate']);
          const target = this.data.find(m => m.symbol === 'GOLD');
          if (target) {
            target.direction = price >= target.rawPrice ? 'up' : 'down';
            target.rawPrice = price;
            target.value = `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            target.lastTick = Date.now();
            target.dataSource = 'Alpha Vantage Live';
            console.log(`[TRINITY] ✅ Gold (XAU): ${target.value}`);
          }
        }
      }
    } catch (e) {
      console.warn('[TRINITY] Gold fetch failed:', e.message);
    }
  }

  /* ==================== SOURCE 3: Open Exchange Rates (Forex) ==================== */
  async fetchForexFromOpenER() {
    try {
      const res = await fetch(CONFIG.FOREX_BASE);
      if (!res.ok) return;
      const json = await res.json();
      const rates = json.rates;
      if (!rates) return;

      const fxMap = [
        { trinSym: 'EUR-USD', price: rates.EUR ? 1 / rates.EUR : null, digits: 4 },
        { trinSym: 'USD-INR', price: rates.INR ? rates.INR : null, digits: 2 },
      ];

      fxMap.forEach(fx => {
        if (!fx.price) return;
        const target = this.data.find(m => m.symbol === fx.trinSym);
        if (!target) return;

        target.direction = fx.price >= target.rawPrice ? 'up' : 'down';
        target.rawPrice = fx.price;
        target.value = fx.price.toFixed(fx.digits);
        target.lastTick = Date.now();
        target.dataSource = 'Open Exchange Rates Live';
      });

      console.log('[TRINITY] ✅ Forex rates updated (EUR/USD, USD/INR)');
    } catch (e) {
      console.warn('[TRINITY] Forex fetch failed:', e.message);
    }
  }

  /* ==================== SOURCE 4: Live TRINITY9 Telemetry Feed (Indices, Gold, Oil, Yields, DXY) ==================== */
  async fetchFromTrinityTelemetry() {
    try {
      let data = null;
      try {
        const res = await fetch('/api/telemetry', { cache: 'no-store', signal: AbortSignal.timeout(4500) });
        if (res.ok) data = await res.json();
      } catch {}
      if (!data || data.error) {
        const staticRes = await fetch(`data/live-telemetry.json?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(4500) });
        if (staticRes.ok) data = await staticRes.json();
      }
      if (!data || data.error) return;
      this.latestTelemetry = data;

      const patch = (sym, rawVal, formattedVal, chgPct, extras = null) => {
        if (!Number.isFinite(rawVal)) return;
        const target = this.data.find(m => m.symbol === sym);
        if (!target) return;
        target.direction = rawVal >= target.rawPrice ? 'up' : 'down';
        target.rawPrice = rawVal;
        target.value = formattedVal;
        if (Number.isFinite(chgPct)) {
          target.change = `${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}%`;
          target.positive = chgPct >= 0;
        }
        if (extras) {
          if (extras.openFormatted) target.open = extras.openFormatted;
          if (extras.dayHighFormatted) target.high24h = extras.dayHighFormatted;
          if (extras.dayLowFormatted) target.low24h = extras.dayLowFormatted;
          if (extras.high52wFormatted) target.high52w = extras.high52wFormatted;
          if (extras.low52wFormatted) target.low52w = extras.low52wFormatted;
          if (extras.prevCloseFormatted) target.prevClose = extras.prevCloseFormatted;
          if (Number.isFinite(extras.pointsChange)) target.changeVal = extras.pointsChange;
        }
        target.lastTick = Date.now();
        target.dataSource = 'TRINITY9 Telemetry Live';
      };

      const idxBySym = new Map((data.worldIndices || []).map(i => [i.symbol, i]));
      const patchIdx = (tickerSym, idxObj) => {
        if (!idxObj) return;
        patch(
          tickerSym,
          parseFloat(String(idxObj.priceFormatted).replace(/[^0-9.-]/g, '')),
          idxObj.priceFormatted,
          idxObj.changePct,
          idxObj
        );
      };
      patchIdx('SP500', idxBySym.get('^GSPC'));
      patchIdx('NASDAQ', idxBySym.get('^IXIC'));
      patchIdx('NIFTY50', idxBySym.get('^NSEI'));
      patchIdx('SENSEX', idxBySym.get('^BSESN'));

      const heavyweights = data.indiaMarket?.sensexHeavyweights || [];
      heavyweights.forEach((hw, idx) => {
        if (!this.data.some(m => m.symbol === hw.symbol)) {
          this.data.push({
            rank: 10 + idx,
            symbol: hw.symbol,
            name: hw.name || hw.symbol,
            category: 'India',
            value: hw.priceFormatted || '--',
            rawPrice: hw.rawPrice || 0,
            change1h: '0.00%',
            change: hw.changeFormatted || '0.00%',
            change7d: '0.00%',
            positive: hw.positive ?? true,
            volume: 'BSE / NSE',
            marketCap: hw.sector || 'BSE 30 Constituent',
            exchange: 'BSE / NSE',
            description: `${hw.name || hw.symbol} — ${hw.sector || 'BSE 30'} constituent tracked in S&P BSE SENSEX 30.`
          });
        }
        patch(hw.symbol, hw.rawPrice, hw.priceFormatted, hw.changePct, hw);
      });

      const usStocks = data.usEquities || [];
      for (const us of usStocks) {
        patch(us.symbol, us.rawPrice, us.priceFormatted, us.changePct, us);
      }

      const m = data.macro || {};
      if (m.gold?.price) patch('GOLD', m.gold.price, `$${Number(m.gold.price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, m.gold.chgPct);
      if (m.oil?.price) patch('OIL', m.oil.price, `$${Number(m.oil.price).toFixed(2)}`, m.oil.chgPct);
      if (m.dxy?.price) patch('DXY', m.dxy.price, Number(m.dxy.price).toFixed(2), m.dxy.chgPct);
      if (Number.isFinite(m.us10y)) patch('US10Y', m.us10y, `${m.us10y.toFixed(3)}%`);
      if (Number.isFinite(m.india10y)) patch('IN10Y', m.india10y, `${m.india10y.toFixed(3)}%`);
      if (Number.isFinite(m.usdInr)) patch('USD-INR', m.usdInr, m.usdInr.toFixed(2));
    } catch (e) {
      console.warn('[TRINITY] Telemetry sync warning:', e.message);
    }
  }

  /* ==================== Micro-Tick Simulation (Between API Refreshes) ==================== */
  simulateMicroTick() {
    // Only tick 2 random assets per interval for performance
    for (let i = 0; i < 2; i++) {
      const idx = Math.floor(Math.random() * this.data.length);
      const item = this.data[idx];
      if (!item) continue;

      const deltaFactor = (Math.random() * 0.0006) - 0.0003;
      const oldPrice = item.rawPrice;
      const newPrice = Math.max(0.01, oldPrice * (1 + deltaFactor));

      item.rawPrice = newPrice;
      item.direction = newPrice >= oldPrice ? 'up' : 'down';
      item.lastTick = Date.now();

      // Format price based on category
      if (['Crypto'].includes(item.category)) {
        item.value = this.formatPrice(newPrice, true);
      } else if (item.category === 'Forex') {
        item.value = newPrice.toFixed(newPrice > 20 ? 2 : 4);
      } else if (['SP500', 'NASDAQ', 'DOW', 'NIFTY50', 'SENSEX'].includes(item.symbol)) {
        item.value = newPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      } else if (item.category === 'India') {
        item.value = `₹${newPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      } else if (item.category === 'Policy' || item.symbol === 'IN10Y' || item.symbol === 'US10Y') {
        item.value = `${newPrice.toFixed(3)}%`;
      } else {
        item.value = `$${newPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
    }

    if (this.onUpdate) {
      this.onUpdate(this.data, { isSyncing: false, isTick: true, lastUpdated: this.lastUpdated });
    }
  }

  /* ==================== Utility Helpers ==================== */
  formatPrice(price, isCrypto = false) {
    if (price >= 1000) {
      return `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (price >= 1) {
      return `$${price.toFixed(2)}`;
    }
    return `$${price.toFixed(4)}`;
  }

  formatLargeNumber(num) {
    if (!num || isNaN(num)) return 'N/A';
    if (num >= 1e12) return `$${(num / 1e12).toFixed(2)}T`;
    if (num >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
    if (num >= 1e6) return `$${(num / 1e6).toFixed(2)}M`;
    return `$${num.toLocaleString()}`;
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /* ==================== CoinGecko Extended Telemetry (Cached) ==================== */
  readCgCache(key, maxAgeMs = 300000) {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && (Date.now() - (parsed.ts || 0) < maxAgeMs)) {
        return parsed.data;
      }
    } catch {}
    return null;
  }

  writeCgCache(key, data) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
      }
    } catch {}
  }

  getUsdToInrRate() {
    const inrAsset = this.data.find(m => m.symbol === 'USD-INR' || m.symbol === 'USDINR' || m.symbol === 'USD/INR');
    const parsed = inrAsset ? parseFloat(String(inrAsset.rawPrice || inrAsset.value || '').replace(/[^0-9.]/g, '')) : NaN;
    return (!isNaN(parsed) && parsed > 50) ? parsed : (this._usdInrRate || 91.5);
  }

  async refreshUsdInrRate() {
    const cached = this.readCgCache('trinity_cg_usdinr', 600000);
    if (cached) {
      this._usdInrRate = cached;
      return cached;
    }
    try {
      const res = await fetch(`${CONFIG.COINGECKO_BASE}/simple/price?ids=tether&vs_currencies=inr`, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const json = await res.json();
        const rate = json?.tether?.inr;
        if (rate && rate > 50) {
          this._usdInrRate = rate;
          this.writeCgCache('trinity_cg_usdinr', rate);
          return rate;
        }
      }
    } catch {}
    return this.getUsdToInrRate();
  }

  formatInrPrice(usdPrice) {
    const num = Number(usdPrice);
    if (isNaN(num)) return '--';
    const inr = num * this.getUsdToInrRate();
    if (inr >= 1000) {
      return `₹${inr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (inr >= 1) return `₹${inr.toFixed(2)}`;
    return `₹${inr.toFixed(4)}`;
  }

  async fetchTrendingCoins() {
    const cached = this.readCgCache('trinity_cg_trending_v1', 300000);
    if (cached) return cached;
    try {
      const res = await fetch(`${CONFIG.COINGECKO_BASE}/search/trending`, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) throw new Error(`Trending HTTP ${res.status}`);
      const json = await res.json();
      const items = (json?.coins || []).slice(0, 7).map(c => {
        const it = c.item || {};
        const chg = it.data?.price_change_percentage_24h?.usd;
        return {
          id: it.id || '',
          symbol: String(it.symbol || '').toUpperCase(),
          name: it.name || '',
          rank: it.market_cap_rank || '--',
          thumb: it.small || it.thumb || '',
          priceUsd: it.data?.price || '',
          change24h: typeof chg === 'number' ? chg : null
        };
      });
      if (items.length > 0) this.writeCgCache('trinity_cg_trending_v1', items);
      return items;
    } catch {
      return [];
    }
  }

  async fetchCryptoCategories() {
    const cached = this.readCgCache('trinity_cg_categories_v1', 300000);
    if (cached) return cached;
    try {
      const res = await fetch(`${CONFIG.COINGECKO_BASE}/coins/categories`, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) throw new Error(`Categories HTTP ${res.status}`);
      const list = await res.json();
      if (!Array.isArray(list)) return [];
      const wanted = [
        { match: /artificial intelligence|ai/i, label: 'AI Tokens' },
        { match: /layer 1/i, label: 'Layer 1' },
        { match: /decentralized finance|defi/i, label: 'DeFi' },
        { match: /real world assets|rwa/i, label: 'RWA' },
        { match: /meme/i, label: 'Meme' },
        { match: /gaming|gamefi/i, label: 'Gaming' }
      ];
      const picked = [];
      for (const w of wanted) {
        const found = list.find(c => w.match.test(c.name || '') && typeof c.market_cap_change_24h === 'number');
        if (found) {
          picked.push({
            id: found.id,
            label: w.label,
            change24h: found.market_cap_change_24h,
            marketCap: this.formatLargeNumber(found.market_cap || 0)
          });
        }
      }
      if (picked.length > 0) this.writeCgCache('trinity_cg_categories_v1', picked);
      return picked;
    } catch {
      return [];
    }
  }

  async fetchCoinMarketChart(coinId, timeframe = '1M') {
    if (!coinId) return null;
    const tfDays = { '1H': '1', '24H': '1', '1D': '1', '7D': '7', '1W': '7', '1M': '30', '1Y': '365', 'ALL': '365', '5Y': '365' };
    const days = tfDays[timeframe] || '30';
    const cacheKey = `trinity_cg_chart_${coinId}_${days}`;
    const cached = this.readCgCache(cacheKey, 180000);
    if (cached) return cached;

    try {
      const url = `${CONFIG.COINGECKO_BASE}/coins/${encodeURIComponent(coinId)}/market_chart?vs_currency=usd&days=${days}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) return null;
      const json = await res.json();
      const prices = Array.isArray(json?.prices) ? json.prices : [];
      const vols = Array.isArray(json?.total_volumes) ? json.total_volumes : [];
      if (prices.length < 10) return null;

      // Downsample to ~48 clean points for crisp OHLC/line rendering
      const step = Math.max(1, Math.floor(prices.length / 48));
      const sampled = [];
      for (let i = 0; i < prices.length; i += step) {
        sampled.push({ ts: prices[i][0], price: prices[i][1], vol: vols[i] ? vols[i][1] : 0 });
      }
      const last = prices[prices.length - 1];
      if (sampled[sampled.length - 1]?.ts !== last[0]) {
        sampled.push({ ts: last[0], price: last[1], vol: vols[vols.length - 1]?.[1] || 0 });
      }

      const series = sampled.map((pt, idx) => {
        const prev = idx > 0 ? sampled[idx - 1].price : pt.price;
        const close = pt.price;
        const open = prev;
        const spread = Math.abs(close - open) * 0.35 + close * 0.002;
        const dt = new Date(pt.ts);
        const timeLabel = days === '1'
          ? dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
          : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        return {
          timestamp: dt,
          time: pt.ts,
          label: timeLabel,
          open,
          high: Math.max(open, close) + spread,
          low: Math.min(open, close) - spread,
          close,
          volume: pt.vol || 0
        };
      });

      this.writeCgCache(cacheKey, series);
      return series;
    } catch {
      return null;
    }
  }
}
