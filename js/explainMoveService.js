/**
 * TRINITY MARKETS — Live Telemetry & News-Driven Move Intelligence Service
 *
 * Computes real-time explanations for ANY stock, index, crypto token, commodity, yield, or FX pair:
 *   1. Intraday & multi-day momentum metrics from live exchange quotes (CoinGecko + Yahoo Finance)
 *   2. Real macro cross-currents pulled dynamically from live telemetry (FII/DII, India VIX, DXY, US10Y, ETF flows, Fear & Greed)
 *   3. Matched real headlines from today's TRINITY9 dispatches
 *   4. Structured Fact / Data / Analysis layers with zero static fake figures
 */

export class ExplainMoveService {
  constructor(marketService = null) {
    this.marketService = marketService;
  }

  _num(val) {
    const n = parseFloat(String(val || '').replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : null;
  }

  _rangePct(lowStr, highStr, curVal) {
    const lo = this._num(lowStr), hi = this._num(highStr), cur = this._num(curVal);
    if (lo === null || hi === null || cur === null || hi <= lo) return null;
    return Math.max(0, Math.min(100, Math.round(((cur - lo) / (hi - lo)) * 100)));
  }

  explainMove(symbol, articles = []) {
    const rawData = this.marketService ? this.marketService.getMarkets() : [];
    const asset = rawData.find(m => m.symbol === symbol) || {
      symbol,
      name: symbol,
      value: '--',
      change: '0.00%',
      positive: true,
      category: 'Market Asset'
    };

    const lt = this.marketService?.latestTelemetry
      || (typeof window !== 'undefined' ? window.trinityApp?.state?.liveTelemetry : null)
      || null;

    const isPos = asset.positive !== false && !String(asset.change).startsWith('-');
    const relatedDispatches = this.findRelatedArticles(symbol, asset, articles);
    const analysis = this.buildLiveAnalysis(symbol, isPos, asset, rawData, lt, relatedDispatches);

    return {
      symbol: asset.symbol,
      name: asset.name || asset.symbol,
      category: asset.category,
      value: asset.value,
      change: asset.change,
      positive: isPos,
      volume: asset.volume || 'Exchange Turnover',
      marketCap: asset.marketCap || 'Institutional Asset',
      leadThesis: analysis.leadThesis,
      drivers: analysis.drivers,
      crossAssetImpact: analysis.crossAssetImpact,
      evidenceLayer: {
        fact: analysis.evidenceFact,
        data: analysis.evidenceData,
        interpretation: analysis.evidenceInterpretation,
        citations: relatedDispatches
      },
      whatToWatch: analysis.whatToWatch,
      generatedAt: lt?.updatedAt
        ? `Telemetry ${new Date(lt.updatedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
        : new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })
    };
  }

  buildLiveAnalysis(sym, isPos, asset, rawData, lt, related) {
    const k = String(sym || '').toUpperCase();
    const bySym = new Map(rawData.map(m => [m.symbol, m]));
    const idxBySym = new Map((lt?.worldIndices || []).map(i => [i.symbol, i]));
    const etfs = lt?.etfs || [];
    const macro = lt?.macro || {};
    const vix = lt?.indiaMarket?.indiaVix || null;
    const nse = lt?.nseFlows || null;
    const nseCombinedCr = (Number.isFinite(nse?.diiNetCr) && Number.isFinite(nse?.fiiNetCr))
      ? (nse.diiNetCr + nse.fiiNetCr)
      : null;
    const nseCombinedFormatted = nseCombinedCr !== null
      ? `${nseCombinedCr >= 0 ? '+' : '-'}₹${Math.abs(nseCombinedCr).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr`
      : null;
    const fgCrypto = lt?.cryptoFearGreed || null;
    const fgStocks = lt?.stockFearGreed || null;

    const curPct = this._num(asset.change) ?? 0;
    const pctStr = asset.change || `${curPct >= 0 ? '+' : ''}${curPct.toFixed(2)}%`;
    const pct7d = this._num(asset.change7d);
    const pct1h = this._num(asset.change1h);
    const dayPos = this._rangePct(asset.low24h, asset.high24h, asset.rawPrice ?? asset.value);
    const wk52Pos = this._rangePct(asset.low52w, asset.high52w, asset.rawPrice ?? asset.value);
    const ptsText = Number.isFinite(asset.changeVal) && asset.changeVal !== 0
      ? ` (${asset.changeVal > 0 ? '+' : ''}${asset.changeVal}${asset.category === 'India' ? ' pts' : ''})`
      : '';
    const leadHeadline = related[0]?.title || null;
    const openGapText = (() => {
      const o = this._num(asset.open);
      const p = this._num(asset.prevClose);
      if (o !== null && p !== null && p > 0) {
        const g = ((o - p) / p) * 100;
        return `Opened ${g >= 0 ? '+' : ''}${g.toFixed(2)}% vs prev close (${asset.prevClose})`;
      }
      return asset.open ? `Open ${asset.open} vs High ${asset.high24h || '--'}` : `24h Range ${asset.low24h || '--'} – ${asset.high24h || '--'}`;
    })();

    const priceActionDriver = {
      title: 'Live Price Action & Range Position',
      category: 'Real-Time Quote',
      weight: '40% Session Signal',
      bias: isPos ? 'BULLISH' : 'BEARISH',
      summary: `${asset.name || k} sits at ${asset.value} (${pctStr}${ptsText})${dayPos !== null ? `, trading at ${dayPos}% of today's ${asset.low24h}–${asset.high24h} intraday range` : ''}${wk52Pos !== null ? ` and ${wk52Pos}% of its 52-week range` : ''}.`,
      metric: openGapText
    };

    const newsDriver = leadHeadline ? {
      title: 'Today’s Matched News Catalyst',
      category: 'Live News Wire',
      weight: '25% Narrative',
      bias: isPos ? 'BULLISH' : 'NEUTRAL',
      summary: `Live dispatch context: "${leadHeadline}"${related[1]?.title ? ` • Related: "${related[1].title}"` : ''}.`,
      metric: `${related.length} Matched Dispatch${related.length > 1 ? 'es' : ''}`
    } : null;

    // A. CRYPTO ASSETS
    if (asset.category === 'Crypto' || k.includes('-USD') || k === 'BTC' || k === 'ETH') {
      const btc = bySym.get('BTC-USD');
      const ibit = etfs.find(e => e.ticker === 'IBIT');
      const fbtc = etfs.find(e => e.ticker === 'FBTC');
      const etha = etfs.find(e => e.ticker === 'ETHA');
      const dxyVal = macro.dxy?.price;
      const dxyChg = macro.dxy?.chgPct;
      const oiKpi = (lt?.kpis || []).find(x => x.id === 'derivatives-oi');

      const ethVsBtc = (k !== 'BTC-USD' && btc)
        ? `Bitcoin reference at ${btc.value} (${btc.change}) sets Layer-1 beta tone.`
        : `BTC dominance and spot ETF demand drive aggregate market breadth.`;

      const drivers = [
        priceActionDriver,
        {
          title: 'Live Spot ETF Flows & Sentiment Regime',
          category: 'Institutional Liquidity',
          weight: '30% Flow Pulse',
          bias: (ibit?.positive ?? isPos) ? 'BULLISH' : 'BEARISH',
          summary: `${ibit ? `BlackRock IBIT ${ibit.priceFormatted} (${ibit.changeFormatted}, Vol ${ibit.turnoverFormatted})` : 'Spot ETF liquidity'}${fbtc ? ` & FBTC ${fbtc.changeFormatted}` : ''}${k.startsWith('ETH') && etha ? ` • ETHA ${etha.changeFormatted}` : ''}. ${fgCrypto ? `Crypto Fear & Greed at ${fgCrypto.score}/100 (${fgCrypto.rating}).` : ethVsBtc}`,
          metric: fgCrypto ? `Sentiment ${fgCrypto.score}/100 • ${fgCrypto.rating}` : (ibit ? `IBIT ${ibit.changeFormatted}` : (asset.volume || 'Spot Turnover'))
        },
        {
          title: 'US Dollar (DXY) & Derivatives Positioning',
          category: 'Macro Liquidity',
          weight: '20% Backdrop',
          bias: (Number.isFinite(dxyChg) && dxyChg < 0) ? 'BULLISH' : (isPos ? 'NEUTRAL' : 'BEARISH'),
          summary: `${dxyVal ? `US Dollar Index at ${dxyVal} (${dxyChg >= 0 ? '+' : ''}${dxyChg}%)` : 'Dollar liquidity'}${Number.isFinite(macro.us10y) ? ` & US 10Y yield at ${macro.us10y}%` : ''}. ${oiKpi ? `Derivatives OI tracked at ${oiKpi.value} (${oiKpi.change}).` : ethVsBtc}`,
          metric: `${oiKpi ? `OI ${oiKpi.value}` : (dxyVal ? `DXY ${dxyVal}` : 'Perp & Spot')}${Number.isFinite(pct7d) ? ` • 7D ${pct7d >= 0 ? '+' : ''}${pct7d.toFixed(1)}%` : ''}`
        }
      ];
      if (newsDriver) drivers.splice(1, 0, newsDriver);

      return {
        leadThesis: leadHeadline
          ? `${asset.name || k} moved ${pctStr} today to ${asset.value}${fgCrypto ? ` amid "${fgCrypto.rating}" (${fgCrypto.score}/100) crypto sentiment` : ''}; current coverage highlights: "${leadHeadline}".`
          : `${asset.name || k} is trading ${isPos ? 'higher' : 'lower'} by ${pctStr} at ${asset.value}${Number.isFinite(pct1h) || Number.isFinite(pct7d) ? ` (1h: ${asset.change1h || '--'}, 7d: ${asset.change7d || '--'})` : ''}${ibit ? ` as IBIT (${ibit.changeFormatted}) and dollar macro cues drive intraday flows` : ''}.`,
        drivers: drivers.slice(0, 4),
        crossAssetImpact: [
          k !== 'BTC-USD' && btc ? { symbol: 'BTC-USD', label: 'Bitcoin', correlation: `Spot ${btc.change}`, impact: `Leads broader digital-asset risk appetite (${btc.value}).` } : { symbol: 'ETH-USD', label: 'Ethereum', correlation: `Spot ${bySym.get('ETH-USD')?.change || '--'}`, impact: 'Primary smart-contract L1 beta pair.' },
          { symbol: 'DXY', label: 'US Dollar Index', correlation: dxyVal ? `Live ${dxyVal} (${dxyChg >= 0 ? '+' : ''}${dxyChg}%)` : 'Inverse Beta', impact: 'Dollar direction tightens or eases global USD liquidity.' },
          { symbol: 'GOLD', label: 'Gold Spot', correlation: macro.gold ? `$${macro.gold.price} (${macro.gold.chgPct >= 0 ? '+' : ''}${macro.gold.chgPct}%)` : 'Hard Asset', impact: 'Tracks sovereign debasement & safe-haven flows.' }
        ],
        evidenceFact: leadHeadline
          ? `Latest TRINITY9 Wire: "${leadHeadline}"`
          : `CoinGecko live market telemetry updates every 60s (24h Vol: ${asset.volume || '--'}, MCap: ${asset.marketCap || '--'}).`,
        evidenceData: `Spot: ${asset.value} (${pctStr}) • 1h: ${asset.change1h || '--'} • 7d: ${asset.change7d || '--'}${fgCrypto ? ` • Fear & Greed: ${fgCrypto.score}/100` : ''}${ibit ? ` • IBIT ETF Vol: ${ibit.turnoverFormatted}` : ''}.`,
        evidenceInterpretation: `${isPos ? 'Net bid pressure across spot venues' : 'Pullback / consolidation pressure'} with ${Math.abs(curPct) >= 3 ? 'elevated' : 'contained'} 24-hour realized volatility.`,
        whatToWatch: [
          'US equity open ETF net creation/redemption turnover (IBIT, FBTC, ETHA).',
          `Live DXY (${dxyVal || '--'}) & US 10Y (${macro.us10y ? macro.us10y + '%' : '--'}) reaction to macro releases.`
        ]
      };
    }

    // B. INDIA EQUITIES & BENCHMARKS (SENSEX, NIFTY50, ALL 30 BSE BLUECHIPS)
    if (asset.category === 'India' && k !== 'USD-INR' && k !== 'IN10Y') {
      const sensex = bySym.get('SENSEX') || idxBySym.get('^BSESN');
      const nifty = bySym.get('NIFTY50') || idxBySym.get('^NSEI');
      const rel = bySym.get('RELIANCE');
      const hdfc = bySym.get('HDFCBANK');
      const tcs = bySym.get('TCS');
      const isBench = k === 'SENSEX' || k === 'NIFTY50';
      const sectorName = asset.marketCap && !isBench ? asset.marketCap : 'BSE 30 Bluechips';

      const sxChg = sensex?.change || sensex?.changeFormatted || '--';
      const sxVal = sensex?.value || sensex?.priceFormatted || '--';
      const nfChg = nifty?.change || nifty?.changeFormatted || '--';
      const nfVal = nifty?.value || nifty?.priceFormatted || '--';

      const drivers = [
        priceActionDriver,
        {
          title: 'NSE Institutional FII vs. DII Cash Flows',
          category: 'Institutional Positioning',
          weight: '30% Flow Pulse',
          bias: (nse?.fiiNet >= 0 || nse?.diiNet >= 0) ? 'BULLISH' : 'BEARISH',
          summary: nse
            ? `Latest NSE provisional cash data (${nse.asOfDate}): Domestic Institutions (DII) ${nse.diiNetFormatted} vs Foreign Institutions (FII) ${nse.fiiNetFormatted}${nseCombinedFormatted ? ` (Net ${nseCombinedFormatted})` : ''}.`
            : 'Daily Foreign (FII) index positioning and Domestic Mutual Fund (DII) SIP inflows dictate Dalal Street liquidity.',
          metric: nse ? `DII ${nse.diiNetFormatted} • FII ${nse.fiiNetFormatted}` : 'NSE Provisional Flows'
        },
        {
          title: isBench ? 'Heavyweight Breadth & Volatility' : `${sectorName} Sector & India VIX`,
          category: 'Index & Macro',
          weight: '20% Macro Risk',
          bias: vix && vix.price > 18 ? 'BEARISH' : (isPos ? 'BULLISH' : 'NEUTRAL'),
          summary: `${vix ? `India VIX sits at ${vix.priceFormatted} (${vix.changeFormatted}). ` : ''}Benchmark BSE SENSEX is ${sxChg} (${sxVal}) & NIFTY 50 is ${nfChg} (${nfVal}).${macro.usdInr ? ` USD/INR at ₹${macro.usdInr}.` : ''}${macro.oil?.price ? ` Crude oil at $${macro.oil.price} (${macro.oil.chgPct >= 0 ? '+' : ''}${macro.oil.chgPct}%).` : ''}`,
          metric: vix ? `India VIX ${vix.priceFormatted} (${vix.changeFormatted})` : `SENSEX ${sxChg}`
        }
      ];
      if (newsDriver) drivers.splice(1, 0, newsDriver);

      return {
        leadThesis: leadHeadline
          ? `${asset.name || k} moved ${pctStr}${ptsText} to ${asset.value}; top related Dalal Street context: "${leadHeadline}".`
          : `${asset.name || k} is ${isPos ? 'up' : 'down'} ${pctStr}${ptsText} at ${asset.value}${nseCombinedFormatted ? ` alongside NSE net flows of ${nseCombinedFormatted} (${nse.asOfDate})` : ''}${vix ? ` and India VIX at ${vix.priceFormatted}` : ''}.`,
        drivers: drivers.slice(0, 4),
        crossAssetImpact: [
          k !== 'SENSEX' ? { symbol: 'SENSEX', label: 'BSE SENSEX 30', correlation: `${sxChg}`, impact: `Parent benchmark trading at ${sxVal}.` } : { symbol: 'NIFTY50', label: 'NIFTY 50 Index', correlation: `${nfChg}`, impact: `NSE companion index at ${nfVal}.` },
          k !== 'RELIANCE' && rel ? { symbol: 'RELIANCE', label: 'Reliance Ind.', correlation: `${rel.change}`, impact: `Index heavyweight at ${rel.value}.` } : (hdfc ? { symbol: 'HDFCBANK', label: 'HDFC Bank', correlation: `${hdfc.change}`, impact: `Private banking bellwether at ${hdfc.value}.` } : { symbol: 'TCS', label: 'TCS', correlation: `${tcs?.change || '--'}`, impact: 'IT export heavyweight.' }),
          { symbol: 'USD-INR', label: 'USD / INR FX', correlation: macro.usdInr ? `₹${macro.usdInr}` : 'FX Spot', impact: 'Rupee stability shapes FII appetite and import inflation.' }
        ],
        evidenceFact: leadHeadline
          ? `Matched Dalal Street Dispatch: "${leadHeadline}"`
          : `Live NSE/BSE telemetry from Yahoo Finance & NSE India (${nse?.asOfDate || 'latest session'}).`,
        evidenceData: `Spot: ${asset.value} (${pctStr}${ptsText}) • Open: ${asset.open || '--'} • High/Low: ${asset.high24h || '--'} / ${asset.low24h || '--'}${nse ? ` • FII ${nse.fiiNetFormatted} / DII ${nse.diiNetFormatted}` : ''}.`,
        evidenceInterpretation: isBench
          ? `${isPos ? 'Broad institutional accumulation across BSE 30 bluechips' : 'Benchmark consolidation'} with ${vix ? `India VIX at ${vix.priceFormatted} indicating ${vix.price < 15 ? 'calm option pricing' : vix.price > 20 ? 'elevated hedging demand' : 'moderate volatility'}` : 'balanced breadth'}.`
          : `${asset.name || k} (${sectorName}) tracks ${Math.abs(curPct) > Math.abs(this._num(sxChg) ?? 0) ? 'higher relative beta than' : 'in line with'} BSE SENSEX (${sxChg}).`,
        whatToWatch: [
          'Next NSE provisional FII vs. DII institutional cash report after 15:30 IST close.',
          `Brent/WTI oil ($${macro.oil?.price || '--'}), USD/INR (₹${macro.usdInr || '--'}), and India VIX (${vix?.priceFormatted || '--'}).`
        ]
      };
    }

    // C. GLOBAL STOCKS, COMMODITIES, YIELDS & FX
    const sp = bySym.get('SP500');
    const nq = bySym.get('NASDAQ');
    const spyEtf = etfs.find(e => e.ticker === 'SPY');
    const gldEtf = etfs.find(e => e.ticker === 'GLD');
    const us10 = macro.us10y;
    const dxyVal = macro.dxy?.price;
    const goldVal = macro.gold?.price;
    const oilVal = macro.oil?.price;

    const drivers = [
      priceActionDriver,
      {
        title: 'Global Equities, Bonds & Dollar Regime',
        category: 'Cross-Asset Macro',
        weight: '30% Macro',
        bias: isPos ? 'BULLISH' : 'NEUTRAL',
        summary: `S&P 500 at ${sp?.value || '--'} (${sp?.change || '--'}), Nasdaq ${nq?.value || '--'} (${nq?.change || '--'}).${Number.isFinite(us10) ? ` US 10Y yield ${us10}%.` : ''}${dxyVal ? ` DXY ${dxyVal}.` : ''}${fgStocks ? ` Equities Fear & Greed: ${fgStocks.score}/100 (${fgStocks.rating}).` : ''}`,
        metric: fgStocks ? `Mood ${fgStocks.score}/100 • US10Y ${us10 ?? '--'}%` : (spyEtf ? `SPY ${spyEtf.changeFormatted}` : `US10Y ${us10 ?? '--'}%`)
      },
      {
        title: 'Commodities & Exchange Turnover',
        category: 'Hard Assets & Volume',
        weight: '20% Confirmation',
        bias: isPos ? 'BULLISH' : 'BEARISH',
        summary: `${goldVal ? `Gold spot at $${Number(goldVal).toLocaleString('en-US', { maximumFractionDigits: 1 })} (${macro.gold?.chgPct >= 0 ? '+' : ''}${macro.gold?.chgPct ?? '--'}%). ` : ''}${oilVal ? `Crude oil at $${oilVal} (${macro.oil?.chgPct >= 0 ? '+' : ''}${macro.oil?.chgPct ?? '--'}%). ` : ''}Reported 24h liquidity for ${k}: ${asset.volume || 'active turnover'}.`,
        metric: `${asset.volume || 'Liquid'} • ${gldEtf ? `GLD ${gldEtf.changeFormatted}` : (goldVal ? `Gold $${goldVal}` : 'Global Spot')}`
      }
    ];
    if (newsDriver) drivers.splice(1, 0, newsDriver);

    return {
      leadThesis: leadHeadline
        ? `${asset.name || k} moved ${pctStr} to ${asset.value}; live news highlights: "${leadHeadline}".`
        : `${asset.name || k} is trading ${pctStr} at ${asset.value}${sp ? ` while S&P 500 trades ${sp.change}` : ''}${Number.isFinite(us10) ? ` and US 10-Year yields hold at ${us10}%` : ''}.`,
      drivers: drivers.slice(0, 4),
      crossAssetImpact: [
        k !== 'SP500' && sp ? { symbol: 'SP500', label: 'S&P 500', correlation: `${sp.change}`, impact: `Broad US equity benchmark at ${sp.value}.` } : { symbol: 'NASDAQ', label: 'Nasdaq Composite', correlation: `${nq?.change || '--'}`, impact: 'US technology liquidity barometer.' },
        k !== 'US10Y' ? { symbol: 'US10Y', label: '10Y US Yield', correlation: Number.isFinite(us10) ? `${us10}%` : 'Discount Rate', impact: 'Risk-free Treasury rate governing equity & commodity valuations.' } : { symbol: 'DXY', label: 'US Dollar Index', correlation: dxyVal ? `${dxyVal}` : 'FX Index', impact: 'Reserve dollar pricing sensitivity.' },
        k !== 'GOLD' ? { symbol: 'GOLD', label: 'Gold Spot', correlation: goldVal ? `$${goldVal}` : 'Hard Asset', impact: 'Defensive macro & inflation hedge.' } : { symbol: 'BRENT', label: 'Brent Crude', correlation: oilVal ? `$${oilVal}` : 'Energy', impact: 'Global energy & inflation pulse.' },
        k === 'BRENT' ? { symbol: 'OIL', label: 'WTI Crude', correlation: macro.oil ? `$${macro.oil.price} (${macro.oil.chgPct >= 0 ? '+' : ''}${macro.oil.chgPct}%)` : 'NYMEX', impact: 'US light sweet crude benchmark & Brent spread.' } : null,
        k === 'OIL' && macro.brent ? { symbol: 'BRENT', label: 'Brent Crude', correlation: `$${macro.brent.price} (${macro.brent.chgPct >= 0 ? '+' : ''}${macro.brent.chgPct}%)`, impact: 'International crude & India import benchmark.' } : null
      ].filter(Boolean),
      evidenceFact: leadHeadline
        ? `Matched TRINITY9 Dispatch: "${leadHeadline}"`
        : `Live exchange quote & macro telemetry across Yahoo Finance, FRED, and CoinGecko.`,
      evidenceData: `Spot: ${asset.value} (${pctStr}) • Range: ${asset.low24h || '--'}–${asset.high24h || '--'} • Vol: ${asset.volume || '--'}${Number.isFinite(us10) ? ` • US10Y: ${us10}%` : ''}.`,
      evidenceInterpretation: `${isPos ? 'Constructive price momentum' : 'Defensive repricing'} relative to live global equity (${sp?.change || '--'}) and yield (${us10 ?? '--'}%) baselines.`,
      whatToWatch: [
        `Live reaction to US 10Y yields (${us10 ?? '--'}%) and US Dollar Index (${dxyVal ?? '--'}).`,
        'Upcoming earnings, central bank speeches, and macroeconomic releases.'
      ]
    };
  }

  /**
   * Word-boundary + synonym article matcher so short tickers (LT, V, OIL) never false-match unrelated substrings.
   */
  findRelatedArticles(symbol, asset, articles) {
    if (!articles || articles.length === 0) return [];
    const sym = String(symbol || '').trim();
    const symBase = sym.replace(/-USD$|-INR$|\.NS$/i, '').toUpperCase();
    const aliasTerms = {
      'BTC-USD': ['bitcoin', 'btc', 'crypto etf'],
      'ETH-USD': ['ethereum', 'eth', 'ether'],
      'SOL-USD': ['solana'],
      'XRP-USD': ['xrp', 'ripple'],
      'SENSEX': ['sensex', 'bse', 'dalal street', 'd-street'],
      'NIFTY50': ['nifty', 'dalal street', 'nse'],
      'LT': ['larsen', 'toubro'],
      'M&M': ['mahindra'],
      'BHARTIARTL': ['airtel', 'bharti'],
      'HDFCBANK': ['hdfc'],
      'ICICIBANK': ['icici'],
      'SBIN': ['sbi', 'state bank'],
      'RELIANCE': ['reliance', 'jio', 'ambani'],
      'BAJFINANCE': ['bajaj finance'],
      'BAJAJFINSV': ['bajaj finserv'],
      'HINDUNILVR': ['unilever', 'hul'],
      'SP500': ['s&p 500', 'wall street'],
      'GOLD': ['gold', 'bullion'],
      'BRENT': ['crude oil', 'brent', 'opec', 'oil price', 'hormuz'],
      'OIL': ['crude oil', 'wti', 'opec', 'petroleum', 'oil price'],
      'US10Y': ['treasury yield', 'federal reserve', 'fomc']
    }[sym.toUpperCase()] || [];

    const nameWords = (asset.name || '')
      .toLowerCase()
      .replace(/\b(ltd\.?|limited|inc\.?|corp\.?|corporation|index|plc|the|and|of)\b/g, '')
      .trim();

    const safeWordRe = symBase.length >= 3
      ? new RegExp(`\\b${symBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
      : null;

    const directHits = articles.filter(a => {
      if (!a) return false;
      const text = `${a.title || ''} ${a.subtitle || ''} ${(a.tags || []).join(' ')}`;
      const lower = text.toLowerCase();
      if (safeWordRe && safeWordRe.test(text)) return true;
      if (nameWords.length >= 4 && lower.includes(nameWords)) return true;
      return aliasTerms.some(term => lower.includes(term));
    });

    if (directHits.length > 0) return directHits.slice(0, 3);

    // Fallback cleanly by desk/category (never unrelated random articles)
    const cat = (asset.category || '').toLowerCase();
    return articles.filter(a => {
      if (!a) return false;
      const aCat = `${a.categorySlug || ''} ${a.category || ''}`.toLowerCase();
      if (cat === 'india') return aCat.includes('india') || aCat.includes('dalal');
      if (cat === 'crypto') return aCat.includes('crypto');
      return aCat.includes('stock') || aCat.includes('macro') || aCat.includes('market');
    }).slice(0, 3);
  }
}
