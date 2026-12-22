/**
 * TRINITY MARKETS — Live Market Data Service
 * Sources: CoinGecko (crypto), Alpha Vantage (stocks/commodities/forex), Open Exchange Rates (FX)
 * Micro-tick simulation between real API refreshes for live exchange feel.
 */

import { MARKET_DATA } from './newsData.js';
import { TOP_100_STOCKS } from './top100Stocks.js?v=35.2';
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
      ['RELIANCE', 'Reliance Industries', 'Energy & Jio', 1284.7, '₹17.3 Lakh Cr ($187B)', '₹1,744 Cr'],
      ['HDFCBANK', 'HDFC Bank Ltd', 'Private Banking', 867.65, '₹13.2 Lakh Cr ($143B)', '₹2,279 Cr'],
      ['ICICIBANK', 'ICICI Bank Ltd', 'Private Banking', 1674.0, '₹11.9 Lakh Cr ($129B)', '₹1,318 Cr'],
      ['INFY', 'Infosys Limited', 'IT Services', 1204.0, '₹5.0 Lakh Cr ($54B)', '₹2,114 Cr'],
      ['TCS', 'Tata Consultancy Services', 'IT Services', 2646.6, '₹9.7 Lakh Cr ($105B)', '₹712 Cr'],
      ['BHARTIARTL', 'Bharti Airtel Ltd', 'Telecom', 2024.0, '₹12.5 Lakh Cr ($135B)', '₹826 Cr'],
      ['SBIN', 'State Bank of India', 'PSU Banking', 1141.0, '₹10.4 Lakh Cr ($113B)', '₹755 Cr'],
      ['LT', 'Larsen & Toubro Ltd', 'Infrastructure', 4163.5, '₹5.7 Lakh Cr ($61B)', '₹652 Cr'],
      ['ITC', 'ITC Limited', 'FMCG', 305.5, '₹3.8 Lakh Cr ($41B)', '₹464 Cr'],
      ['AXISBANK', 'Axis Bank Ltd', 'Private Banking', 1467.5, '₹4.4 Lakh Cr ($48B)', '₹1,314 Cr'],
      ['KOTAKBANK', 'Kotak Mahindra Bank', 'Private Banking', 520.5, '₹5.1 Lakh Cr ($55B)', '₹696 Cr'],
      ['BAJFINANCE', 'Bajaj Finance Ltd', 'NBFC / Financials', 1096.0, '₹6.8 Lakh Cr ($74B)', '₹655 Cr'],
      ['M&M', 'Mahindra & Mahindra', 'Automobiles', 3480.0, '₹4.2 Lakh Cr ($46B)', '₹750 Cr'],
      ['SUNPHARMA', 'Sun Pharmaceutical', 'Pharmaceuticals', 1927.0, '₹4.6 Lakh Cr ($50B)', '₹349 Cr'],
      ['MARUTI', 'Maruti Suzuki India', 'Automobiles', 13750.0, '₹4.3 Lakh Cr ($46B)', '₹468 Cr'],
      ['HCLTECH', 'HCL Technologies Ltd', 'IT Services', 1536.1, '₹4.2 Lakh Cr ($46B)', '₹370 Cr'],
      ['TITAN', 'Titan Company Ltd', 'Consumer / Retail', 4811.8, '₹4.3 Lakh Cr ($46B)', '₹596 Cr'],
      ['NTPC', 'NTPC Limited', 'Power & Utilities', 318.2, '₹3.1 Lakh Cr ($33B)', '₹406 Cr'],
      ['HINDUNILVR', 'Hindustan Unilever Ltd', 'FMCG', 2198.8, '₹5.2 Lakh Cr ($56B)', '₹231 Cr'],
      ['ULTRACEMCO', 'UltraTech Cement Ltd', 'Cement & Materials', 12200.0, '₹3.6 Lakh Cr ($39B)', '₹414 Cr'],
      ['TATASTEEL', 'Tata Steel Ltd', 'Metals & Mining', 161.3, '₹2.0 Lakh Cr ($22B)', '₹336 Cr'],
      ['POWERGRID', 'Power Grid Corp India', 'Power Transmission', 265.45, '₹2.5 Lakh Cr ($27B)', '₹180 Cr'],
      ['ADANIPORTS', 'Adani Ports & SEZ Ltd', 'Ports & Logistics', 1872.6, '₹4.3 Lakh Cr ($47B)', '₹340 Cr'],
      ['BAJAJFINSV', 'Bajaj Finserv Ltd', 'Financial Services', 1865.0, '₹3.0 Lakh Cr ($32B)', '₹175 Cr'],
      ['ASIANPAINT', 'Asian Paints Ltd', 'Paints & Coatings', 2616.6, '₹2.5 Lakh Cr ($27B)', '₹188 Cr'],
      ['TECHM', 'Tech Mahindra Ltd', 'IT Services', 955.5, '₹1.9 Lakh Cr ($20B)', '₹478 Cr'],
      ['NESTLEIND', 'Nestle India Ltd', 'FMCG', 1287.7, '₹2.5 Lakh Cr ($27B)', '₹79 Cr'],
      ['JSWSTEEL', 'JSW Steel Ltd', 'Metals & Mining', 1307.2, '₹3.2 Lakh Cr ($35B)', '₹163 Cr'],
      ['BEL', 'Bharat Electronics Ltd', 'Defence & Aerospace', 421.0, '₹3.1 Lakh Cr ($33B)', '₹355 Cr'],
      ['TRENT', 'Trent Limited', 'Retail & Lifestyle', 3225.0, '₹1.7 Lakh Cr ($19B)', '₹111 Cr']
    ];
    bse30Seed.forEach(([sym, name, sector, price, mcap, vol], idx) => {
      const existing = bySymbol.get(sym);
      if (!existing) {
        const entry = {
          rank: 9 + idx,
          symbol: sym,
          name,
          category: 'India',
          sector,
          value: `₹${price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          rawPrice: price,
          change1h: '0.00%',
          change: '0.00%',
          change7d: '0.00%',
          positive: true,
          volume: vol || 'BSE / NSE',
          marketCap: mcap || '--',
          exchange: 'BSE / NSE',
          description: `${name} — ${sector} constituent tracked in S&P BSE SENSEX 30.`
        };
        this.data.push(entry);
        bySymbol.set(sym, entry);
      } else {
        existing.sector = sector;
        if (mcap) existing.marketCap = mcap;
        if (vol) existing.volume = vol;
      }
    });
    try {
      if (typeof localStorage !== 'undefined') {
        const cached = JSON.parse(localStorage.getItem('trinity_top100_crypto_cache') || 'null');
        if (cached && Array.isArray(cached.coins)) {
          this.applyCoinGeckoCoins(cached.coins);
        }
        const cachedTelemetry = JSON.parse(localStorage.getItem('trinity_telemetry_cache_v1') || 'null');
        if (cachedTelemetry && cachedTelemetry.data) {
          this.applyTelemetryData(cachedTelemetry.data);
        }
      }
    } catch {}
    this.onUpdate = onUpdateCallback;
    this.isFetching = false;
    this.lastUpdated = new Date();
    this._lastTelemetryFetchAt = 0;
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
            rawAth: coin.ath || null,
            athChangePct: Number.isFinite(coin.ath_change_percentage) ? Number(coin.ath_change_percentage.toFixed(2)) : null,
            fdv: coin.fully_diluted_valuation ? this.formatLargeNumber(coin.fully_diluted_valuation) : null,
            marketCap: this.formatLargeNumber(coin.market_cap || 0),
            volume: this.formatLargeNumber(coin.total_volume || 0),
            circulating: fmtCirc,
            rawCirculating: coin.circulating_supply || null,
            rawTotalSupply: coin.total_supply || null,
            rawMaxSupply: coin.max_supply || null,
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
          if (coin.ath) {
            target.ath = this.formatPrice(coin.ath, true);
            target.rawAth = coin.ath;
          }
          if (Number.isFinite(coin.ath_change_percentage)) {
            target.athChangePct = Number(coin.ath_change_percentage.toFixed(2));
          }
          if (coin.fully_diluted_valuation) {
            target.fdv = this.formatLargeNumber(coin.fully_diluted_valuation);
          }
          target.marketCap = this.formatLargeNumber(coin.market_cap || 0);
          target.volume = this.formatLargeNumber(coin.total_volume || 0);
          target.circulating = fmtCirc;
          if (coin.circulating_supply) target.rawCirculating = coin.circulating_supply;
          if (coin.total_supply) target.rawTotalSupply = coin.total_supply;
          if (coin.max_supply) target.rawMaxSupply = coin.max_supply;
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
  async fetchFromTrinityTelemetry(force = false) {
    if (!force && this._telemetryPromise) {
      return this._telemetryPromise;
    }

    const now = Date.now();
    const lt = this.latestTelemetry;
    const hasPulseFields = Boolean(lt?.updatedAt && lt?.stockFearGreed && lt?.cryptoFearGreed && lt?.nseFlows && lt?.defiFlows);
    const hasDashboardFields = Array.isArray(lt?.etfs) && lt.etfs.length > 0 && Array.isArray(lt?.moneyFlows) && lt.moneyFlows.length > 0 && Boolean(lt?.wealthBenchmarks?.history);
    const hasCompleteFields = hasPulseFields && hasDashboardFields;
    const cacheFresh = hasCompleteFields && (now - new Date(lt.updatedAt).getTime()) < 300_000;
    if (!force && (cacheFresh || (this._lastTelemetryFetchAt && (now - this._lastTelemetryFetchAt) < 300_000 && hasCompleteFields))) {
      return lt;
    }

    this._lastTelemetryFetchAt = now;
    this._telemetryPromise = (async () => {
      try {
        let data = null;
        if (!force && !this.latestTelemetry) {
          try {
            const staticRes = await fetch('data/live-telemetry.json', { signal: AbortSignal.timeout(4500) });
            if (staticRes.ok) {
              const staticData = await staticRes.json();
              if (staticData && !staticData.error) {
                data = staticData;
                this.applyTelemetryData(staticData);
                if (this.onUpdate) {
                  this.onUpdate(this.data, { isSyncing: true, lastUpdated: this.lastUpdated });
                }
                const staticFresh = staticData.updatedAt && (Date.now() - new Date(staticData.updatedAt).getTime()) < 300_000;
                if (staticFresh && staticData.stockFearGreed && staticData.cryptoFearGreed && staticData.nseFlows && staticData.defiFlows) {
                  this.saveTelemetryCache(staticData);
                  return staticData;
                }
              }
            }
          } catch { }
        }

        const apiRes = await fetch(`/api/telemetry${force ? '?force=1' : ''}`, {
          ...(force ? { cache: 'no-store' } : {}),
          signal: AbortSignal.timeout(6500)
        }).catch(() => null);
        const apiData = apiRes && apiRes.ok ? await apiRes.json().catch(() => null) : null;
        if (apiData && !apiData.error) {
          data = apiData;
          this.applyTelemetryData(apiData);
          this.saveTelemetryCache(apiData);
        }
        return data;
      } catch (e) {
        console.warn('[TRINITY] Telemetry sync warning:', e.message);
        return null;
      } finally {
        this._telemetryPromise = null;
      }
    })();

    return this._telemetryPromise;
  }

  saveTelemetryCache(data) {
    if (!data || data.error) return;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('trinity_telemetry_cache_v1', JSON.stringify({
          ts: Date.now(),
          data: {
            updatedAt: data.updatedAt || null,
            kpis: data.kpis || [],
            stockFearGreed: data.stockFearGreed || null,
            cryptoFearGreed: data.cryptoFearGreed || null,
            nseFlows: data.nseFlows || null,
            defiFlows: data.defiFlows || null,
            cryptoGlobal: data.cryptoGlobal || null,
            worldEquities: data.worldEquities || null,
            moneyFlows: data.moneyFlows || [],
            flowNarrative: data.flowNarrative || '',
            etfs: data.etfs || [],
            centralBanks: data.centralBanks || [],
            wealthBenchmarks: data.wealthBenchmarks || null,
            worldIndices: data.worldIndices || [],
            usEquities: data.usEquities || [],
            top100Equities: data.top100Equities || [],
            indiaMarket: data.indiaMarket || {},
            macro: data.macro || {}
          }
        }));
      }
    } catch { }
  }

  applyTelemetryData(data) {
    if (!data || data.error) return;
    const prev = this.latestTelemetry || {};
    this.latestTelemetry = {
      ...data,
      kpis: (Array.isArray(data.kpis) && data.kpis.length) ? data.kpis : (prev.kpis || []),
      stockFearGreed: data.stockFearGreed ?? prev.stockFearGreed ?? null,
      cryptoFearGreed: data.cryptoFearGreed ?? prev.cryptoFearGreed ?? null,
      nseFlows: data.nseFlows ?? prev.nseFlows ?? null,
      defiFlows: data.defiFlows ?? prev.defiFlows ?? null,
      cryptoGlobal: data.cryptoGlobal ?? prev.cryptoGlobal ?? null,
      worldEquities: data.worldEquities ?? prev.worldEquities ?? null,
      moneyFlows: (Array.isArray(data.moneyFlows) && data.moneyFlows.length) ? data.moneyFlows : (prev.moneyFlows || []),
      flowNarrative: data.flowNarrative || prev.flowNarrative || '',
      etfs: (Array.isArray(data.etfs) && data.etfs.length) ? data.etfs : (prev.etfs || []),
      centralBanks: (Array.isArray(data.centralBanks) && data.centralBanks.length) ? data.centralBanks : (prev.centralBanks || []),
      wealthBenchmarks: data.wealthBenchmarks ?? prev.wealthBenchmarks ?? null,
      updatedAt: data.updatedAt ?? prev.updatedAt ?? null
    };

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
          if (extras.dayHighFormatted || extras.high24h) target.high24h = extras.dayHighFormatted || extras.high24h;
          if (extras.dayLowFormatted || extras.low24h) target.low24h = extras.dayLowFormatted || extras.low24h;
          if (extras.high52wFormatted || extras.high52w) target.high52w = extras.high52wFormatted || extras.high52w;
          if (extras.low52wFormatted || extras.low52w) target.low52w = extras.low52wFormatted || extras.low52w;
          if (extras.athFormatted || extras.ath) target.ath = extras.athFormatted || extras.ath;
          if (extras.change1h) target.change1h = extras.change1h;
          if (extras.change7d) target.change7d = extras.change7d;
          if (extras.prevCloseFormatted) target.prevClose = extras.prevCloseFormatted;
          if (Number.isFinite(extras.pointsChange)) target.changeVal = extras.pointsChange;
          if (extras.marketCapFormatted || extras.marketCap) target.marketCap = extras.marketCapFormatted || extras.marketCap;
          if (extras.volumeFormatted || extras.volume) target.volume = extras.volumeFormatted || extras.volume;
          if (extras.sector) target.sector = extras.sector;
          if (Array.isArray(extras.sparkline7d) && extras.sparkline7d.length >= 3) {
            target.sparkline7d = extras.sparkline7d;
          }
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
            rank: 9 + idx,
            symbol: hw.symbol,
            name: hw.name || hw.symbol,
            category: 'India',
            value: hw.priceFormatted || '--',
            rawPrice: hw.rawPrice || 0,
            change1h: '0.00%',
            change: hw.changeFormatted || '0.00%',
            change7d: '0.00%',
            positive: hw.positive ?? true,
            volume: hw.volumeFormatted || 'BSE / NSE',
            marketCap: hw.marketCapFormatted || hw.marketCap || '--',
            sector: hw.sector || 'BSE 30 Constituent',
            exchange: 'BSE / NSE',
            description: `${hw.name || hw.symbol} — ${hw.sector || 'BSE 30'} constituent tracked in S&P BSE SENSEX 30.`
          });
        }
        patch(hw.symbol, hw.rawPrice, hw.priceFormatted, hw.changePct, hw);
      });

      const usStocks = data.usEquities || [];
      for (const us of usStocks) {
        const targetSym = us.symbol === 'BRK-B' ? 'BRK.B' : us.symbol;
        patch(targetSym, us.rawPrice, us.priceFormatted, us.changePct, us);
      }

      const top100Stocks = data.top100Equities || [];
      const hasRankedTop100 = top100Stocks.length >= 90 && top100Stocks.every(e => Number.isFinite(e.rank));
      if (hasRankedTop100) {
        const liveTopSet = new Set(top100Stocks.map(e => e.symbol));
        for (const m of this.data) {
          if (m.category === 'Stocks' && !liveTopSet.has(m.symbol)) {
            m.rank = 999;
          }
        }
      }
      for (const eq of top100Stocks) {
        let existing = this.data.find(m => m.symbol === eq.symbol);
        if (!existing) {
          existing = {
            symbol: eq.symbol,
            name: eq.name || eq.symbol,
            category: 'Stocks',
            exchange: eq.exchange || 'NASDAQ',
            rank: eq.rank || 999,
            rawPrice: eq.rawPrice || 0,
            value: eq.priceFormatted || '--',
            change1h: eq.change1h || '--',
            change: eq.changeFormatted || '0.00%',
            change7d: eq.change7d || '--',
            positive: eq.positive ?? true,
            marketCap: eq.marketCapFormatted || '--',
            volume: eq.volumeFormatted || '--',
            circulating: 'Public Float',
            dataSource: 'TRINITY9 Telemetry Live'
          };
          this.data.push(existing);
        } else {
          if (Number.isFinite(eq.rank)) existing.rank = eq.rank;
          if (eq.name) existing.name = eq.name;
          if (eq.exchange) existing.exchange = eq.exchange;
        }
        patch(eq.symbol, eq.rawPrice, eq.priceFormatted, eq.changePct, eq);
      }

      const m = data.macro || {};
      if (m.gold?.price) patch('GOLD', m.gold.price, `$${Number(m.gold.price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, m.gold.chgPct, m.gold);
      if (m.silver?.price) patch('SILVER', m.silver.price, `$${Number(m.silver.price).toFixed(2)}`, m.silver.chgPct, m.silver);
      if (m.oil?.price) patch('OIL', m.oil.price, `$${Number(m.oil.price).toFixed(2)}`, m.oil.chgPct, m.oil);
      if (m.brent?.price) patch('BRENT', m.brent.price, `$${Number(m.brent.price).toFixed(2)}`, m.brent.chgPct, m.brent);
      if (m.dxy?.price) patch('DXY', m.dxy.price, Number(m.dxy.price).toFixed(2), m.dxy.chgPct, m.dxy);
      if (Number.isFinite(m.us10y)) patch('US10Y', m.us10y, `${m.us10y.toFixed(3)}%`);
      if (Number.isFinite(m.india10y)) patch('IN10Y', m.india10y, `${m.india10y.toFixed(3)}%`);
      if (Number.isFinite(m.usdInr)) patch('USD-INR', m.usdInr, m.usdInr.toFixed(2));
  }

  /* ==================== Disabled: Real live feeds only (zero fake jitter) ==================== */
  simulateMicroTick() {}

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
    const cacheKey = `trinity_cg_chart_v2_${coinId}_${days}`;
    const cached = this.readCgCache(cacheKey, 180000);
    if (cached) return cached;

    try {
      // Prefer real OHLC candles from CoinGecko when available
      const ohlcUrl = `${CONFIG.COINGECKO_BASE}/coins/${encodeURIComponent(coinId)}/ohlc?vs_currency=usd&days=${days}`;
      const ohlcRes = await fetch(ohlcUrl, { signal: AbortSignal.timeout(6500) });
      if (ohlcRes.ok) {
        const rows = await ohlcRes.json();
        if (Array.isArray(rows) && rows.length >= 8) {
          const series = rows
            .filter(r => Array.isArray(r) && r.length >= 5 && Number.isFinite(r[4]))
            .map(r => {
              const dt = new Date(r[0]);
              const timeLabel = days === '1'
                ? dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
                : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
              return {
                timestamp: dt,
                time: r[0],
                label: timeLabel,
                open: Number(r[1]),
                high: Number(r[2]),
                low: Number(r[3]),
                close: Number(r[4]),
                volume: 0
              };
            });
          if (series.length >= 8) {
            this.writeCgCache(cacheKey, series);
            return series;
          }
        }
      }
    } catch {}

    try {
      const url = `${CONFIG.COINGECKO_BASE}/coins/${encodeURIComponent(coinId)}/market_chart?vs_currency=usd&days=${days}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) return null;
      const json = await res.json();
      const prices = Array.isArray(json?.prices) ? json.prices : [];
      const vols = Array.isArray(json?.total_volumes) ? json.total_volumes : [];
      if (prices.length < 10) return null;

      // Downsample to ~96 clean points for crisp TradingView rendering
      const step = Math.max(1, Math.floor(prices.length / 96));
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
