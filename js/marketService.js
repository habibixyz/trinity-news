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

    // Refresh real prices every 60 seconds (balance rate limits)
    this.syncInterval = setInterval(() => {
      this.fetchLivePrices();
    }, 60000);

    // Micro-tick every 3s for live trading feel between API refreshes
    this.tickInterval = setInterval(() => {
      this.simulateMicroTick();
    }, 3000);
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

    // Run all three sources in parallel — each gracefully degrades if it fails
    await Promise.allSettled([
      this.fetchCryptoFromCoinGecko(),
      this.fetchStocksFromAlphaVantage(),
      this.fetchForexFromOpenER()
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
        if (!target) {
          target = {
            symbol: sym,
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
            image: coin.image || '',
            dataSource: 'CoinGecko Live'
          };
          this.data.push(target);
        } else {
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
          if (coin.image) target.image = coin.image;
          target.lastTick = Date.now();
          target.dataSource = 'CoinGecko Live';
        }
      });
  }

  /* ==================== SOURCE 1: CoinGecko Top 100 Crypto (No Key Required) ==================== */
  async fetchCryptoFromCoinGecko() {
    try {
      const url = `${CONFIG.COINGECKO_BASE}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=false&price_change_percentage=1h,24h,7d`;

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

      const map = { 'BTCUSDT': 'BTC-USD', 'ETHUSDT': 'ETH-USD', 'SOLUSDT': 'SOL-USD' };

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
}
