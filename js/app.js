/**
 * TRINITY MARKETS - Complete 13-Page Full Routing Controller
 * Every news item, sector, tool, columnist, ticker, and bureau has its own dedicated page and slug.
 * Powered by: Alpha Vantage (stocks), CoinGecko (crypto), Gemini AI (editorial articles)
 */

import {
  CATEGORY_MAP,
  MARKET_DATA,
  BREAKING_NEWS,
  LIVE_WIRE,
  ARTICLES,
  EDITORIAL_OPINIONS,
  PRIVATE_MARKETS_METRICS,
  PRIVATE_MARKETS_DEALS,
  RATE_CUT_TRACKER,
  UPCOMING_FINANCIAL_EVENTS,
  MARKET_PULSE_KPIS,
  ETF_FLOW_DATA,
  INSTITUTIONAL_RESEARCH_REPORTS,
  findArticleBySlugOrId,
  findArticlesByCategorySlug,
  findTickerBySymbol,
  findPerspectiveBySlugOrId
} from './newsData.js';
import { MarketService } from './marketService.js?v=40.0';
import { NewsScraperService } from './newsScraperService.js?v=39.9';
import { GeminiArticleService } from './geminiArticleService.js';
import { ChartService } from './chartService.js?v=38.4';
import { audioService } from './audioService.js';
import { renderWealthAndMorningView } from './wealthPulse.js?v=38.6';
import { renderQuantLabView } from './quantLab.js?v=37.2';
import { aiCopilotService } from './aiCopilotService.js';
import { matchAmazonPick, renderAmazonPartnerCard } from './amazonPicks.js';
import { calendarService } from './calendarService.js';
import { ExplainMoveService } from './explainMoveService.js';
import { adService } from './partnerSlots.js';
import { renderLabsViewHtml, wireLabsInteractions } from './labsView.js';

class TrinityMarketsApp {
  constructor() {
    let savedTheme = 'light';
    let savedBookmarks = [];
    let savedWatchlist = ["BTC-USD", "NVDA", "NIFTY50", "GOLD"];
    let savedPortfolio = {};
    let savedChartsPrimaryTab = 'Crypto';
    try {
      if (typeof localStorage !== 'undefined') {
        savedTheme = localStorage.getItem('trinity_theme') || 'light';
        savedBookmarks = JSON.parse(localStorage.getItem('trinity_bookmarks') || '[]');
        savedWatchlist = JSON.parse(localStorage.getItem('trinity_watchlist') || '["BTC-USD", "NVDA", "NIFTY50", "GOLD"]');
        savedPortfolio = JSON.parse(localStorage.getItem('trinity_portfolio_v1') || '{}') || {};
        const storedTab = localStorage.getItem('trinity_charts_primary_tab');
        if (storedTab === 'Crypto' || storedTab === 'Stocks' || storedTab === 'India') {
          savedChartsPrimaryTab = storedTab;
        }
      }
    } catch { }

    this.state = {
      theme: savedTheme,
      currentRoute: '',
      terminalCategory: 'All',
      chartsPrimaryTab: savedChartsPrimaryTab,
      terminalSearchQuery: '',
      savedBookmarks: savedBookmarks,
      watchlist: savedWatchlist,
      portfolioHoldings: savedPortfolio,
      portfolioCurrency: 'INR',
      terminalActiveSymbol: savedChartsPrimaryTab === 'Stocks' ? 'NVDA' : (savedChartsPrimaryTab === 'India' ? 'SENSEX' : 'BTC-USD'),
      activeArticle: null,
      fontSizeLevel: 1,
      isSpeaking: false,
      speechUtterance: null,
      aiArticles: [],
      aiArticlesLoading: true,
      homeVisibleCount: 24,
      categoryVisibleCount: 24,
      liveTelemetry: null,
      liveTelemetryLoading: false
    };

    this.marketService = new MarketService((data, meta) => this.onMarketUpdate(data, meta));
    this.scraperService = new NewsScraperService((articles, meta) => this.onScraperUpdate(articles, meta));
    this.geminiService = new GeminiArticleService(
      (articles, meta) => this.onGeminiArticlesReady(articles, meta),
      (sectionName, count, total) => this.onGeminiProgress(sectionName, count, total)
    );
    this.chartService = new ChartService();
    this.explainMoveService = new ExplainMoveService(this.marketService);
    this.scrollPositions = {};
    this.routeHistoryStack = [];
    this._returningViaBack = false;
    this._suppressScrollSave = false;
    this._articlesCache = null;
    this._articlesDirty = true;
    this._fullEditionPromise = null;
    this._lastCatSlug = '';
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      this.init();
    }
  }

  init() {
    this.applyTheme(this.state.theme);
    this.renderDynamicDate();
    this.renderMarketTickerBar();
    this.updateBookmarkCount();
    this.setupEventListeners();
    this.initCookieNotice();
    this.initGlobalImageFallback();
    this.initGlobalCardNavigation();

    // Kick off daily edition load immediately and retain promise for direct link resolvers
    this.articlesLoadPromise = this.loadGeminiArticles().catch(err => console.warn('[TRINITY AI]', err));

    // Initialize Router + passive scroll position memory
    window.addEventListener('scroll', () => {
      if (this._suppressScrollSave) return;
      const key = this.state.currentRoute || '';
      if (!key.startsWith('article/')) {
        this.scrollPositions[key] = window.scrollY;
      }
    }, { passive: true });
    window.addEventListener('popstate', () => {
      this._returningViaBack = true;
    });
    window.addEventListener('hashchange', () => this.handleRouting());
    this.handleRouting();

    // Start background services asynchronously (skip eager 7-feed RSS scrape on home load to protect Vercel CPU)
    try {
      this.marketService.start();
      setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        this.loadGeminiArticles(true).catch(() => { });
      }, 5 * 60 * 1000);
    } catch (e) {
      console.warn('[TRINITY] Service start note:', e);
    }

    // Register self-healing Service Worker and purge any legacy stale caches
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then(reg => {
        reg.update().catch(() => { });
        console.log('[TRINITY] Service Worker active with scope:', reg.scope);
      }).catch(err => {
        console.warn('[TRINITY] Service Worker registration note:', err.message);
      });
    }
    if ('caches' in window) {
      caches.keys().then(keys => {
        keys.forEach(k => {
          if (k !== 'trinity9-v28-clean') caches.delete(k).catch(() => { });
        });
      }).catch(() => { });
    }
  }

  initGlobalCardNavigation() {
    document.addEventListener('click', (e) => {
      if (e.target.closest('button, a, input, select, textarea, .action-btn, .bookmark-btn')) return;
      const card = e.target.closest('.story-card, .lead-story-card, .recommended-card, .briefing-item-card');
      if (!card) return;
      const link = card.querySelector('a[href^="#/article/"], a[href*="/article/"], .story-title a[href]');
      const href = link && link.getAttribute('href');
      if (!href) return;
      if (href.startsWith('#')) {
        window.location.hash = href;
      } else {
        window.open(href, '_blank', 'noopener,noreferrer');
      }
    });
  }

  isChartsRoute(route = '') {
    const r = String(route || '').toLowerCase();
    return r === 'charts' || r.startsWith('charts/') || r === 'markets' || r.startsWith('markets/');
  }

  /**
   * Render a crisp monochrome SVG icon for UI chrome (replacing generic emoji).
   */
  uiIcon(name, size = 14) {
    const alias = {
      '🪙': 'crypto',
      '₿': 'crypto',
      '📈': 'stocks',
      '🇮🇳': 'india',
      '💼': 'portfolio',
      '🔥': 'gainers',
      '⚡': 'pulse',
      '📅': 'calendar',
      '📍': 'pin',
      '⏱️': 'clock',
      '🔍': 'search',
      '🔖': 'bookmark',
      '📄': 'doc',
      '🌐': 'globe',
      '🌏': 'globe',
      '⚙️': 'settings',
      '🎙️': 'mic',
      '📊': 'bars',
      '💻': 'cpu',
      '🏢': 'stocks',
      '🏛️': 'bank',
      '🔒': 'lock',
      '☀️': 'sun',
      '🌙': 'moon'
    };
    const key = alias[name] || String(name || '').toLowerCase();
    const paths = {
      crypto: '<polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
      stocks: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
      india: '<path d="M3 21h18"/><path d="M5 21V9l7-4 7 4v12"/><path d="M9 21v-6h6v6"/>',
      portfolio: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
      gainers: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
      pulse: '<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>',
      calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
      pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
      clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
      search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
      bookmark: '<path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
      doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
      globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
      settings: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
      mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/>',
      bars: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
      cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>',
      bank: '<line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
      lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
      moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'
    };
    const body = paths[key];
    if (!body) return '';
    return `<svg class="ui-svg-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  /**
   * Re-renders whatever view the user is currently on (Home, Article, Category, Trending)
   * once the latest daily edition dispatches finish fetching.
   */
  reRenderCurrentRoute() {
    const route = this.state.currentRoute || '';
    if (route.startsWith('article/')) {
      const slug = route.replace('article/', '').split('?')[0];
      this.renderArticleView(slug);
    } else if (route.startsWith('category/')) {
      const cat = route.replace('category/', '').split('?')[0];
      this.renderCategoryView(cat);
    } else if (route === 'trending') {
      this.renderCategoryView('trending');
    } else if (route === 'briefing') {
      this.renderBriefingView();
    } else if (!route || route === '/' || route === 'home') {
      this.renderHomeView();
    }
  }

  /**
   * Load Gemini-generated articles. Uses date-keyed cache (today's edition)
   * or triggers fresh 100-article generation pipeline with progress UI.
   */
  async loadGeminiArticles(isBackgroundSync = false) {
    // 1. First: fetch tiny meta (1.5 KB) with a tight timeout to get the live edition version tag
    let versionTag = '';
    try {
      const metaRes = await fetch('./data/daily-edition-meta.json?_t=' + Date.now(), {
        cache: 'no-store',
        signal: AbortSignal.timeout(4000)
      });
      if (metaRes.ok) {
        const meta = await metaRes.json();
        if (isBackgroundSync && this._fullEditionLoaded && meta.generatedAt && meta.generatedAt === this.state.lastEditionTimestamp) {
          return;
        }
        this.state.lastEditionTimestamp = meta.generatedAt || null;
        versionTag = meta.generatedAt || '';
        if (meta.trendingCount) {
          console.log(`[TRINITY] 🔥 ${meta.trendingCount} trending high-velocity dispatches active`);
        }
      }
    } catch { }

    const cacheSuffix = versionTag ? `?v=${encodeURIComponent(versionTag)}` : `?_t=${Date.now()}`;
    const applyLoadedEdition = (edition, fromFull = false) => {
      if (!fromFull && this._fullEditionLoaded && versionTag && versionTag === this._loadedFullVersion) {
        return;
      }
      this.state.aiArticles = edition;
      this.state.aiArticlesLoading = false;
      this.invalidateArticlesCache();
      this._fullEditionLoaded = !!fromFull;
      if (fromFull && versionTag) this._loadedFullVersion = versionTag;
      this.updateArticleCountBadge(edition.length);
      this.updateLiveEditionLabels();
      try {
        // Keep only a compact 30-story offline snapshot so we never freeze the phone main thread
        localStorage.setItem('trinity_ai_articles_v3', JSON.stringify(edition.slice(0, 30)));
      } catch { }
      this.startAutonomousLiveWatcher();
      // Do not interrupt an article view that is already hydrated unless full edition changed
      const curRoute = this.state.currentRoute || '';
      if (!curRoute.startsWith('article/') || !document.getElementById('readerProseContent')?.textContent?.trim()) {
        this.reRenderCurrentRoute();
      }
    };

    try {
      const idxRes = await fetch(`./data/daily-edition-index.json${cacheSuffix}`, {
        signal: AbortSignal.timeout(8000)
      });
      if (idxRes.ok) {
        const editionIdx = await idxRes.json();
        if (Array.isArray(editionIdx) && editionIdx.length > 0) {
          console.log(`[TRINITY] ⚡ Loaded ${editionIdx.length} dispatches via lightweight index`);
          applyLoadedEdition(editionIdx, false);
          return;
        }
      }
    } catch { }

    // Fallback: full daily-edition.json if lightweight index is unavailable
    try {
      const res = await fetch(`./data/daily-edition.json${cacheSuffix}`, {
        signal: AbortSignal.timeout(10000)
      });
      if (res.ok) {
        const edition = await res.json();
        if (Array.isArray(edition) && edition.length > 0) {
          console.log(`[TRINITY] ✅ Loaded ${edition.length} published daily edition dispatches`);
          applyLoadedEdition(edition, true);
          return;
        }
      }
    } catch (e) {
      console.log('[TRINITY] Notice: daily-edition fetch note, falling back to cache/library:', e.message);
    }

    // 2. Second: check browser local cache if previously generated
    const cached = this.geminiService.loadFromCache();
    if (cached && cached.length > 0) {
      this.state.aiArticles = cached;
      this.state.aiArticlesLoading = false;
      this.invalidateArticlesCache();
      const cacheAge = this.geminiService.getCacheAge();
      console.log(`[TRINITY] ✅ Loaded ${cached.length} AI articles from today's cache (${cacheAge})`);
      this.updateArticleCountBadge(cached.length);
      this.startAutonomousLiveWatcher();
      this.reRenderCurrentRoute();
      return;
    }

    // 3. Fallback: serve institutional ARTICLES library instantly
    this.state.aiArticles = ARTICLES;
    this.state.aiArticlesLoading = false;
    this.invalidateArticlesCache();
    this.updateArticleCountBadge(ARTICLES.length);
    this.startAutonomousLiveWatcher();
    this.reRenderCurrentRoute();
  }

  async ensureFullEditionLoaded() {
    if (this._fullEditionLoaded && Array.isArray(this.state.aiArticles) && this.state.aiArticles.some(a => a && a.content)) {
      return this.state.aiArticles;
    }
    this._fullEditionLoaded = false;
    if (this._fullEditionPromise) return this._fullEditionPromise;

    const versionTag = this.state.lastEditionTimestamp;
    const cacheSuffix = versionTag ? `?v=${encodeURIComponent(versionTag)}` : `?_t=${Date.now()}`;
    this._fullEditionPromise = (async () => {
      try {
        const res = await fetch(`./data/daily-edition.json${cacheSuffix}`);
        if (!res.ok) return this.state.aiArticles;
        const fullList = await res.json();
        if (!Array.isArray(fullList) || fullList.length === 0) return this.state.aiArticles;
        this.state.aiArticles = fullList;
        this._fullEditionLoaded = true;
        if (versionTag) this._loadedFullVersion = versionTag;
        this.invalidateArticlesCache();
        return fullList;
      } catch {
        return this.state.aiArticles;
      } finally {
        this._fullEditionPromise = null;
      }
    })();

    return this._fullEditionPromise;
  }

  /**
   * Autonomous Background Watcher:
   * Periodically checks data/daily-edition-meta.json.
   * If a newly generated edition arrives (via GitHub Actions, daemon, or server cron),
   * it hot-reloads the articles and updates the UI seamlessly without a full page reload!
   */
  startAutonomousLiveWatcher() {
    if (this._editionWatcherInterval) return;
    this._editionWatcherInterval = setInterval(async () => {
      try {
        const metaRes = await fetch(`./data/daily-edition-meta.json?_t=${Date.now()}`);
        if (!metaRes.ok) return;
        const meta = await metaRes.json();
        if (meta.generatedAt && meta.generatedAt !== this.state.lastEditionTimestamp) {
          console.log('[TRINITY AUTONOMOUS] ⚡ Newer edition detected:', meta.generatedAt);
          this._fullEditionLoaded = false;
          const v = `?v=${encodeURIComponent(meta.generatedAt)}`;
          let dataRes = await fetch(`./data/daily-edition-index.json${v}`);
          if (!dataRes.ok) dataRes = await fetch(`./data/daily-edition.json${v}`);
          if (dataRes.ok) {
            const freshArticles = await dataRes.json();
            if (Array.isArray(freshArticles) && freshArticles.length > 0) {
              this.state.lastEditionTimestamp = meta.generatedAt;
              this.state.aiArticles = freshArticles;
              this.invalidateArticlesCache();
              this.updateArticleCountBadge(freshArticles.length);
              if (!this.state.currentRoute || this.state.currentRoute === '/' || this.state.currentRoute === 'home') {
                this.renderHomeView();
              } else if (this.state.currentRoute === 'trending') {
                this.renderCategoryView('trending');
              }
            }
          }
        }
      } catch (err) {
        // Silent catch for background polling
      }
    }, 300000); // Check every 3 minutes
  }

  /**
   * Fired after each of the 10 sections completes generation.
   * Updates the progress bar and counter badge.
   */
  onGeminiProgress(sectionName, sectionCount, totalSoFar) {
    const sectionsCompleted = Math.ceil(totalSoFar / 10);
    this.showGenerationProgress(sectionsCompleted, 10, `${sectionName} (${totalSoFar} articles ready)`);
    this.updateArticleCountBadge(totalSoFar);
  }

  /**
   * Show/update the generation progress overlay (silent for regular users).
   */
  showGenerationProgress(completed, total, label) {
    const pct = Math.round((completed / total) * 100);
    console.log(`[TRINITY AI] Pipeline sync: ${pct}% (${completed}/${total} sections) — ${label}`);

    // Clean up any lingering overlay from previous versions
    const existing = document.getElementById('generationProgressOverlay');
    if (existing) existing.remove();

    // Only render visual popup if dev debug flag is explicitly enabled
    if (localStorage.getItem('trinity_dev_debug') === 'true') {
      let overlay = document.getElementById('generationProgressOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'generationProgressOverlay';
        overlay.className = 'gen-progress-overlay';
        document.body.appendChild(overlay);
      }
      overlay.innerHTML = `
        <div class="gen-progress-box">
          <div class="gen-progress-header">
            <span class="gen-progress-icon">${this.uiIcon('pulse', 16)}</span>
            <div>
              <div class="gen-progress-title">Syncing Editorial Pipeline</div>
              <div class="gen-progress-label">${label}</div>
            </div>
            <span class="gen-progress-pct">${pct}%</span>
          </div>
          <div class="gen-progress-bar-track">
            <div class="gen-progress-bar-fill" style="width: ${pct}%"></div>
          </div>
          <div class="gen-progress-sections">${completed}/${total} sections complete</div>
        </div>
      `;
      if (pct >= 100) {
        setTimeout(() => { overlay.remove(); }, 1800);
      }
    }
  }

  /**
   * Update the article count badge in the header.
   */
  updateArticleCountBadge(count) {
    const badge = document.getElementById('articleCountBadge');
    if (badge) badge.textContent = `${count} articles today`;
  }

  cleanProseContent(html, preserveCuratedLinks = false) {
    if (!html) return '';
    if (preserveCuratedLinks) {
      return String(html)
        .replace(/<p>\s*<\/p>/gi, '')
        .trim();
    }
    return String(html)
      .replace(/&lt;a[^>]*&gt;([\s\S]*?)&lt;\/a&gt;/gi, '$1')
      .replace(/<a[^>]*>([\s\S]*?)<\/a>/gi, '$1')
      .replace(/&lt;\/?a[^>]*&gt;/gi, '')
      .replace(/<\/?a[^>]*>/gi, '')
      .replace(/(?<!src=["'])https?:\/\/[^\s"'<>]+/gi, '')
      .replace(/target=["'][^"']*["']/gi, '')
      .replace(/href=["'][^"']*["']/gi, '')
      .replace(/<p>\s*<\/p>/gi, '')
      .trim();
  }

  escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /* ==================== Safe Author & Article Extraction Helpers ==================== */
  getSafeAuthor(author) {
    const rawName = author && typeof author === 'object' ? String(author.name || '').trim() : '';
    const isPlaceholderAiName = !rawName || rawName === 'TRINITY Editorial Desk' || rawName === 'Aarav Mehta';
    const resolvedName = isPlaceholderAiName ? 'TRINITY Editorial Desk' : rawName;
    const resolvedRole = (author && typeof author === 'object' && author.role && !author.role.includes('Correspondent')
      ? author.role
      : 'Institutional Financial Intelligence');
    return {
      name: resolvedName,
      role: resolvedRole,
      avatar: (author && typeof author === 'object' && author.avatar) || 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=150&auto=format&fit=crop&q=80'
    };
  }

  getSafeArticle(art) {
    if (!art || typeof art !== 'object') {
      return {
        id: 'dispatch-fallback',
        title: 'Institutional Alternative Asset Dispatch',
        subtitle: 'Comprehensive market intelligence on global capital flows and allocations.',
        category: 'Private Markets',
        readTime: '5 min read',
        image: 'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=900&auto=format&fit=crop&q=85',
        author: { name: 'Claire Moreau', role: 'Managing Director, Private Capital', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80' }
      };
    }
    return {
      ...art,
      title: art.title || 'Market Dispatch',
      subtitle: art.subtitle || art.description || '',
      category: art.category || 'Private Markets',
      image: art.image || 'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=900&auto=format&fit=crop&q=85',
      author: this.getSafeAuthor(art.author)
    };
  }

  /* ==================== Dynamic SEO & Schema Engine ==================== */
  updateSEO(options = {}) {
    const {
      title = 'TRINITY9 | Global Markets, Finance, India, Crypto, Tech & Sports',
      description = 'TRINITY9 delivers 24/7 global finance, markets, India, world, politics, crypto, stocks, tech, auto & sports coverage.',
      image = 'https://www.trinity9.online/assets/trinity9-og-share.jpg',
      type = 'website',
      article = null,
      canonicalUrl = null
    } = options;

    const cleanCanonical = canonicalUrl || (article
      ? `https://www.trinity9.online/news/${article.slug || article.id}.html`
      : 'https://www.trinity9.online/');

    document.title = title;

    const metaDesc = document.getElementById('meta-description');
    if (metaDesc) metaDesc.setAttribute('content', description);

    const canonical = document.getElementById('canonical-url');
    if (canonical) canonical.setAttribute('href', cleanCanonical);

    const ogTitle = document.getElementById('meta-og-title');
    if (ogTitle) ogTitle.setAttribute('content', title);

    const ogDesc = document.getElementById('meta-og-desc');
    if (ogDesc) ogDesc.setAttribute('content', description);

    const ogType = document.getElementById('meta-og-type');
    if (ogType) ogType.setAttribute('content', type);

    const ogUrl = document.getElementById('meta-og-url');
    if (ogUrl) ogUrl.setAttribute('content', cleanCanonical);

    const rawImg = image || 'https://www.trinity9.online/assets/trinity9-og-share.jpg';
    const resolvedOgImage = /^https?:\/\//i.test(rawImg)
      ? rawImg
      : `https://www.trinity9.online${rawImg.startsWith('/') ? '' : '/'}${rawImg}`;

    const ogImg = document.getElementById('meta-og-image');
    if (ogImg) ogImg.setAttribute('content', resolvedOgImage);

    const twTitle = document.getElementById('meta-tw-title');
    if (twTitle) twTitle.setAttribute('content', title);

    const twDesc = document.getElementById('meta-tw-desc');
    if (twDesc) twDesc.setAttribute('content', description);

    const twImg = document.getElementById('meta-tw-image');
    if (twImg) twImg.setAttribute('content', resolvedOgImage);

    const jsonLdScript = document.getElementById('json-ld-schema');
    if (jsonLdScript) {
      if (article) {
        const schemaData = {
          "@context": "https://schema.org",
          "@type": "NewsArticle",
          "headline": article.title,
          "description": article.metaDescription || article.subtitle || description,
          "image": [resolvedOgImage],
          "datePublished": article.publishedIso || article.date || new Date().toISOString(),
          "dateModified": article.publishedIso || new Date().toISOString(),
          "articleSection": article.category || "News",
          "keywords": Array.isArray(article.tags) ? article.tags.join(', ') : (article.category || "News"),
          "author": {
            "@type": "Person",
            "name": typeof article.author === 'string' ? article.author : (article.author?.name || "TRINITY Editorial Desk")
          },
          "publisher": {
            "@type": "Organization",
            "name": "TRINITY9",
            "logo": {
              "@type": "ImageObject",
              "url": "https://www.trinity9.online/logo.png"
            }
          },
          "mainEntityOfPage": {
            "@type": "WebPage",
            "@id": cleanCanonical
          }
        };
        jsonLdScript.textContent = JSON.stringify(schemaData, null, 2);
      } else {
        const schemaData = {
          "@context": "https://schema.org",
          "@type": "NewsMediaOrganization",
          "name": "TRINITY9",
          "url": "https://www.trinity9.online",
          "logo": "https://www.trinity9.online/assets/trinity9-mark.svg",
          "sameAs": [
            "https://x.com/Trinity9labs"
          ],
          "description": description
        };
        jsonLdScript.textContent = JSON.stringify(schemaData, null, 2);
      }
    }
  }

  goBackFromArticle(fallbackHash = '#/') {
    this._returningViaBack = true;
    if (this.routeHistoryStack.length > 1) {
      window.history.back();
    } else {
      window.location.hash = fallbackHash || '#/';
    }
  }

  goBackFromTicker(symbol = '', category = '') {
    this._returningViaBack = true;
    if (this.routeHistoryStack.length > 1) {
      window.history.back();
      return;
    }
    try {
      if (document.referrer && new URL(document.referrer).pathname.includes('sensex.html')) {
        window.history.back();
        return;
      }
    } catch { }
    const isIndiaConstituent = category === 'India' && symbol !== 'SENSEX' && symbol !== 'NIFTY50';
    if (isIndiaConstituent) {
      window.location.hash = '#/ticker/SENSEX';
      return;
    }
    const nextTab = category === 'Crypto' ? 'Crypto' : (category === 'India' ? 'India' : 'Stocks');
    this.state.chartsPrimaryTab = nextTab;
    try { localStorage.setItem('trinity_charts_primary_tab', nextTab); } catch { }
    window.location.hash = `#/charts/${nextTab.toLowerCase()}`;
  }

  /* ==================== Unified Multi-Page Routing Engine ==================== */
  handleRouting() {
    try {
      const rawHash = window.location.hash || '#/';
      const hash = rawHash.replace(/^#\/?/, '').trim(); // clean route
      const prevRoute = this.state.currentRoute;
      if (prevRoute !== null && prevRoute !== undefined && !prevRoute.startsWith('article/') && prevRoute !== hash) {
        this.scrollPositions[prevRoute] = window.scrollY;
      }
      if (!this.routeHistoryStack.length || this.routeHistoryStack[this.routeHistoryStack.length - 1] !== hash) {
        this.routeHistoryStack.push(hash);
        if (this.routeHistoryStack.length > 30) this.routeHistoryStack.shift();
      }
      this.state.currentRoute = hash;

      // Stop audio narration when changing pages
      this.stopAudioNarration();

      // Clean up article reading progress bar listener
      if (this._cleanupProgressBar) { this._cleanupProgressBar(); this._cleanupProgressBar = null; }

      const shouldRestore = !hash.startsWith('article/') &&
        (this._returningViaBack || (prevRoute && prevRoute.startsWith('article/'))) &&
        Number.isFinite(this.scrollPositions[hash]) &&
        this.scrollPositions[hash] > 0;
      const savedScrollY = shouldRestore ? this.scrollPositions[hash] : 0;
      this._returningViaBack = false;

      this._suppressScrollSave = true;
      window.scrollTo({ top: 0, behavior: 'instant' });


      // Update active nav indicators (sidebar links, mobile bottom tab bar, and hero card)
      document.querySelectorAll('#categoryNavMenu .sidebar-link, #categoryNavMenu .nav-link-btn, #mobileBottomNav .mobile-nav-item, .hero-swap-card').forEach(btn => {
        const routeAttr = btn.dataset.route || '';
        const isChartsMatch = (routeAttr === 'charts' || routeAttr === 'markets') && (hash === 'charts' || hash.startsWith('charts') || hash === 'markets' || hash.startsWith('markets'));
        const isTerminalMatch = (routeAttr === 'terminal' || routeAttr === 'search') && (hash === 'terminal' || hash.startsWith('terminal') || hash === 'search' || hash.startsWith('search'));
        const isSwapMatch = (routeAttr === 'swap' || routeAttr === 'bridge') && (hash === 'swap' || hash.startsWith('swap') || hash === 'bridge' || hash.startsWith('bridge'));
        const isMatch = (routeAttr === 'home' && (!hash || hash === '/' || hash === 'home')) ||
          isChartsMatch ||
          isTerminalMatch ||
          isSwapMatch ||
          (routeAttr && hash === routeAttr) ||
          (routeAttr && hash.startsWith(routeAttr));
        btn.classList.toggle('active', isMatch);
        if (isMatch) {
          btn.setAttribute('aria-current', 'page');
        } else {
          btn.removeAttribute('aria-current');
        }
      });

      // 13 Full-Page Routes
      if (!hash || hash === '/' || hash === 'home') {
        this.showView('viewHome');
        this.renderHomeView();
        this.updateSEO({
          title: "TRINITY9 | Global Markets, Finance, India, Crypto, Tech & Sports",
          description: "TRINITY9 delivers 24/7 global finance, markets, India, world, politics, crypto, stocks, tech, auto & sports coverage."
        });
      } else if (hash.startsWith('article/')) {
        const slug = hash.replace('article/', '').split('?')[0];
        this.showView('viewArticle');
        this.renderArticleView(slug);
      } else if (hash.startsWith('category/')) {
        const catSlug = hash.replace('category/', '').split('?')[0];
        this.showView('viewCategory');
        this.renderCategoryView(catSlug);
      } else if (hash === 'trending' || hash.startsWith('trending')) {
        this.showView('viewCategory');
        this.renderCategoryView('trending');
        this.updateSEO({
          title: "Trending News & Market Movers | TRINITY9",
          description: "Real-time trending news, market movers, and global catalysts."
        });
      } else if (hash === 'data' || hash.startsWith('data')) {
        this.showView('viewData');
        this.renderDataDashboardView();
        this.updateSEO({
          title: "World Money Flow, Stablecoin Liquidity & DeFi TVL | TRINITY9",
          description: "Live global equity and crypto market caps, Fear & Greed gauges, world indices, ETF flows, 30-day stablecoin supply, chain TVL, 24h protocol fees & central bank rates.",
          canonicalUrl: "https://www.trinity9.online/flows.html"
        });
      } else if (hash === 'wealth' || hash.startsWith('wealth') || hash === 'pulse' || hash.startsWith('pulse')) {
        this.showView('viewWealth');
        this.renderWealthView();
        this.updateSEO({
          title: "Real Wealth Check & Morning Market Card | TRINITY9",
          description: "Measure your salary, raise, or portfolio in Gold, USD, NIFTY 50, S&P 500 & Bitcoin and download your daily Morning Market Card.",
          canonicalUrl: "https://www.trinity9.online/wealth.html"
        });
      } else if (hash === 'research' || hash.startsWith('research')) {
        this.showView('viewResearch');
        this.renderResearchView();
        this.updateSEO({
          title: "Deep-Dive Research & Reports | TRINITY9",
          description: "Market research reports, macro models, and sector analysis from TRINITY9."
        });
      } else if (hash === 'live' || hash.startsWith('live')) {
        this.showView('viewLive');
        this.renderLiveStudioView();
        this.updateSEO({
          title: "24/7 Audio Broadcast | TRINITY9",
          description: "Live audio briefings and breaking market dispatches on TRINITY9."
        });
      } else if (hash === 'calendar' || hash.startsWith('calendar')) {
        this.showView('viewCalendar');
        this.renderCalendarView();
        this.updateSEO({
          title: "Macro Economic Calendar & Earnings | TRINITY9",
          description: "Central bank rate decisions, inflation prints, jobs reports, and major earnings events."
        });
      } else if (hash === 'quant' || hash.startsWith('quant')) {
        const hashQuery = hash.includes('?') ? hash.split('?')[1] : '';
        const qParams = new URLSearchParams(hashQuery);
        const pathSym = hash.startsWith('quant/') ? decodeURIComponent(hash.replace('quant/', '').split('?')[0]) : '';
        const pageParams = new URLSearchParams(window.location.search);
        const reqSym = qParams.get('symbol') || pathSym || pageParams.get('symbol') || '';
        this.showView('viewQuant');
        this.renderQuantView(reqSym);
        this.updateSEO({
          title: "Risk & Research — Swings, Worst Drops & Benchmarks | TRINITY9",
          description: "Understand how much any stock, index, or coin usually swings, its worst past drop, and how it compares with its benchmark.",
          canonicalUrl: "https://www.trinity9.online/quant.html"
        });
      } else if (hash === 'charts' || hash.startsWith('charts') || hash === 'markets' || hash.startsWith('markets')) {
        const subTab = (hash.split('/')[1] || '').split('?')[0].toLowerCase();
        if (subTab === 'stocks') this.state.chartsPrimaryTab = 'Stocks';
        else if (subTab === 'india') this.state.chartsPrimaryTab = 'India';
        else if (subTab === 'crypto') this.state.chartsPrimaryTab = 'Crypto';
        try { localStorage.setItem('trinity_charts_primary_tab', this.state.chartsPrimaryTab || 'Crypto'); } catch { }
        const hashQuery = hash.includes('?') ? hash.split('?')[1] : '';
        const reqChartSym = (new URLSearchParams(hashQuery).get('symbol') || '').trim().toUpperCase();
        if (reqChartSym) {
          if (reqChartSym === '^BSESN') this.state.terminalActiveSymbol = 'SENSEX';
          else if (reqChartSym === '^NSEI') this.state.terminalActiveSymbol = 'NIFTY50';
          else this.state.terminalActiveSymbol = reqChartSym;
        }
        this.showView('viewMarkets');
        this.renderMarketsView();
        this.updateSEO({
          title: "Markets & Charts — Live Quotes, RSI & Screener | TRINITY9",
          description: "Live prices, interactive charts, RSI, moving averages, volume, top gainers, and watchlists across Crypto, US Stocks & India."
        });
      } else if (hash.startsWith('ticker/')) {
        const symbol = hash.replace('ticker/', '').split('?')[0];
        this.showView('viewTicker');
        this.renderTickerView(symbol);
      } else if (hash.startsWith('wire')) {
        this.showView('viewWire');
        this.renderWireView();
        this.updateSEO({
          title: "Live Breaking Wire | TRINITY9",
          description: "Real-time news and market updates across India, World, Policy, and Equities."
        });
      } else if (hash === 'perspectives' || hash.startsWith('perspectives')) {
        this.showView('viewPerspectives');
        this.renderPerspectivesView();
        this.updateSEO({
          title: "Perspectives & Analysis | TRINITY9",
          description: "Opinion columns and strategic macro commentary from TRINITY9 writers."
        });
      } else if (hash.startsWith('perspective/')) {
        const id = hash.replace('perspective/', '').split('?')[0];
        this.showView('viewPerspectiveDetail');
        this.renderPerspectiveDetailView(id);
      } else if (hash.startsWith('briefing') || hash.startsWith('newsletter')) {
        this.showView('viewBriefing');
        this.renderBriefingView();
        this.updateSEO({
          title: "Daily Morning Briefing | TRINITY9",
          description: "Today's top 10 curated global news and market dispatches from TRINITY9."
        });
      } else if (hash.startsWith('private-markets') || hash.startsWith('bureaus')) {
        this.showView('viewPrivateMarkets');
        this.renderPrivateMarketsView();
        this.updateSEO({
          title: "Private Markets & Capital | TRINITY9",
          description: "Coverage of private equity, venture capital, private credit, and alternative assets."
        });
      } else if (hash.startsWith('saved')) {
        this.showView('viewSaved');
        this.renderSavedView();
        this.updateSEO({
          title: "Saved Reading List | TRINITY9",
          description: "Your saved articles and market dispatches on TRINITY9."
        });
      } else if (hash === 'terminal' || hash.startsWith('terminal') || hash === 'search' || hash.startsWith('search')) {
        this.showView('viewTerminal');
        const urlParams = new URLSearchParams(hash.includes('?') ? hash.split('?')[1] : '');
        const query = urlParams.get('q') || (hash.startsWith('search/') ? decodeURIComponent(hash.replace('search/', '')) : (hash.startsWith('terminal/') ? decodeURIComponent(hash.replace('terminal/', '')) : ''));
        this.renderAITerminalView(query);
        this.updateSEO({
          title: "AI Market Terminal & Search | TRINITY9",
          description: "Search TRINITY9 dispatches, analyze market assets, and explore live quotes."
        });
      } else if (hash.startsWith('settings')) {
        this.showView('viewSettings');
        this.renderSettingsView();
        this.updateSEO({
          title: "Journal Settings | TRINITY9",
          description: "Customize reader telemetry, theme preferences, and data feed settings."
        });
      } else if (hash === 'labs' || hash.startsWith('labs')) {
        this.showView('viewLegal');
        this.renderLabsView();
      } else if (['about', 'contact', 'privacy', 'terms', 'disclaimer'].includes(hash)) {
        this.showView('viewLegal');
        this.renderLegalView(hash);
      } else {
        this.showView('viewHome');
        this.renderHomeView();
        this.updateSEO({
          title: "TRINITY9 | Global Markets, Finance, India, Crypto, Tech & Sports",
          description: "TRINITY9 delivers 24/7 global finance, markets, India, world, politics, crypto, stocks, tech, auto & sports coverage."
        });
      }

      if (savedScrollY > 0) {
        requestAnimationFrame(() => {
          window.scrollTo({ top: savedScrollY, behavior: 'instant' });
          setTimeout(() => {
            window.scrollTo({ top: savedScrollY, behavior: 'instant' });
            this._suppressScrollSave = false;
          }, 80);
        });
      } else {
        this._suppressScrollSave = false;
      }
    } catch (err) {
      this._suppressScrollSave = false;
      console.error('[TRINITY ROUTER ERROR]', err);
    }
  }

  showView(viewId) {
    if (viewId !== 'viewData') {
      this.stopTelemetryAutoRefresh();
    }
    document.querySelectorAll('.app-page-view').forEach(v => {
      v.classList.toggle('hidden', v.id !== viewId);
    });
  }

  navigate(route) {
    const cleanRoute = (route || '').replace(/^#\/?/, '').trim();
    const targetHash = `#/${cleanRoute}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      this.handleRouting();
    }
  }

  /* ==================== PAGE VIEW 1: Home Cover View (Morning Briefing per Upgrade Brief) ==================== */
  initGlobalImageFallback() {
    document.addEventListener('error', (e) => {
      const img = e.target;
      if (!img || img.tagName !== 'IMG') return;
      if (!img.dataset.fallbackApplied) {
        img.dataset.fallbackApplied = '1';
        img.src = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=900&auto=format&fit=crop&q=80';
      } else if (img.dataset.fallbackApplied === '1') {
        img.dataset.fallbackApplied = '2';
        img.style.opacity = '0';
      }
    }, true);
  }

  initCookieNotice() {
    // Personalized ad consent in EEA/UK/CH is handled via Google AdSense Privacy & Messaging (IAB TCF CMP).
    // Clean up legacy implied-consent bar if cached DOM contains it.
    try {
      const legacyBar = document.getElementById('cookieConsentBar');
      if (legacyBar) legacyBar.classList.add('hidden');
    } catch { }
  }

  openPrivacyChoices() {
    try {
      if (window.googlefc && typeof window.googlefc.showRevocationMessage === 'function') {
        window.googlefc.showRevocationMessage();
        return;
      }
      if (window.googlefc && Array.isArray(window.googlefc.callbackQueue)) {
        window.googlefc.callbackQueue.push(() => {
          if (window.googlefc && typeof window.googlefc.showRevocationMessage === 'function') {
            window.googlefc.showRevocationMessage();
          } else {
            this.navigate('privacy');
          }
        });
        return;
      }
    } catch { }
    this.navigate('privacy');
    this.showToast('Manage privacy & ad personalization settings below');
  }

  renderLabsView() {
    const container = document.getElementById('legalPageContainer');
    if (!container) return;
    container.classList.add('labs-wide');
    this.updateSEO({
      title: 'Trinity9Labs — AI-Native Software & Product Studio | TRINITY9',
      description: 'Trinity9Labs builds fast 0-to-1 web apps, AI automation pipelines, and real-time financial & consumer terminals — founded by Tanvir Khan.',
      canonicalUrl: 'https://www.trinity9.online/labs.html'
    });
    container.innerHTML = renderLabsViewHtml({ standalone: false });
    wireLabsInteractions(container, (msg) => this.showToast?.(msg));
  }

  renderLegalView(page) {
    const container = document.getElementById('legalPageContainer');
    if (!container) return;
    container.classList.remove('labs-wide');

    const pages = {
      about: {
        title: 'About TRINITY9',
        subtitle: 'Truth. Clarity. Perspective. — 24/7 Global News & Market Intelligence',
        body: `
          <p><strong>TRINITY9</strong> (<code>trinity9.online</code>) is an independent global digital newsroom and market intelligence desk built to deliver fast, verified, and readable reporting without clickbait clutter.</p>
          <h3>Our Coverage &amp; Tools</h3>
          <ul>
            <li><strong>Global News Desks:</strong> Breaking coverage across India, World &amp; Politics, Business &amp; Markets, Crypto &amp; Digital Assets, Tech &amp; AI, Cricket &amp; Sports, Auto, and Education.</li>
            <li><strong>Markets &amp; Telemetry:</strong> Live multi-asset <em>Pro Screener &amp; Charts</em>, <em>World Money Flow &amp; Data</em>, rolling <em>Macro Calendar</em>, <em>Executive Briefing</em>, and the interactive <em>Real Wealth Check &amp; Morning Market Card</em>.</li>
          </ul>
          <h3>Editorial Standards &amp; Independence</h3>
          <p>Our publication pipeline monitors live international wires and market telemetry continuously, synthesizing primary events into original structured briefings with verified public-domain or properly licensed photography.</p>
          <p>All journalism and telemetry is strictly informational and does not constitute investment, legal, or tax advice. Reader-supported partner links are always labeled <em>Sponsored</em> with transparent disclosure.</p>
          <h3>Ownership, Social &amp; Contact</h3>
          <p>Follow live dispatches on X at <a href="https://x.com/Trinity9labs" target="_blank" rel="noopener noreferrer">@Trinity9labs</a>, or write directly to our editorial desk at <a href="mailto:tanizcoldz@gmail.com">tanizcoldz@gmail.com</a> for tips, corrections, or partnerships.</p>
        `
      },
      privacy: {
        title: 'Privacy Policy',
        subtitle: 'Effective Date: December 2026 · TRINITY9 (trinity9.online)',
        body: `
          <p>Your privacy is important to <strong>TRINITY9</strong> (<code>https://www.trinity9.online</code>). This policy describes what browser data is stored, how advertising and analytics work, and how visitors manage consent.</p>
          <h3>1. Local Browser Storage</h3>
          <p>TRINITY9 uses browser <code>localStorage</code> solely on your device to store your Light/Dark theme preference, saved dispatches, watchlist symbols, portfolio tracker entries, and active chart tab. This data stays in your browser and is not sold.</p>
          <h3>2. Google AdSense, Certified CMP, Cookies, Web Beacons &amp; IP Addresses</h3>
          <p>We use <strong>Google AdSense</strong> (publisher ID <code>ca-pub-3875311247701868</code>) to serve advertisements and <strong>Vercel Web Analytics</strong> for aggregate, cookieless traffic measurement. To serve, personalize, cap frequency, measure performance, and prevent invalid ad traffic, Google and third-party vendors may collect or read data via <strong>cookies</strong>, <strong>web beacons</strong> (pixel tags), <strong>device identifiers</strong>, and <strong>IP addresses</strong>.</p>
          <p>Read Google&rsquo;s disclosure directly: <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">How Google uses data when you use our partners&rsquo; sites or apps</a>.</p>
          <p>For visitors in the <strong>European Economic Area (EEA), the UK, and Switzerland</strong> (and applicable US regions), ad-personalization consent is collected and managed through Google&rsquo;s <strong>AdSense Privacy &amp; Messaging</strong> IAB TCF-certified Consent Management Platform before personalized ads are served.</p>
          <h3>3. Manage or Change Your Privacy Choices</h3>
          <p>You can review or withdraw consent using the control below (when active in your region), or manage ad personalization at <a href="https://adssettings.google.com" target="_blank" rel="noopener">Google Ads Settings</a> and <a href="https://www.aboutads.info" target="_blank" rel="noopener">www.aboutads.info</a>.</p>
          <p><button type="button" class="btn-scrape-now" onclick="window.trinityApp?.openPrivacyChoices()">Manage Privacy &amp; Ad Consent</button></p>
          <h3>4. Requests &amp; Contact</h3>
          <p>You may request information, deletion, or opt-out assistance at any time by contacting <a href="mailto:tanizcoldz@gmail.com">tanizcoldz@gmail.com</a>. Read also our <a href="/editorial-policy.html">Editorial Policy</a>.</p>
        `
      },
      terms: {
        title: 'Terms of Service',
        subtitle: 'Effective Date: December 2026 · TRINITY9 (trinity9.online)',
        body: `
          <p>By accessing <code>https://www.trinity9.online</code>, you agree to be bound by these Terms of Service and all applicable laws.</p>
          <h3>1. Use of Content</h3>
          <p>All articles, briefings, charts, and layouts published on TRINITY9 are provided for personal, non-commercial informational reading. Automated scraping or republication without permission is prohibited.</p>
          <h3>2. Third-Party Links &amp; Data</h3>
          <p>TRINITY9 may display market telemetry, feeds, or links to third-party services. We are not responsible for the availability or content of external websites.</p>
          <h3>3. Limitation of Liability</h3>
          <p>TRINITY9 is provided on an "as-is" and "as-available" basis without warranties of any kind.</p>
        `
      },
      disclaimer: {
        title: 'Editorial & Financial Disclaimer',
        subtitle: 'Important Notice for Readers',
        body: `
          <p><strong>IMPORTANT DISCLAIMER:</strong> All news dispatches, live market feeds, interactive tools (including the Real Wealth Check &amp; Morning Market Card), linked sites, social media accounts, and commentary across <strong>TRINITY9</strong> (<code>https://www.trinity9.online</code>) are provided solely for <strong>general informational and educational purposes only</strong>, compiled from third-party and public data sources.</p>
          <p>TRINITY9 makes no warranties of any kind regarding accuracy, completeness, or real-time timeliness. No part of our content constitutes financial, investment, legal, tax, or professional advice, nor is any material a solicitation or offer. Trading and investing involve major risk of loss; always conduct your own independent research and consult a licensed advisor before making any decision. Any reliance on content from TRINITY9 is solely at your own risk and discretion.</p>
        `
      },
      contact: {
        title: 'Contact & Corrections',
        subtitle: 'Reach the TRINITY9 Editorial & Partnerships Desk',
        body: `
          <p>We welcome news tips, correction requests, DMCA/copyright notices, and advertising inquiries.</p>
          <ul>
            <li><strong>X (Twitter)</strong>: <a href="https://x.com/Trinity9labs" target="_blank" rel="noopener noreferrer">@Trinity9labs</a></li>
            <li><strong>Editorial &amp; Corrections</strong>: <a href="mailto:tanizcoldz@gmail.com">tanizcoldz@gmail.com</a></li>
            <li><strong>Website</strong>: <a href="https://www.trinity9.online">https://www.trinity9.online</a></li>
          </ul>
          <p>For urgent correction or takedown requests, please include the exact article URL and supporting details in your email.</p>
        `
      }
    };

    const doc = pages[page] || pages.about;
    this.updateSEO({
      title: `${doc.title} | TRINITY9`,
      description: doc.subtitle
    });

    container.innerHTML = `
      <div class="legal-card">
        <div class="legal-kicker">TRINITY9 &bull; TRUST &amp; COMPLIANCE</div>
        <h1 class="legal-title">${doc.title}</h1>
        <p class="legal-subtitle">${doc.subtitle}</p>
        <div class="legal-body">${doc.body}</div>
        <div class="legal-nav-links">
          <a href="#/about">About</a>
          <a href="#/labs">Trinity9Labs</a>
          <a href="#/privacy">Privacy Policy</a>
          <a href="#/terms">Terms of Service</a>
          <a href="#/disclaimer">Disclaimer</a>
          <a href="#/contact">Contact</a>
          <a href="#/">&larr; Back to Home</a>
        </div>
      </div>
    `;
  }

  renderHomeView() {
    this.renderBreakingTicker();
    this.renderMarketSnapshot();
    this.renderWebStories();
    this.renderTrendingFilterBar();
    this.renderDaily10Cards();
    this.renderRailMarketsPulse();
    this.renderRailBreakingWire();
    this.renderRailCricketWidget();
    this.renderBriefingCalendar();
    this.renderHomeAds();
    this.renderMacroRadar();
    this.renderPerspectivesList();
    this.syncHomeDisclosureDefaults();
  }

  syncHomeDisclosureDefaults() {
    if (this._disclosuresInitialized) return;
    this._disclosuresInitialized = true;
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    const snapEl = document.getElementById('homeSnapshotDetails');
    const cbEl = document.getElementById('homeCentralBanksDetails');
    if (snapEl) snapEl.open = isDesktop;
    if (cbEl) cbEl.open = isDesktop;
  }

  getTelemetryFreshnessBadge(lt, sourceLabel = 'Yahoo / FRED') {
    const updatedIso = lt?.updatedAt || this.state?.lastEditionTimestamp || null;
    if (!updatedIso) return `${sourceLabel} · Reference`;
    const ms = new Date(updatedIso).getTime();
    if (!Number.isFinite(ms)) return `${sourceLabel} · Reference`;
    const ageMin = Math.max(0, Math.round((Date.now() - ms) / 60_000));
    const timeStr = new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const stateTxt = ageMin <= 30 ? 'Live' : 'Delayed';
    return `${stateTxt} · Updated ${timeStr} · ${sourceLabel}`;
  }

  renderDailyBriefBanner() {
    const container = document.getElementById('dailyBriefBanner');
    if (!container) return;

    const all = this.getAllArticles();
    if (!all.length) {
      container.innerHTML = '';
      return;
    }

    // Pick up to 5 diverse top stories across desks for a 60-second scan
    const preferredOrder = [
      'indian-markets',
      'stocks-and-equities',
      'crypto-and-digital-assets',
      'macro-and-banking',
      'india',
      'world',
      'ai-and-frontier-tech',
      'cricket-and-sports',
      'energy-and-commodities'
    ];
    const picked = [];
    const usedIds = new Set();

    for (const slug of preferredOrder) {
      if (picked.length >= 5) break;
      const match = all.find(a => a.categorySlug === slug && !usedIds.has(a.id));
      if (match) {
        picked.push(match);
        usedIds.add(match.id);
      }
    }
    for (const a of all) {
      if (picked.length >= 5) break;
      if (!usedIds.has(a.id)) {
        picked.push(a);
        usedIds.add(a.id);
      }
    }

    this._dailyBriefStories = picked;
    const isCollapsed = localStorage.getItem('trinity_daily_brief_collapsed') === '1';
    const todayLabel = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

    container.innerHTML = `
      <div class="daily-brief-head">
        <div class="daily-brief-title-wrap">
          <span class="daily-brief-kicker">60-SECOND DAILY BRIEF</span>
          <span class="daily-brief-date">${todayLabel} &bull; India + Global</span>
        </div>
        <div class="daily-brief-actions">
          <button class="daily-brief-listen-btn" onclick="window.trinityApp.play60SecondBrief()" title="Listen to 60-Second Audio Brief">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            <span>Listen (60s)</span>
          </button>
          <button class="daily-brief-toggle-btn" onclick="window.trinityApp.toggleDailyBrief()" title="${isCollapsed ? 'Expand' : 'Collapse'}">
            ${isCollapsed ? 'Show Brief' : 'Minimize'}
          </button>
        </div>
      </div>
      ${isCollapsed ? '' : `
        <div class="daily-brief-grid">
          ${picked.map((a, idx) => `
            <a href="#/article/${a.slug || a.id}" class="daily-brief-item">
              <div class="daily-brief-item-top">
                <span class="daily-brief-num">0${idx + 1}</span>
                <span class="daily-brief-cat">${this.escapeHtml(a.category || 'Brief')}</span>
              </div>
              <div class="daily-brief-headline">${this.escapeHtml(a.title)}</div>
            </a>
          `).join('')}
        </div>
      `}
    `;
  }

  toggleDailyBrief() {
    const next = localStorage.getItem('trinity_daily_brief_collapsed') === '1' ? '0' : '1';
    localStorage.setItem('trinity_daily_brief_collapsed', next);
    this.renderDailyBriefBanner();
  }

  play60SecondBrief() {
    const stories = this._dailyBriefStories || [];
    if (!stories.length) return;
    const script = [
      'Welcome to the TRINITY9 60-Second Daily Brief. Here are today’s top five developments across India and Global markets.',
      ...stories.map((s, i) => `Number ${i + 1}, ${s.category || 'News'}: ${s.title}. ${s.subtitle || ''}`)
    ].join(' ');
    audioService.speakText(script, 'TRINITY9 60-SECOND BRIEF');
  }

  formatRelativeAge(iso) {
    if (!iso) return '';
    const ms = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(ms) || ms < 0) return '';
    const mins = Math.floor(ms / 60000);
    if (mins < 2) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  }

  updateLiveEditionLabels() {
    const latestIso = this.state.lastEditionTimestamp || this.getAllArticles()[0]?.publishedIso || null;
    const age = this.formatRelativeAge(latestIso);
    const label = age ? `LIVE · Updated ${age}` : 'LIVE EDITION';
    const topEl = document.getElementById('liveEditionTimestamp');
    if (topEl) topEl.textContent = label;
    const badgeEl = document.getElementById('autonomousSyncStatusText');
    if (badgeEl) badgeEl.textContent = label;
  }

  stepBreakingTicker(delta = 1) {
    const items = this._breakingItems || [];
    if (!items.length) return;
    this._breakingIdx = ((this._breakingIdx || 0) + delta + items.length) % items.length;
    this.paintBreakingTickerItem();
  }

  paintBreakingTickerItem() {
    const track = document.getElementById('breakingTickerTrack');
    const items = this._breakingItems || [];
    if (!track || !items.length) return;
    const idx = (this._breakingIdx || 0) % items.length;
    const a = items[idx];
    const age = this.formatRelativeAge(a.publishedIso);
    const deskName = (a.category || 'Breaking').split('&')[0].trim();
    const ageHtml = age ? `<span class="breaking-ticker-age">&middot; ${this.escapeHtml(age)}</span>` : '';
    track.innerHTML = `
      <a href="#/article/${a.slug || a.id}" class="breaking-ticker-link" title="${this.escapeHtml(a.title)}">
        <span class="breaking-ticker-cat">${this.escapeHtml(deskName)}</span>
        <span class="breaking-sep">&middot;</span>
        <span class="breaking-ticker-link-title">${this.escapeHtml(a.title)}</span>
        ${ageHtml}
      </a>
      <div class="breaking-ticker-controls" aria-label="Switch breaking headline">
        <button type="button" class="breaking-nav-btn" aria-label="Previous breaking headline" onclick="window.trinityApp?.stepBreakingTicker(-1)">&lsaquo;</button>
        <button type="button" class="breaking-nav-btn" aria-label="Next breaking headline" onclick="window.trinityApp?.stepBreakingTicker(1)">&rsaquo;</button>
      </div>
    `;
  }

  renderBreakingTicker() {
    const track = document.getElementById('breakingTickerTrack');
    if (!track) return;
    const all = this.getAllArticles();
    const top = all.filter(a => a.isTrending).slice(0, 8);
    const items = top.length > 0 ? top : all.slice(0, 8);
    if (items.length === 0) return;

    this._breakingItems = items;
    if ((this._breakingIdx || 0) >= items.length) this._breakingIdx = 0;
    this.paintBreakingTickerItem();

    const bar = document.getElementById('breakingTickerBar');
    if (bar && !bar.dataset.hoverBound) {
      bar.dataset.hoverBound = '1';
      bar.addEventListener('mouseenter', () => { this._breakingPaused = true; });
      bar.addEventListener('mouseleave', () => { this._breakingPaused = false; });
      bar.addEventListener('focusin', () => { this._breakingPaused = true; });
      bar.addEventListener('focusout', () => { this._breakingPaused = false; });
    }
    if (this._breakingCycleTimer) clearInterval(this._breakingCycleTimer);
    if (items.length > 1) {
      this._breakingCycleTimer = setInterval(() => {
        if (!this._breakingPaused && document.visibilityState !== 'hidden') {
          this.stepBreakingTicker(1);
        }
      }, 7000);
    }
  }

  renderWebStories() {
    const strip = document.getElementById('webStoriesStrip');
    if (!strip) return;

    const visualSlugs = new Set(['stocks-and-equities', 'crypto-and-digital-assets', 'ai-and-frontier-tech', 'cricket-and-sports', 'trending']);
    const all = this.getAllArticles();
    let stories = all.filter(a => visualSlugs.has(a.categorySlug) && a.image).slice(0, 10);
    if (stories.length < 6) stories = all.filter(a => a.image).slice(0, 10);

    this._webStoriesList = stories;
    strip.innerHTML = stories.map((s, idx) => `
      <div class="web-story-card" onclick="window.trinityApp.openWebStory(${idx})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();window.trinityApp.openWebStory(${idx});}" role="button" tabindex="0">
        <img src="${s.image}" alt="${this.escapeHtml(s.title)}" loading="lazy" decoding="async">
        <div class="web-story-overlay">
          <div class="web-story-cat">${s.category || 'Story'}</div>
          <div class="web-story-title">${s.title}</div>
        </div>
      </div>
    `).join('');
  }

  scrollWebStories(dir = 1) {
    const strip = document.getElementById('webStoriesStrip');
    if (!strip) return;
    strip.scrollBy({ left: dir * 340, behavior: 'smooth' });
  }

  openWebStory(index = 0) {
    if (!this._webStoriesList || !this._webStoriesList.length) {
      const all = this.getAllArticles();
      this._webStoriesList = all.filter(a => a.image).slice(0, 10);
    }
    const stories = this._webStoriesList || [];
    if (!stories.length) return;
    this._webStoryIdx = Math.max(0, Math.min(index, stories.length - 1));
    const modal = document.getElementById('webStoryModal');
    if (modal) modal.classList.remove('hidden');
    if (!this._webStoryKeyBound) {
      this._webStoryKeyBound = true;
      document.addEventListener('keydown', (e) => {
        const m = document.getElementById('webStoryModal');
        if (!m || m.classList.contains('hidden')) return;
        if (e.key === 'Escape') this.closeWebStory();
        else if (e.key === 'ArrowRight') this.navWebStory(1);
        else if (e.key === 'ArrowLeft') this.navWebStory(-1);
      });
    }
    this.renderActiveWebStory();
  }

  navWebStory(delta) {
    const stories = this._webStoriesList || [];
    if (!stories.length) return;
    this._webStoryIdx = (this._webStoryIdx + delta + stories.length) % stories.length;
    this.renderActiveWebStory();
  }

  closeWebStory() {
    const modal = document.getElementById('webStoryModal');
    if (modal) modal.classList.add('hidden');
  }

  renderActiveWebStory() {
    const frame = document.getElementById('webStoryFrame');
    const stories = this._webStoriesList || [];
    const story = stories[this._webStoryIdx];
    if (!frame || !story) return;

    const segs = stories.map((_, i) => `<div class="web-story-progress-seg ${i <= this._webStoryIdx ? 'active' : ''}"></div>`).join('');
    frame.innerHTML = `
      <img src="${story.image}" alt="${this.escapeHtml(story.title)}" class="web-story-bg">
      <div class="web-story-frame-overlay">
        <div>
          <div class="web-story-progress-row">${segs}</div>
          <div class="web-story-top-bar">
            <span style="font-family:var(--font-mono);font-size:0.68rem;font-weight:800;color:#f4f4f5;letter-spacing:0.06em;text-transform:uppercase;">${story.category || 'TRINITY'}</span>
            <button class="web-story-close-btn" onclick="window.trinityApp.closeWebStory()" aria-label="Close">&times;</button>
          </div>
        </div>
        <div>
          <h3 style="font-family:var(--font-serif);font-size:1.25rem;font-weight:700;color:#fff;line-height:1.25;margin:0 0 0.5rem;">${story.title}</h3>
          <p style="font-size:0.8rem;color:rgba(255,255,255,0.85);line-height:1.4;margin:0;">${(story.subtitle || '').slice(0, 140)}</p>
          <a href="#/article/${story.slug || story.id}" onclick="window.trinityApp.closeWebStory()" class="web-story-read-btn">Read Full Story &rarr;</a>
          <div class="web-story-nav-row">
            <button class="web-story-nav-btn" onclick="window.trinityApp.navWebStory(-1)">&larr; Prev</button>
            <button class="web-story-nav-btn" onclick="window.trinityApp.navWebStory(1)">Next &rarr;</button>
          </div>
        </div>
      </div>
    `;
  }

  renderRailCricketWidget() {
    const container = document.getElementById('railCricketWidget');
    if (!container) return;
    const all = this.getAllArticles();
    const sports = all.filter(a => a.categorySlug === 'cricket-and-sports').slice(0, 5);
    if (sports.length === 0) {
      container.innerHTML = `<div style="color: var(--text-muted); font-size: 0.78rem;">No sports updates yet.</div>`;
      return;
    }
    container.innerHTML = sports.map((item, idx) => `
      <a href="#/article/${item.slug || item.id}" class="rail-wire-item">
        <span class="rail-wire-rank">${String(idx + 1).padStart(2, '0')}</span>
        <div>
          <div class="rail-wire-title">${item.title}</div>
        </div>
      </a>
    `).join('');
    this.renderLiveCricketScoreStrip('railCricketScoreBox', true);
  }

  parseCricketScoreSide(rawSide) {
    const isBatting = /\*/.test(rawSide || '');
    const clean = String(rawSide || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
    const scoreMatch = clean.match(/^(.*?)(\s+\d[\d\/&d,\s]*)$/);
    if (scoreMatch) {
      return { team: scoreMatch[1].trim(), score: scoreMatch[2].trim(), isBatting };
    }
    return { team: clean, score: '', isBatting };
  }

  async fetchImportantCricketMatches() {
    const now = Date.now();
    if (this._cricketScoreCache && (now - this._cricketScoreCache.fetchedAt) < 180_000) {
      return this._cricketScoreCache.matches;
    }
    try {
      if (typeof sessionStorage !== 'undefined') {
        const stored = JSON.parse(sessionStorage.getItem('trinity_cricket_cache_v1') || 'null');
        if (stored && Array.isArray(stored.matches) && (now - stored.fetchedAt) < 180_000) {
          this._cricketScoreCache = stored;
          return stored.matches;
        }
      }
    } catch { }
    if (this._cricketScoreInFlight) return this._cricketScoreInFlight;

    const excludeRe = /\b(under-?19s?|u19|u-19|province|region|academy|club|xi\b|emerg|a\s+team|invitational|challenger|strikers|ke veer|tiigers|singams|bauhinia|jade jets|warm-?up|tour match)\b/i;
    const majorTeamsRe = /\b(india|australia|england|new zealand|south africa|pakistan|sri lanka|west indies|bangladesh|afghanistan|royal challengers|mumbai indians|chennai super kings|kolkata knight riders|gujarat titans|rajasthan royals|sunrisers hyderabad|delhi capitals|punjab kings|lucknow super giants|up warriorz)\b/i;

    this._cricketScoreInFlight = (async () => {
      try {
        const res = await fetch('/api/wire?url=' + encodeURIComponent('https://static.cricinfo.com/rss/livescores.xml'), {
          signal: AbortSignal.timeout(4500)
        });
        if (!res.ok) return [];
        const xmlText = await res.text();
        if (!xmlText || xmlText.includes('<error>')) return [];

        const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
        const items = Array.from(doc.querySelectorAll('item'));
        const matches = [];

        for (const item of items) {
          const title = (item.querySelector('title')?.textContent || '').replace(/\s+/g, ' ').trim();
          const link = (item.querySelector('link')?.textContent || '').trim();
          if (!title || !title.includes(' v ')) continue;
          if (excludeRe.test(title) || !majorTeamsRe.test(title)) continue;

          const parts = title.split(/\s+v\s+/);
          if (parts.length !== 2) continue;
          const sideA = this.parseCricketScoreSide(parts[0]);
          const sideB = this.parseCricketScoreSide(parts[1]);
          const isLive = Boolean(sideA.score || sideB.score || sideA.isBatting || sideB.isBatting);
          const safeLink = /^https?:\/\//i.test(link) ? link : '';

          matches.push({ title, link: safeLink, sideA, sideB, isLive });
        }

        matches.sort((a, b) => Number(b.isLive) - Number(a.isLive));
        const top = matches.slice(0, 4);
        this._cricketScoreCache = { fetchedAt: Date.now(), matches: top };
        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem('trinity_cricket_cache_v1', JSON.stringify(this._cricketScoreCache));
          }
        } catch { }
        return top;
      } catch {
        return [];
      } finally {
        this._cricketScoreInFlight = null;
      }
    })();

    return this._cricketScoreInFlight;
  }

  ensureCricketAutoRefresh() {
    if (this._cricketAutoRefreshTimer) return;
    const refreshIfVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const route = (this.state.currentRoute || '').toLowerCase();
      const onHome = !route || route === '/' || route === 'home';
      const onSportsCat = route === 'category/cricket-and-sports';
      if (!onHome && !onSportsCat) return;

      if (onSportsCat && document.getElementById('categoryCricketScoreStrip')) {
        this.renderLiveCricketScoreStrip('categoryCricketScoreStrip');
        return;
      }
      if (onHome) {
        if (document.getElementById('railCricketScoreBox')) {
          this.renderLiveCricketScoreStrip('railCricketScoreBox', true);
        }
        if (this.state.homeCategoryFilter === 'cricket-and-sports' && document.getElementById('homeCricketScoreStrip')) {
          this.renderLiveCricketScoreStrip('homeCricketScoreStrip');
        }
      }
    };
    this._cricketAutoRefreshTimer = setInterval(refreshIfVisible, 90000);
    document.addEventListener('visibilitychange', refreshIfVisible);
  }

  async renderLiveCricketScoreStrip(containerId, compact = false) {
    this.ensureCricketAutoRefresh();
    const el = document.getElementById(containerId);
    if (!el) return;
    try {
      const matches = await this.fetchImportantCricketMatches();
      const target = document.getElementById(containerId);
      if (!target) return;
      if (!matches.length) {
        target.style.display = 'none';
        target.innerHTML = '';
        return;
      }

      if (compact) {
        target.innerHTML = `
          <div class="rail-cricket-scores">
            ${matches.slice(0, 2).map(m => `
              <div class="rail-cricket-score-item">
                <div class="rail-cricket-score-top">
                  <span style="color:${m.isLive ? 'var(--brand-accent)' : 'var(--text-muted)'};">${m.isLive ? '● LIVE SCORE' : 'TODAY · FIXTURE'}</span>
                </div>
                <div class="rail-cricket-score-line">
                  ${this.escapeHtml(m.sideA.team)}${m.sideA.score ? ` <span style="color:var(--text-primary);font-weight:700;">${this.escapeHtml(m.sideA.score)}${m.sideA.isBatting ? '*' : ''}</span>` : ''}
                  <span style="color:var(--text-muted);font-weight:500;"> v </span>
                  ${this.escapeHtml(m.sideB.team)}${m.sideB.score ? ` <span style="color:var(--text-primary);font-weight:700;">${this.escapeHtml(m.sideB.score)}${m.sideB.isBatting ? '*' : ''}</span>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        `;
        target.style.display = 'block';
        return;
      }

      target.innerHTML = `
        <div class="cricket-scores-strip">
          <div class="cricket-scores-head">
            <span class="cricket-scores-head-left">
              <span class="cricket-live-dot"></span>
              <span>Live Cricket Scores</span>
            </span>
            <span class="cricket-scores-head-right">
              <span class="cricket-scores-scope">ICC &amp; IPL</span>
              ${matches.length > 1 ? '<span class="cricket-swipe-hint">Swipe &rarr;</span>' : ''}
            </span>
          </div>
          <div class="cricket-scores-grid ${matches.length === 1 ? 'is-single' : ''}">
            ${matches.map(m => `
              <div class="cricket-score-card ${m.isLive ? 'is-live' : 'is-upcoming'}">
                <div class="cricket-score-status">
                  <span class="${m.isLive ? 'cricket-score-badge-live' : 'cricket-score-badge-matchday'}">${m.isLive ? '<span class="cricket-badge-dot"></span>LIVE' : 'TODAY &middot; FIXTURE'}</span>
                </div>
                <div class="cricket-score-teams">
                  <div class="cricket-score-team-row ${m.sideA.isBatting ? 'is-batting' : ''}">
                    <span class="cricket-team-name">${this.escapeHtml(m.sideA.team)}${m.sideA.isBatting ? '<span class="cricket-bat-pill">BAT</span>' : ''}</span>
                    ${m.sideA.score ? `<span class="cricket-score-val">${this.escapeHtml(m.sideA.score)}</span>` : (!m.isLive ? '<span class="cricket-vs-tag">vs</span>' : '')}
                  </div>
                  <div class="cricket-score-team-row ${m.sideB.isBatting ? 'is-batting' : ''}">
                    <span class="cricket-team-name">${this.escapeHtml(m.sideB.team)}${m.sideB.isBatting ? '<span class="cricket-bat-pill">BAT</span>' : ''}</span>
                    ${m.sideB.score ? `<span class="cricket-score-val">${this.escapeHtml(m.sideB.score)}</span>` : ''}
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
      target.style.display = 'block';
    } catch {
      el.style.display = 'none';
      el.innerHTML = '';
    }
  }

  renderHomeAds() {
    adService.renderInto('adSlotLeaderboard', 'leaderboard');
    adService.renderInto('adSlotRailTop', 'railTop');
    adService.renderInto('adSlotRailSticky', 'railSticky');
  }

  renderRailMarketsPulse() {
    const container = document.getElementById('railMarketsPulse');
    if (!container) return;

    const rawData = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    const lt = this.state.liveTelemetry || this.marketService?.latestTelemetry || null;
    const ltAgeMs = lt?.updatedAt ? (Date.now() - new Date(lt.updatedAt).getTime()) : Infinity;
    const missingPulseFields = !lt || !lt.updatedAt || !lt.stockFearGreed || !lt.cryptoFearGreed || !lt.nseFlows || !lt.defiFlows;
    const cooldownElapsed = !this._lastPulseFetchAttemptAt || (Date.now() - this._lastPulseFetchAttemptAt) > 60_000;
    const needsPulseFetch = (missingPulseFields || ltAgeMs > 300_000) && cooldownElapsed;
    if (needsPulseFetch && !this.state.liveTelemetryLoading) {
      this._lastPulseFetchAttemptAt = Date.now();
      this.loadLiveDashboardTelemetry(false);
    }

    const pick = (sym, fallbackName) => {
      const m = rawData.find(x => x.symbol === sym);
      return m || { symbol: sym, name: fallbackName, value: '--', change: '0.00%', positive: true };
    };

    // Only highlight assets NOT duplicated in the 8 Core Benchmarks strip below
    const indiaIdx = lt?.worldIndices || [];
    const sensexLive = indiaIdx.find(i => i.symbol === '^BSESN');
    const niftyLive = indiaIdx.find(i => i.symbol === '^NSEI');
    const silverMacro = lt?.macro?.silver;
    const usdInrMacro = lt?.macro?.usdInr;

    const focusRows = [
      sensexLive ? { symbol: 'SENSEX', name: 'BSE SENSEX 30', value: sensexLive.priceFormatted, change: sensexLive.changeFormatted, positive: sensexLive.positive } : pick('SENSEX', 'BSE SENSEX 30'),
      niftyLive ? { symbol: 'NIFTY50', name: 'NSE NIFTY 50', value: niftyLive.priceFormatted, change: niftyLive.changeFormatted, positive: niftyLive.positive } : pick('NIFTY50', 'NSE NIFTY 50'),
      silverMacro?.price ? { symbol: 'SILVER', name: 'Silver Spot (Oz)', value: `$${Number(silverMacro.price).toFixed(2)}`, change: `${silverMacro.chgPct >= 0 ? '+' : ''}${silverMacro.chgPct}%`, positive: silverMacro.positive } : pick('SILVER', 'Silver Spot (Oz)'),
      usdInrMacro ? { symbol: 'USD-INR', name: 'USD / Indian Rupee', value: `₹${Number(usdInrMacro).toFixed(2)}`, change: 'FX Spot', positive: true } : pick('USD-INR', 'USD / INR')
    ];

    const stockFg = lt?.stockFearGreed;
    const cryptoFg = lt?.cryptoFearGreed;
    const fii = lt?.nseFlows?.fiiNetFormatted;
    const dii = lt?.nseFlows?.diiNetFormatted;
    const stables = lt?.defiFlows?.stablecoinTotalFormatted;
    const pendingLabel = (this.state.liveTelemetryLoading || needsPulseFetch) ? 'Syncing…' : 'Unavailable';

    container.innerHTML = `
      <div class="rail-mood-grid" style="margin-top:0;padding-top:0;border-top:none;margin-bottom:0.65rem;">
        <a href="#/data" class="rail-mood-tile" title="US Equities Fear &amp; Greed Index">
          <span>Stocks Mood</span>
          <strong class="${(stockFg?.score ?? 50) >= 50 ? 'up' : 'down'}">${stockFg ? `${stockFg.score}/100 · ${this.escapeHtml(stockFg.rating || '')}` : pendingLabel}</strong>
        </a>
        <a href="#/data" class="rail-mood-tile" title="Crypto Market Fear &amp; Greed">
          <span>Crypto Mood</span>
          <strong class="${(cryptoFg?.score ?? 50) >= 50 ? 'up' : 'down'}">${cryptoFg ? `${cryptoFg.score}/100 · ${this.escapeHtml(cryptoFg.rating || '')}` : pendingLabel}</strong>
        </a>
        <a href="#/data" class="rail-mood-tile" title="Latest Institutional Cash Flow (NSE)">
          <span>FII / DII Cash</span>
          <strong>${fii ? `${this.escapeHtml(fii)}${dii ? ` / ${this.escapeHtml(dii)}` : ''}` : pendingLabel}</strong>
        </a>
        <a href="#/data" class="rail-mood-tile" title="DefiLlama Global Stablecoin Liquidity">
          <span>Stablecoins</span>
          <strong>${stables ? this.escapeHtml(stables) : pendingLabel}</strong>
        </a>
      </div>

      <div class="rail-mkt-list" style="padding-top:0.55rem;border-top:1px solid var(--border-subtle);">
        ${focusRows.map(m => `
          <a href="#/ticker/${this.escapeHtml(m.symbol)}" class="rail-mkt-row" title="Open ${this.escapeHtml(m.name || m.symbol)} chart">
            <div class="rail-mkt-left">
              <span class="rail-mkt-sym">${this.escapeHtml(m.symbol)}</span>
              <span class="rail-mkt-name">${this.escapeHtml(m.name || m.symbol)}</span>
            </div>
            <div class="rail-mkt-right">
              <span class="rail-mkt-val">${this.escapeHtml(m.value)}</span>
              <span class="rail-mkt-chg ${m.positive ? 'up' : 'down'}">${this.escapeHtml(m.change || '')}</span>
            </div>
          </a>
        `).join('')}
      </div>

      <div class="rail-tools-strip">
        <a href="#/wealth" class="rail-tool-link">Real Wealth &amp; CPI Check &rarr;</a>
        <a href="#/quant" class="rail-tool-link">Risk &amp; Research Lab &rarr;</a>
      </div>
      <div class="rail-freshness-line">${this.escapeHtml(this.getTelemetryFreshnessBadge(lt, 'Yahoo · FRED · DefiLlama'))}</div>
    `;
  }

  renderRailBreakingWire() {
    const container = document.getElementById('railBreakingWire');
    if (!container) return;

    const all = this.getAllArticles();
    // Skip top 12 cover stories so the right rail never duplicates the top feed sitting next to it
    const pool = all.length > 18 ? all.slice(12) : all.slice(Math.min(6, all.length));
    const picks = [];
    const seenCats = new Set();

    for (const item of pool) {
      if (picks.length >= 6) break;
      const cat = item.categorySlug || item.category || 'general';
      if (!seenCats.has(cat)) {
        seenCats.add(cat);
        picks.push(item);
      }
    }
    for (const item of pool) {
      if (picks.length >= 6) break;
      if (!picks.includes(item)) picks.push(item);
    }

    if (picks.length === 0) {
      container.innerHTML = `<div style="color: var(--text-muted); font-size: 0.78rem;">Syncing cross-desk picks...</div>`;
      return;
    }

    container.innerHTML = picks.map((item, idx) => `
      <a href="#/article/${item.slug || item.id}" class="rail-wire-item">
        <span class="rail-wire-rank">${String(idx + 1).padStart(2, '0')}</span>
        <div>
          <div class="rail-wire-cat">${this.escapeHtml(item.category || 'Desk Pick')}</div>
          <div class="rail-wire-title">${this.escapeHtml(item.title)}</div>
        </div>
      </a>
    `).join('');
  }

  /* 1. Core 8-Asset Snapshot: S&P 500, NASDAQ, BTC, ETH, Gold, Oil, DXY, 10Y Yield */
  renderMarketSnapshot() {
    const container = document.getElementById('briefingSnapshotContainer');
    if (!container) return;

    const rawData = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    const snapshotSymbols = ['SP500', 'NASDAQ', 'BTC-USD', 'ETH-USD', 'GOLD', 'BRENT', 'DXY', 'US10Y'];
    const snapshotAssets = snapshotSymbols.map(sym => {
      const found = rawData.find(m => m.symbol === sym);
      if (found) return found;
      return { symbol: sym, name: sym, value: '--', change: '0.00%', positive: true };
    });

    const lt = this.state.liveTelemetry || this.marketService?.latestTelemetry || null;
    const snapMeta = document.getElementById('homeSnapshotMeta');
    const freshnessStr = this.getTelemetryFreshnessBadge(lt, 'Yahoo · CoinGecko');
    if (snapMeta) snapMeta.textContent = freshnessStr;

    container.innerHTML = `
      <div class="briefing-snapshot-header">
        <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap:wrap;">
          <span style="color: #ef4444; font-size: 0.8rem;">●</span>
          <span>MARKET SNAPSHOT &bull; 8 CORE BENCHMARKS</span>
          <span style="font-size:0.65rem;color:var(--text-muted);font-weight:500;">(${this.escapeHtml(freshnessStr)})</span>
        </div>
        <a href="#/charts" style="color: var(--text-secondary); text-decoration: none; display: inline-flex; align-items: center; gap: 0.25rem;">
          Open Pro Screener &rarr;
        </a>
      </div>
      <div class="briefing-snapshot-grid">
        ${snapshotAssets.map(m => {
      const sparklineSvg = this.chartService ? this.chartService.generateSvgSparkline(m.value, m.symbol, m.positive, 125, 28, m.sparkline7d) : '';
      return `
            <div class="briefing-snapshot-card" onclick="window.trinityApp.selectAssetAndGoToCharts('${m.symbol}')" title="Analyze ${m.name || m.symbol} in Pro Chart Studio">
              <div class="snapshot-card-top">
                <span class="snapshot-sym">${m.symbol}</span>
                ${this.renderTrendBadge(m.change, m.positive)}
              </div>
              <div class="snapshot-name" title="${m.name || m.symbol}">${m.name || m.symbol}</div>
              <div class="snapshot-price" id="snapshot-price-${m.symbol}">${m.value}</div>
              <div class="snapshot-sparkline">
                ${sparklineSvg}
              </div>
              <div style="margin-top: 0.4rem; padding-top: 0.35rem; border-top: 1px solid var(--border-subtle); display: flex; justify-content: flex-end;">
                <button class="btn-explain-move compact" onclick="event.stopPropagation(); window.trinityApp.openExplainMove('${m.symbol}')" title="Explain why ${m.symbol} is moving today">
                  <span>${this.uiIcon('pulse', 12)}</span>
                  <span>Why Move?</span>
                </button>
              </div>
            </div>
          `;
    }).join('')}
      </div>
    `;
  }

  /* 2. Morning Briefing Hero: "Why It Matters" (Narrative) + "What Matters" (Top 5) */
  renderBriefingHero() {
    const container = document.getElementById('briefingHeroGrid');
    if (!container) return;

    const allArticles = this.getAllArticles();
    const leadArticle = allArticles.find(a => a.isLead) || allArticles[0] || {};
    const leadSlug = `#/article/${leadArticle.slug || leadArticle.id || ''}`;
    const auth = this.getSafeAuthor(leadArticle.author);
    const leadImage = leadArticle.image || 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1200&auto=format&fit=crop&q=85';

    const remaining = allArticles.filter(a => a.id !== leadArticle.id);
    const top5 = remaining.slice(0, 5);

    const narrativeHtml = `
      <div class="briefing-narrative-card">
        <div class="narrative-tag-row">
          <span class="narrative-badge">
            <span style="width: 6px; height: 6px; border-radius: 50%; background: var(--brand-accent);"></span>
            <span>WHY IT MATTERS &bull; MACRO NARRATIVE SYNTHESIS</span>
          </span>
          <span style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted);">${leadArticle.readTime || '5 min read'}</span>
        </div>

        <a href="${leadSlug}" class="narrative-media-wrap">
          <img src="${leadImage}" alt="${leadArticle.title || 'Market Narrative'}" loading="lazy">
          <div class="narrative-media-badge">${leadArticle.category || 'Macro Intelligence'}</div>
        </a>

        <h2 class="narrative-title">
          <a href="${leadSlug}">${leadArticle.title || 'The Synchronized Easing Wave: How Global Central Banks Are Repricing Sovereign Yields'}</a>
        </h2>

        <p class="narrative-lead">
          ${leadArticle.subtitle || 'With terminal policy rates normalizing between 3.0% and 4.25%, global institutional allocators are executing the largest liquidity rotation in four years.'}
        </p>

        <div class="narrative-takeaways">
          <div class="narrative-takeaways-title">Executive Takeaways & Direct Market Impact</div>
          <ul class="narrative-takeaways-list">
            ${leadArticle.takeaways && leadArticle.takeaways.length > 0
        ? leadArticle.takeaways.slice(0, 3).map(t => `<li>${t}</li>`).join('')
        : `
                <li><strong>Liquidity Expansion:</strong> Global M2 money supply accelerates past $108T as Fed, ECB, and RBI ease reserves simultaneously.</li>
                <li><strong>Duration Compression:</strong> 10-Year sovereign yields reflect declining risk-free hurdle rates, forcing treasuries into high-dividend equities.</li>
                <li><strong>Hard Asset Premium:</strong> Physical gold spot ($4,360+) and programmatic digital bearer assets command sovereign reserve inflows.</li>
              `
      }
          </ul>
        </div>

        <div class="narrative-meta-bar">
          <div class="author-chip">
            <img src="${auth.avatar}" alt="${auth.name}">
            <div class="author-info">
              <div class="name">${auth.name}</div>
              <div class="role">${auth.role}</div>
            </div>
          </div>
          <span style="font-family: var(--font-mono); font-size: 0.68rem; color: var(--text-muted);">Updated Today 06:00 UTC</span>
        </div>

        <div class="narrative-footer">
          <div class="narrative-tickers-wrap">
            <span style="font-family: var(--font-mono); font-size: 0.68rem; color: var(--text-muted); font-weight: 700;">Impacted Assets:</span>
            <a href="#/ticker/SP500" class="narrative-ticker-chip">SP500</a>
            <a href="#/ticker/US10Y" class="narrative-ticker-chip">US10Y</a>
            <a href="#/ticker/BTC-USD" class="narrative-ticker-chip">BTC-USD</a>
            <a href="#/ticker/GOLD" class="narrative-ticker-chip">GOLD</a>
            <a href="#/ticker/DXY" class="narrative-ticker-chip">DXY</a>
          </div>
          <div class="narrative-actions-wrap">
            <button class="btn-explain-move compact" onclick="window.trinityApp.openExplainMove('SP500')" title="Explain why these assets are moving">
              <span>Explain Move</span>
            </button>
            <a href="${leadSlug}" class="btn-scrape-now" style="font-size: 0.78rem; padding: 0.35rem 0.75rem;">Read Full Dispatch &rarr;</a>
          </div>
        </div>
      </div>
    `;

    const whatMattersHtml = `
      <div class="briefing-what-matters-box">
        <div class="what-matters-header">
          <div class="what-matters-title">
            <span class="live-dot-pulse"></span>
            <span>WHAT MATTERS TODAY &bull; TOP 5 DEVELOPMENTS</span>
          </div>
          <span class="what-matters-sub">Prioritized by Impact</span>
        </div>

        <div class="what-matters-list">
          ${top5.map((item, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      const isHigh = idx < 3 || item.isTrending;
      const itemSlug = `#/article/${item.slug || item.id}`;

      return `
              <div class="what-matters-item">
                <div class="what-matters-num">${num}</div>
                <div class="what-matters-body">
                  <div class="what-matters-meta-row">
                    <span class="what-matters-impact-badge ${isHigh ? 'high' : 'medium'}">${isHigh ? 'HIGH IMPACT' : 'SECTOR PIVOT'}</span>
                    <span class="what-matters-category">${item.category || 'Macro Intelligence'}</span>
                    <span class="what-matters-time">${item.readTime || '3 min read'}</span>
                  </div>
                  <a href="${itemSlug}" class="what-matters-headline">${item.title}</a>
                </div>
              </div>
            `;
    }).join('')}
        </div>
      </div>
    `;

    container.innerHTML = narrativeHtml + whatMattersHtml;
  }

  /* 3. Today's Macro Calendar Widget */
  renderBriefingCalendar(filter = 'ALL') {
    const container = document.getElementById('briefingCalendarWidget');
    if (!container) return;

    this.state.briefingCalendarFilter = filter;
    let events = UPCOMING_FINANCIAL_EVENTS || [];

    if (filter === 'HIGH') {
      events = events.filter(e => e.impact === 'CRITICAL' || e.impact === 'HIGH');
    } else if (filter === 'CENTRAL_BANKS') {
      events = events.filter(e => (e.category || '').toLowerCase().includes('central bank') || (e.category || '').toLowerCase().includes('fomc') || (e.category || '').toLowerCase().includes('policy'));
    } else if (filter === 'INFLATION') {
      events = events.filter(e => (e.category || '').toLowerCase().includes('inflation') || (e.category || '').toLowerCase().includes('cpi') || (e.category || '').toLowerCase().includes('gdp'));
    }

    container.innerHTML = `
      <div class="briefing-calendar-head">
        <div class="briefing-calendar-title">
          <span>${this.uiIcon('calendar', 14)}</span>
          <span>TODAY'S MACRO &amp; ECONOMIC CALENDAR</span>
        </div>
        <div class="calendar-filters-group">
          <button class="calendar-filter-pill ${filter === 'ALL' ? 'active' : ''}" onclick="window.trinityApp.filterBriefingCalendar('ALL')">All Events (${UPCOMING_FINANCIAL_EVENTS.length})</button>
          <button class="calendar-filter-pill ${filter === 'HIGH' ? 'active' : ''}" onclick="window.trinityApp.filterBriefingCalendar('HIGH')">High Impact Only</button>
          <button class="calendar-filter-pill ${filter === 'CENTRAL_BANKS' ? 'active' : ''}" onclick="window.trinityApp.filterBriefingCalendar('CENTRAL_BANKS')">Central Banks &amp; Rates</button>
          <button class="calendar-filter-pill ${filter === 'INFLATION' ? 'active' : ''}" onclick="window.trinityApp.filterBriefingCalendar('INFLATION')">Inflation &amp; Growth</button>
        </div>
      </div>

      <div class="calendar-table-rows">
        ${events.map(evt => {
      const impactLevel = evt.impact === 'CRITICAL' || evt.impact === 'HIGH' ? 'high' : (evt.impact === 'MEDIUM' ? 'medium' : 'low');
      const impactLabel = evt.impact === 'CRITICAL' ? 'HIGH IMPACT' : (evt.impact || 'MEDIUM');

      return `
            <div class="calendar-event-row">
              <div class="calendar-col-time">${evt.time || '14:00 EST'}</div>
              <div class="calendar-col-event">
                <span class="calendar-event-name">${evt.event}</span>
                <span class="calendar-event-region">${this.uiIcon('pin', 12)} ${evt.region || 'Global'} &bull; ${evt.category || 'Macro'}</span>
              </div>
              <div class="calendar-col-importance">
                <span class="importance-badge ${impactLevel}">${impactLabel}</span>
              </div>
              <div class="calendar-col-consensus">
                <span style="color: var(--text-muted); font-size: 0.68rem; display: block;">Consensus:</span>
                ${evt.consensus || 'Neutral'}
              </div>
              <div class="calendar-col-details" title="${evt.details || ''}">
                ${evt.details || ''}
              </div>
            </div>
          `;
    }).join('')}
      </div>

      <div style="margin-top: 1rem; display: flex; justify-content: flex-end;">
        <a href="#/calendar" style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-secondary); text-decoration: none; font-weight: 700;">
          Open Complete Macro &amp; Rate Calendar &rarr;
        </a>
      </div>
    `;
  }

  filterBriefingCalendar(filter) {
    this.renderBriefingCalendar(filter);
  }

  renderTrendBadge(changeVal, isPositive = null, extraClass = '') {
    if (changeVal === null || changeVal === undefined || changeVal === '') {
      return `<span class="trend-badge neutral ${extraClass}"><span class="trend-num">0.00%</span></span>`;
    }

    const str = String(changeVal).trim();
    // Clean out existing +, -, ▲, ▼ and spaces
    const cleanNum = str.replace(/^[+\-▲▼\s]+/, '').trim();

    // 1. Strict zero check
    const numOnly = parseFloat(cleanNum);
    if (!isNaN(numOnly) && Math.abs(numOnly) < 0.00001) {
      return `<span class="trend-badge neutral ${extraClass}"><span class="trend-num">${cleanNum.includes('%') ? cleanNum : cleanNum + '%'}</span></span>`;
    }

    // 2. Strict sign detection (leading '-' or '▼' overrides anything else)
    let positive = isPositive;
    if (str.startsWith('-') || str.includes('▼') || (!isNaN(numOnly) && numOnly < 0)) {
      positive = false;
    } else if (str.startsWith('+') || str.includes('▲') || (!isNaN(numOnly) && numOnly > 0)) {
      positive = true;
    } else if (positive === null) {
      positive = true;
    }

    if (positive) {
      return `<span class="trend-badge pos ${extraClass}"><svg class="trend-caret" width="8" height="7" viewBox="0 0 8 7" fill="none" aria-hidden="true"><path d="M4 0.5L7.5 6.5H0.5L4 0.5Z" fill="currentColor"/></svg><span class="trend-num">${cleanNum}</span></span>`;
    } else {
      return `<span class="trend-badge neg ${extraClass}"><svg class="trend-caret" width="8" height="7" viewBox="0 0 8 7" fill="none" aria-hidden="true"><path d="M4 6.5L0.5 0.5H7.5L4 6.5Z" fill="currentColor"/></svg><span class="trend-num">${cleanNum}</span></span>`;
    }
  }

  formatMarketCapDisplay(val) {
    if (!val || val === '--') return '--';
    const str = String(val).trim();
    // Cleanly stack strings like "₹20.4 Lakh Cr ($245B)"
    const match = str.match(/^(.*?)\s*\((.*?)\)$/);
    if (match) {
      const main = match[1].replace('Lakh Cr', 'L Cr').trim();
      const sub = match[2].trim();
      return `<div class="screener-cap-main">${main}</div><div class="screener-cap-sub">${sub}</div>`;
    }
    return `<div class="screener-cap-main">${str}</div>`;
  }

  renderMarketsSparklineRadar() {
    const container = document.getElementById('marketsSparklineRadarStrip');
    if (!container) return;

    const rawData = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    // Featured top assets across Indian Benchmarks, Crypto, US Tech, and Commodities
    const featuredSymbols = ['NIFTY50', 'SENSEX', 'BTC-USD', 'NVDA', 'GOLD', 'ETH-USD'];
    const radarAssets = featuredSymbols
      .map(sym => rawData.find(m => m.symbol === sym))
      .filter(Boolean);

    container.innerHTML = `
      <div style="grid-column: 1/-1; display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
        <div style="display: flex; align-items: center; gap: 0.5rem; font-family: var(--font-mono); font-size: 0.72rem; font-weight: 800; color: var(--text-muted); letter-spacing: 0.05em; text-transform: uppercase;">
          <span style="color: var(--brand-accent); display: inline-flex; align-items: center;">${this.uiIcon('pulse', 13)}</span> LIVE MARKETS &amp; 7-DAY SPARKLINES
        </div>
        <a href="#/charts" style="font-family: var(--font-mono); font-size: 0.72rem; font-weight: 700; color: var(--text-secondary); display: inline-flex; align-items: center; gap: 0.25rem; text-decoration: none;">
          Open Pro Charts &amp; Screener &rarr;
        </a>
      </div>
      ${radarAssets.map(m => {
      const sparklineSvg = this.chartService ? this.chartService.generateSvgSparkline(m.value, m.symbol, m.positive, 160, 38, m.sparkline7d) : '';

      return `
          <div class="sparkline-radar-card" onclick="window.trinityApp.selectAssetAndGoToCharts('${m.symbol}')" title="Analyze ${m.name || m.symbol} in Pro Chart Studio">
            <div class="radar-card-top">
              <span class="radar-card-sym">${m.symbol}</span>
              ${this.renderTrendBadge(m.change, m.positive)}
            </div>
            <div class="radar-card-price">${m.value}</div>
            <div class="sparkline-container" style="width: 100%; height: 38px;">
              ${sparklineSvg}
            </div>
          </div>
        `;
    }).join('')}
    `;
  }

  renderMarketPulseBarometer() {
    const container = document.getElementById('marketPulseBarometer');
    if (!container) return;

    container.innerHTML = `
      <div class="market-pulse-grid">
        ${MARKET_PULSE_KPIS.map(kpi => `
          <div class="pulse-kpi-card" onclick="window.trinityApp.navigate('data')">
            <div class="pulse-kpi-top">
              <span class="pulse-kpi-label">${kpi.icon ? this.uiIcon(kpi.icon, 13) + ' ' : ''}${kpi.label}</span>
              ${kpi.change ? this.renderTrendBadge(kpi.change, kpi.positive) : ''}
            </div>
            <div class="pulse-kpi-value">${kpi.value}</div>
            <div class="pulse-kpi-subtext">${kpi.subtext || kpi.sublabel || ''}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  renderMacroRadar() {
    const container = document.getElementById('macroEventsRadarContainer');
    if (!container) return;

    const liveBanks = this.state.liveTelemetry?.centralBanks
      || this.marketService?.latestTelemetry?.centralBanks;
    const banks = (Array.isArray(liveBanks) && liveBanks.length) ? liveBanks : RATE_CUT_TRACKER;

    container.innerHTML = `
      <div class="macro-radar-wrapper">
        <div class="rate-cut-cards-grid">
          ${banks.map(cb => {
      const barPct = Number.isFinite(cb.barPct) ? cb.barPct : (parseInt(cb.cutProbability25bps) || 50);
      const rateNum = parseFloat(String(cb.currentRate || '').replace(/[^0-9.-]/g, ''));
      const infNum = parseFloat(String(cb.inflationRate || '').replace(/[^0-9.-]/g, ''));
      let metricVal = cb.metricValue || cb.cutProbability25bps || '--';
      if (metricVal === '--' && Number.isFinite(rateNum) && Number.isFinite(infNum)) {
        const diff = rateNum - infNum;
        metricVal = `${diff >= 0 ? '+' : ''}${diff.toFixed(2)}%`;
      }
      const infShort = String(cb.inflationRate || '--').replace(/\s*\(.*?\)/, '').trim();
      const gdpShort = String(cb.growthOutlook || '--').replace(/\s*\(.*?\)/, '').trim();

      return `
              <div class="rate-cut-card">
                <div class="rate-cut-header">
                  <div>
                    <div class="cb-name">${this.escapeHtml(cb.centralBank)}</div>
                    <span class="cb-stance-pill">${this.escapeHtml(cb.policyStance)}</span>
                  </div>
                  <div class="cb-rate-huge">${this.escapeHtml(cb.currentRate)}</div>
                </div>

                <div class="cb-prob-bar-wrap">
                  <div class="cb-prob-label">
                    <span>${this.escapeHtml(cb.metricLabel || 'Policy Metric')}</span>
                    <span style="font-weight: 800; color: var(--text-primary);">${this.escapeHtml(metricVal)}</span>
                  </div>
                  <div class="cb-prob-bar-bg">
                    <div class="cb-prob-bar-fill" style="width: ${Math.max(4, Math.min(100, barPct))}%;"></div>
                  </div>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.65rem; font-family: var(--font-mono); font-size: 0.72rem; padding: 0.48rem 0; border-top: 1px solid var(--border-subtle);">
                  <div style="display:flex;flex-direction:column;gap:0.12rem;"><span style="color: var(--text-muted);font-size:0.62rem;text-transform:uppercase;">Inflation</span> <strong style="font-weight: 700; color: var(--text-primary);font-size:0.76rem;">${this.escapeHtml(infShort)}</strong></div>
                  <div style="display:flex;flex-direction:column;gap:0.12rem;"><span style="color: var(--text-muted);font-size:0.62rem;text-transform:uppercase;">Real GDP</span> <strong style="font-weight: 700; color: var(--text-primary);font-size:0.76rem;">${this.escapeHtml(gdpShort)}</strong></div>
                </div>

                <p class="cb-context">${this.escapeHtml(cb.context)}</p>
              </div>
            `;
    }).join('')}
        </div>
      </div>
    `;
  }

  renderHeroAndWire() {
    const heroSection = document.getElementById('heroSection');
    if (!heroSection) return;

    const allArticles = this.getAllArticles();
    const leadArticle = allArticles.find(a => a.isLead) || allArticles[0];
    const isSaved = this.state.savedBookmarks.includes(leadArticle.id);
    const slugLink = `#/article/${leadArticle.slug || leadArticle.id}`;

    const leadHtml = `
      <article class="lead-story-card">
        <a href="${slugLink}" class="lead-media-wrap">
          <img src="${leadArticle.image || 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=900&auto=format&fit=crop&q=85'}" alt="${leadArticle.title}" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=900&auto=format&fit=crop&q=85';">
          <div class="lead-category-pill">${leadArticle.category}</div>
        </a>
        <div class="lead-body">
          <div class="lead-meta">
            <span>${this.uiIcon('calendar', 12)} ${leadArticle.date}</span>
            <span>•</span>
            <span>${this.uiIcon('clock', 12)} ${leadArticle.readTime}</span>
          </div>
          <h2 class="lead-headline">
            <a href="${slugLink}">${leadArticle.title}</a>
          </h2>
          <p class="lead-subtitle">${leadArticle.subtitle}</p>
          
          <div class="takeaways-box">
            <div class="takeaways-title">Executive Briefing & Key Takeaways</div>
            <ul class="takeaways-list">
              ${leadArticle.takeaways ? leadArticle.takeaways.map(t => `<li>${t}</li>`).join('') : `<li>Primary financial markets intelligence verified.</li>`}
            </ul>
          </div>

          <div class="card-footer">
            <div class="author-chip">
              <img src="${this.getSafeAuthor(leadArticle.author).avatar}" alt="${this.getSafeAuthor(leadArticle.author).name}">
              <div class="author-info">
                <div class="name">${this.getSafeAuthor(leadArticle.author).name}</div>
                <div class="role">${this.getSafeAuthor(leadArticle.author).role}</div>
              </div>
            </div>
            <div class="card-actions">
              <button class="action-btn ${isSaved ? 'bookmarked' : ''}" onclick="window.trinityApp.toggleBookmark('${leadArticle.id}', event)" title="Save Dispatch">
                ${isSaved ? 'Saved' : 'Save'}
              </button>
              <button class="action-btn" onclick="window.trinityApp.shareArticle('${leadArticle.id}', event)" title="Share Dispatch">
                Share
              </button>
            </div>
          </div>
        </div>
      </article>
    `;

    const wireHtml = `
      <aside class="side-wire-column">
        <div class="wire-box">
          <div class="wire-header">
            <div class="wire-title-wrap">
              <span class="wire-title">Market Intelligence Radar</span>
            </div>
            <a href="#/wire" class="wire-refresh-btn">FULL WIRE ↗</a>
          </div>
          <div class="wire-stream">
            ${LIVE_WIRE.slice(0, 5).map(w => `
              <div class="wire-item" onclick="window.trinityApp.navigate('wire')">
                <div class="wire-item-meta">
                  <span>${w.time}</span>
                  <span class="wire-tag">${w.category}</span>
                </div>
                <div class="wire-item-headline">${w.headline}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </aside>
    `;

    heroSection.innerHTML = leadHtml + wireHtml;
  }

  renderTrendingFilterBar() {
    const container = document.getElementById('trendingFilterBar');
    if (!container) return;

    const all = this.getAllArticles();
    const trendingCount = all.filter(a => a.isTrending || a.categorySlug === 'trending').length;

    const filterOptions = [
      { id: 'all', label: `All News (${all.length})` },
      { id: 'trending', label: `Breaking & Trending (${trendingCount})`, isTrending: true },
      { id: 'stocks-and-equities', label: 'Finance & Stocks' },
      { id: 'crypto-and-digital-assets', label: 'Crypto' },
      { id: 'india', label: 'India' },
      { id: 'world', label: 'World' },
      { id: 'politics', label: 'Politics' },
      { id: 'ai-and-frontier-tech', label: 'Tech & AI' },
      { id: 'cricket-and-sports', label: 'Sports' },
      { id: 'auto', label: 'Automobile' },
      { id: 'education-and-careers', label: 'Education' }
    ];

    const currentFilter = this.state.homeCategoryFilter || 'all';

    container.innerHTML = filterOptions.map(opt => `
      <button class="trending-pill-btn ${opt.isTrending ? 'pill-trending' : ''} ${currentFilter === opt.id ? 'active' : ''}" data-filter="${opt.id}" onclick="window.trinityApp.filterHomeArticles('${opt.id}')">
        ${opt.label}
      </button>
    `).join('');
  }

  filterHomeArticles(filterId) {
    this.state.homeCategoryFilter = filterId;
    this.state.homeVisibleCount = 24;
    const bar = document.getElementById('trendingFilterBar');
    if (bar) {
      bar.querySelectorAll('.trending-pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === filterId);
      });
    } else {
      this.renderTrendingFilterBar();
    }
    this.renderDaily10Cards(filterId);
  }

  renderStoryCardHtml(story, cardImg, opts = {}) {
    const isSaved = this.state.savedBookmarks.includes(story.id);
    const slugLink = `#/article/${story.slug || story.id}`;
    const auth = this.getSafeAuthor(story.author);
    const isTrending = opts.showTrending && (story.isTrending || story.categorySlug === 'trending');
    const sourceText = opts.showSource ? `<span class="story-source-name">${this.escapeHtml(story.source || story.region || 'TRINITY')}</span><span>•</span>` : '';
    return `
      <article class="story-card${opts.isLead ? ' story-card-lead' : ''}" data-article-id="${story.id}">
        <a href="${slugLink}" class="story-media">
          <img src="${cardImg}" alt="${this.escapeHtml(story.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=900&auto=format&fit=crop&q=85';">
          <div class="story-tags-overlay">
            ${isTrending ? `<span class="story-trending-tag">TRENDING</span>` : ''}
            <span class="story-category-tag">${this.escapeHtml(story.category || opts.fallbackCategory || 'News')}</span>
          </div>
        </a>
        <div class="story-content">
          <div class="story-meta">
            ${sourceText}<span>${this.escapeHtml(story.date || 'Today')}</span><span>•</span><span>${this.escapeHtml(story.readTime || '5 min read')}</span>
          </div>
          <h3 class="story-title">
            <a href="${slugLink}">${story.title}</a>
          </h3>
          <p class="story-excerpt">${story.subtitle || ''}</p>
          <div class="story-footer">
            <div class="author-chip">
              <img src="${auth.avatar}" alt="${auth.name}" loading="lazy" decoding="async">
              <div class="author-info">
                <div class="name">${auth.name}</div>
                <div class="role">${auth.role}</div>
              </div>
            </div>
            <div class="card-actions">
              <button class="action-btn ${isSaved ? 'bookmarked' : ''}" onclick="window.trinityApp.toggleBookmark('${story.id}', event)" title="Save Dispatch">
                ${isSaved ? 'Saved' : 'Save'}
              </button>
              <button class="action-btn" onclick="window.trinityApp.shareArticle('${story.id}', event)" title="Share">
                Share
              </button>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  renderSkeletonCards(count = 6) {
    return Array.from({ length: count }, () => `
      <div class="story-card skeleton-card" aria-hidden="true">
        <div class="skeleton-media"></div>
        <div class="story-content">
          <div class="skeleton-line short"></div>
          <div class="skeleton-line title"></div>
          <div class="skeleton-line title mid"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-footer">
            <div class="skeleton-avatar"></div>
            <div class="skeleton-line short"></div>
          </div>
        </div>
      </div>
    `).join('');
  }

  loadMoreHomeArticles() {
    this.state.homeVisibleCount = (this.state.homeVisibleCount || 24) + 24;
    this.renderDaily10Cards(this.state.homeCategoryFilter);
  }

  loadMoreCategoryArticles(catSlug) {
    this.state.categoryVisibleCount = (this.state.categoryVisibleCount || 24) + 24;
    this.renderCategoryView(catSlug);
  }

  getUniqueGridImage(story, usedGridImages) {
    const categoryPools = {
      'crypto-and-digital-assets': [
        'https://images.unsplash.com/photo-1621416894569-0f39ed31d247?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1518546305927-5a555bb7020d?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=900&auto=format&fit=crop&q=85',
        'https://cdn.stocksnap.io/img-thumbs/960w/BCEODSCQHF.jpg',
        'https://live.staticflickr.com/2887/12798144524_a76bf73ef0_b.jpg',
        'https://live.staticflickr.com/7341/12795733984_4e56611314_b.jpg',
        'https://live.staticflickr.com/4520/37723569205_d8aaef512f_b.jpg',
        'https://live.staticflickr.com/4578/37893852474_f78ae54a12_b.jpg',
        'https://live.staticflickr.com/977/41713888251_a1faa3b85e_b.jpg',
        'https://live.staticflickr.com/8108/8632995730_0487b35db6_b.jpg',
        'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvaXM3OTAyLWltYWdlLWt3eXM4bm1rLmpwZw.jpg',
        'https://live.staticflickr.com/65535/51488976788_8d92acee1a_b.jpg'
      ],
      'ai-and-frontier-tech': [
        'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1518770660439-4636190af475?w=900&auto=format&fit=crop&q=85',
        'https://cdn.stocksnap.io/img-thumbs/960w/PUWNNLCU1C.jpg',
        'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL3B4NzE4NTktaW1hZ2Uta3d2djc0czIuanBn.jpg',
        'https://cdn.stocksnap.io/img-thumbs/960w/WUBMLJRYEK.jpg',
        'https://live.staticflickr.com/65535/55501146373_053b565cb9_b.jpg',
        'https://live.staticflickr.com/65535/55166489144_0afbb227c9_b.jpg',
        'https://live.staticflickr.com/8624/16825122555_3fa958b022_b.jpg'
      ],
      'stocks-and-equities': [
        'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1535320903710-d993d3d77d29?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1612010167108-3e6b327405f0?w=900&auto=format&fit=crop&q=85',
        'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbnMxODE5LWltYWdlLWt3dnduMWU2LmpwZw.jpg',
        'https://live.staticflickr.com/44/132198746_a2f53e2ee1_b.jpg',
        'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHg3Njc0NzEtaW1hZ2Uta3d5b2toOGIuanBn.jpg',
        'https://cdn.stocksnap.io/img-thumbs/960w/I6XJM4PDE1.jpg',
        'https://live.staticflickr.com/4127/5165286348_eb2019dfab_b.jpg',
        'https://live.staticflickr.com/5218/5526839767_8447099faa_b.jpg'
      ],
      'macro-and-banking': [
        'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1501167786227-4cba60f6d58f?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1444723121867-7a241cacace9?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1580519542036-c47de6196ba5?w=900&auto=format&fit=crop&q=85',
        'https://live.staticflickr.com/4338/36910566446_5eb86051fa_b.jpg',
        'https://live.staticflickr.com/65535/49179572796_49dec043dc_b.jpg',
        'https://live.staticflickr.com/4722/26224196568_bde2f2ee10_b.jpg',
        'https://live.staticflickr.com/65535/53850602637_08e6d86415_b.jpg',
        'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA5L2xvYzIwMjE3NTYwNTMtaW1hZ2UuanBn.jpg'
      ],
      'banking-and-fintech': [
        'https://images.unsplash.com/photo-1501167786227-4cba60f6d58f?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=900&auto=format&fit=crop&q=85',
        'https://live.staticflickr.com/4338/36910566446_5eb86051fa_b.jpg',
        'https://live.staticflickr.com/4207/35498701845_e9eec32bcf_b.jpg',
        'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA5L2xvYzIwMjE3NTYwNTMtaW1hZ2UuanBn.jpg',
        'https://cdn.stocksnap.io/img-thumbs/960w/PWNRDMPYG1.jpg'
      ],
      'policy-and-ratecuts': [
        'https://images.unsplash.com/photo-1501167786227-4cba60f6d58f?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1444723121867-7a241cacace9?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1580519542036-c47de6196ba5?w=900&auto=format&fit=crop&q=85',
        'https://live.staticflickr.com/65535/49179572796_49dec043dc_b.jpg',
        'https://live.staticflickr.com/4722/26224196568_bde2f2ee10_b.jpg',
        'https://live.staticflickr.com/4898/45879048151_5bf8655ec7_b.jpg',
        'https://live.staticflickr.com/65535/40877065723_172f507480_b.jpg'
      ],
      'energy-and-commodities': [
        'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTExL2ZsMzkzMTAwNzUxMy1pbWFnZS5qcGc.jpg',
        'https://live.staticflickr.com/65535/52543818999_c5f6093b56_b.jpg',
        'https://images.unsplash.com/photo-1610375461246-83df859d849d?w=900&auto=format&fit=crop&q=85',
        'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL3B4MTI0NzM1Ni1pbWFnZS1rd3Z3NGl4di5qcGc.jpg'
      ],
      'cricket-and-sports': [
        'https://images.unsplash.com/photo-1531415074968-036ba1b575da?w=900&auto=format&fit=crop&q=85',
        'https://upload.wikimedia.org/wikipedia/commons/a/ad/Raipur_international_Cricket_stadium_2.png',
        'https://cdn.stocksnap.io/img-thumbs/960w/UBTHHULIFA.jpg',
        'https://live.staticflickr.com/65535/50032703797_b8cb845620_b.jpg',
        'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=900&auto=format&fit=crop&q=85',
        'https://live.staticflickr.com/65535/51936152889_20d81f3ccd_b.jpg',
        'https://live.staticflickr.com/8517/29083115172_9f48652a06_b.jpg',
        'https://cdn.stocksnap.io/img-thumbs/960w/A4XHGDNAFO.jpg',
        'https://upload.wikimedia.org/wikipedia/commons/6/6d/Raipur_International_Cricket_Stadium.png',
        'https://live.staticflickr.com/774/22052516209_b70f76b683_b.jpg',
        'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1517649763962-0c623066013b?w=900&auto=format&fit=crop&q=85'
      ],
      'entertainment': [
        'https://images.unsplash.com/photo-1478720568477-152d9b164e26?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=900&auto=format&fit=crop&q=85'
      ],
      'auto': [
        'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=900&auto=format&fit=crop&q=85',
        'https://images.unsplash.com/photo-1560958089-b8a1929cea89?w=900&auto=format&fit=crop&q=85'
      ]
    };
    const defaultImg = 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=900&auto=format&fit=crop&q=85';
    const primary = story && story.image ? story.image : defaultImg;
    if (primary.includes('.svg')) return primary;
    const baseKey = (u) => (u || '').split('?')[0];

    if (!usedGridImages.has(baseKey(primary))) {
      usedGridImages.add(baseKey(primary));
      return primary;
    }

    // Only rotate within the story's own category pool so we never swap to an unrelated topic
    const slug = (story && story.categorySlug) || '';
    const sameCategoryPool = categoryPools[slug];
    if (sameCategoryPool) {
      for (const candidate of sameCategoryPool) {
        if (!usedGridImages.has(baseKey(candidate))) {
          usedGridImages.add(baseKey(candidate));
          return candidate;
        }
      }
    }
    return primary;
  }

  renderDaily10Cards(filterCategory = null) {
    const container = document.getElementById('newsCardsGrid');
    const loadMoreWrap = document.getElementById('homeLoadMoreWrap');
    if (!container) return;

    const activeFilter = filterCategory || this.state.homeCategoryFilter || 'all';
    const homeScoreStrip = document.getElementById('homeCricketScoreStrip');
    if (homeScoreStrip) {
      if (activeFilter === 'cricket-and-sports') {
        this.renderLiveCricketScoreStrip('homeCricketScoreStrip');
      } else {
        homeScoreStrip.style.display = 'none';
        homeScoreStrip.innerHTML = '';
      }
    }

    const all = this.getAllArticles();
    const longForm = all.filter(a => !a.isLiveScraped);

    if (this.state.aiArticlesLoading && longForm.length === 0 && (!this.state.aiArticles || this.state.aiArticles.length === 0)) {
      const hasSsrCards = Boolean(container.querySelector('.story-card:not(.skeleton-card)'));
      if (!hasSsrCards) {
        container.innerHTML = this.renderSkeletonCards(6);
        if (loadMoreWrap) loadMoreWrap.innerHTML = '';
      }
      return;
    }

    let items = longForm.length > 0 ? longForm : all;

    if (activeFilter === 'trending') {
      items = items.filter(a => a.isTrending || a.categorySlug === 'trending' || (a.tags && a.tags.some(t => t.toLowerCase().includes('trending'))));
    } else if (activeFilter !== 'all') {
      items = items.filter(a => a.categorySlug === activeFilter || (a.category && a.category.toLowerCase().includes(activeFilter.replace(/-/g, ' '))));
    }

    if (items.length === 0) {
      container.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 3rem 1rem; color: var(--text-muted); font-family: var(--font-mono); font-size: 0.88rem;">
          No dispatches found in this category for today's edition.
        </div>
      `;
      if (loadMoreWrap) loadMoreWrap.innerHTML = '';
      return;
    }

    const limit = this.state.homeVisibleCount || 24;
    const visibleItems = items.slice(0, limit);
    const remaining = items.length - visibleItems.length;
    const usedGridImages = new Set();

    container.innerHTML = visibleItems.map((story, idx) => {
      const cardImg = this.getUniqueGridImage(story, usedGridImages);
      const cardHtml = this.renderStoryCardHtml(story, cardImg, {
        isLead: idx === 0,
        showTrending: true,
        showSource: true
      });
      const infeedHtml = (idx + 1) % 6 === 0 ? adService.getSlotHtml('infeed') : '';
      return infeedHtml
        ? `${cardHtml}<div class="ad-slot-wrap ad-slot-infeed">${infeedHtml}</div>`
        : cardHtml;
    }).join('');

    if (loadMoreWrap) {
      loadMoreWrap.innerHTML = remaining > 0 ? `
        <button class="btn-load-more" onclick="window.trinityApp.loadMoreHomeArticles()">
          <span>Load More Dispatches</span>
          <span class="load-more-count">${Math.min(24, remaining)} of ${remaining} remaining</span>
        </button>
      ` : '';
    }
    adService.pushAds();
  }

  renderPerspectivesList() {
    const container = document.getElementById('foundingColumnsGrid');
    if (!container) return;

    container.innerHTML = EDITORIAL_OPINIONS.map(op => `
      <div class="columnist-card" onclick="window.trinityApp.navigate('perspective/${op.slug || op.id}')">
        <div class="columnist-head">
          <img src="${op.avatar}" alt="${op.author}">
          <div>
            <div class="columnist-name">${op.author}</div>
            <div class="columnist-role">${op.role}</div>
          </div>
        </div>
        <div class="columnist-quote-icon">“</div>
        <h3 class="columnist-title">${op.title}</h3>
        <p class="columnist-snippet">${op.snippet}</p>
      </div>
    `).join('');
  }

  /* ==================== PAGE VIEW 2: Dedicated Standalone Article Page ==================== */
  renderArticleMarketContext(article) {
    if (!article) return '';
    const rawData = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    if (!Array.isArray(rawData) || !rawData.length) return '';

    const headText = `${article.title || ''} ${article.subtitle || ''}`.toLowerCase();
    const bodyText = `${(article.content || '').replace(/<[^>]+>/g, ' ')}`.toLowerCase();

    const rules = [
      // Prominent companies, people & stocks
      { re: /\b(berkshire|buffett|warren buffett|charlie munger|greg abel|brk[.\-]?b)\b/, syms: ['BRK.B', 'BRK-B'] },
      { re: /\b(nvidia|jensen huang|nvda)\b/, syms: ['NVDA'] },
      { re: /\b(apple|tim cook|iphone|macbook|aapl)\b/, syms: ['AAPL'] },
      { re: /\b(tesla|elon musk|cybertruck|tsla)\b/, syms: ['TSLA'] },
      { re: /\b(microsoft|satya nadella|msft)\b/, syms: ['MSFT'] },
      { re: /\b(google|alphabet|sundar pichai|deepmind|gemini|googl)\b/, syms: ['GOOGL'] },
      { re: /\b(amazon|aws|jeff bezos|andy jassy|amzn)\b/, syms: ['AMZN'] },
      { re: /\b(meta platforms|facebook|instagram|zuckerberg|meta)\b/, syms: ['META'] },
      { re: /\b(amd|lisa su)\b/, syms: ['AMD'] },
      { re: /\b(broadcom|avgo)\b/, syms: ['AVGO'] },
      { re: /\b(intel|intc)\b/, syms: ['INTC'] },
      { re: /\b(tsmc|taiwan semiconductor|asml)\b/, syms: ['TSM', 'ASML'] },
      { re: /\b(anthropic|claude)\b/, syms: ['ANT', 'NVDA'] },
      { re: /\b(spacex|starlink)\b/, syms: ['SPCX', 'TSLA'] },
      { re: /\b(micron)\b/, syms: ['MU', 'NVDA'] },
      { re: /\b(openai|chatgpt|perplexity|ai chip|data cent(?:er|re))\b/, syms: ['NVDA', 'MSFT', 'GOOGL'] },
      { re: /\b(jpmorgan|jp morgan|jamie dimon|jpm)\b/, syms: ['JPM'] },
      { re: /\b(goldman sachs|goldman)\b/, syms: ['GS', 'JPM'] },
      { re: /\b(bank of america|morgan stanley|citigroup)\b/, syms: ['BAC', 'MS', 'C'] },
      { re: /\b(coinbase|microstrategy|strategy buys|saylor)\b/, syms: ['COIN', 'MSTR', 'BTC-USD'] },
      { re: /\b(netflix|nflx)\b/, syms: ['NFLX'] },
      { re: /\b(oracle|orcl)\b/, syms: ['ORCL'] },
      { re: /\b(palantir|pltr)\b/, syms: ['PLTR'] },
      { re: /\b(salesforce|adobe|crm|adbe)\b/, syms: ['CRM', 'ADBE'] },
      { re: /\b(exxon|chevron|bp\b|shell\b|north sea)\b/, syms: ['XOM', 'CVX', 'BRENT'] },
      { re: /\b(eli lilly|novo nordisk|pfizer|merck)\b/, syms: ['LLY', 'NVO', 'PFE'] },
      { re: /\b(walmart|costco|target)\b/, syms: ['WMT', 'COST'] },
      { re: /\b(nike|disney|uber|airbnb|spotify|paypal|visa|mastercard)\b/, syms: ['NKE', 'DIS', 'UBER', 'ABNB', 'SPOT', 'PYPL', 'V', 'MA'] },
      // Crypto
      { re: /\b(bitcoin|btc|satoshi|spot bitcoin etf)\b/, syms: ['BTC-USD', 'BTC'] },
      { re: /\b(ethereum|eth\b|vitalik)\b/, syms: ['ETH-USD', 'ETH'] },
      { re: /\b(solana|sol\b)\b/, syms: ['SOL-USD', 'SOL'] },
      { re: /\b(xrp|ripple)\b/, syms: ['XRP-USD', 'XRP'] },
      { re: /\b(binance|bnb)\b/, syms: ['BNB-USD', 'BNB'] },
      { re: /\b(dogecoin|doge)\b/, syms: ['DOGE-USD', 'DOGE'] },
      { re: /\b(cardano|ada)\b/, syms: ['ADA-USD', 'ADA'] },
      // India bluechips & indices
      { re: /\b(reliance|mukesh ambani|jio)\b/, syms: ['RELIANCE'] },
      { re: /\b(tcs|tata consultancy)\b/, syms: ['TCS'] },
      { re: /\b(tata steel|tata group)\b/, syms: ['TATASTEEL', 'TCS'] },
      { re: /\b(hdfc bank|hdfc)\b/, syms: ['HDFCBANK'] },
      { re: /\b(icici bank|icici)\b/, syms: ['ICICIBANK'] },
      { re: /\b(infosys|infy)\b/, syms: ['INFY'] },
      { re: /\b(state bank|sbi)\b/, syms: ['SBIN'] },
      { re: /\b(bharti airtel|airtel)\b/, syms: ['BHARTIARTL'] },
      { re: /\b(adani)\b/, syms: ['ADANIPORTS'] },
      { re: /\b(bajaj finance|bajaj)\b/, syms: ['BAJFINANCE'] },
      { re: /\b(larsen|l&t)\b/, syms: ['LT'] },
      { re: /\b(maruti|mahindra)\b/, syms: ['MARUTI', 'M&M'] },
      { re: /\b(itc\b|hindustan unilever|hul|titan|sun pharma|ultratech|jsw|hcl tech)\b/, syms: ['ITC', 'HINDUNILVR', 'TITAN', 'SUNPHARMA'] },
      { re: /\b(nifty|dalal street|nse)\b/, syms: ['NIFTY50', 'NIFTY'], isIndiaIndex: true },
      { re: /\b(sensex|bse)\b/, syms: ['SENSEX'], isIndiaIndex: true },
      // Macro & Commodities
      { re: /\b(silver|xagusd|mcx silver|precious metal(?:s)?)\b/, syms: ['SILVER', 'USD-INR'] },
      { re: /\b(aluminium|aluminum|copper|zinc|vedanta|hindalco)\b/, syms: ['NIFTY50', 'USD-INR'] },
      { re: /\b(gold|bullion|mcx gold)\b/, syms: ['GOLD'] },
      { re: /\b(crude|brent|wti|opec|oil price|petroleum|hormuz)\b/, syms: ['BRENT', 'OIL'] },
      { re: /\b(nasdaq|ai stocks|tech stocks|semiconductor)\b/, syms: ['NASDAQ'] },
      { re: /\b(s&p 500|wall street|fed|federal reserve|treasury|yields)\b/, syms: ['SP500'] },
      { re: /\b(rupee|usd\/inr|inr)\b/, syms: ['USD-INR'] },
      { re: /\b(dollar|dxy|forex)\b/, syms: ['DXY'] }
    ];

    const matched = [];
    const seenSym = new Set();
    const isIndiaStory = article.categorySlug === 'indian-markets'
      || article.categorySlug === 'india'
      || /\b(india|indian|nse|bse|sebi|rbi|dalal|nifty|sensex|rupee)\b/.test(headText);

    const addMatchesFrom = (targetText, skipBroadIndiaUnlessIndiaStory = false) => {
      for (const rule of rules) {
        if (matched.length >= 3) break;
        if (skipBroadIndiaUnlessIndiaStory && rule.isIndiaIndex && !isIndiaStory) continue;
        if (rule.re.test(targetText)) {
          for (const sym of rule.syms) {
            if (matched.length >= 3) break;
            const asset = rawData.find(m => m.symbol === sym);
            if (asset && !seenSym.has(asset.symbol)) {
              seenSym.add(asset.symbol);
              matched.push(asset);
              if (!rule.syms.includes('BRENT') && !rule.syms.includes('USD-INR')) break;
            }
          }
        }
      }
    };

    // Priority 1: Always match headline + subtitle first so passing body mentions never hijack the hero stock
    addMatchesFrom(headText, false);

    // Priority 2: Only scan article body when headline/subtitle had no clear ticker match
    if (matched.length === 0) {
      addMatchesFrom(bodyText, true);
    }

    // Category-level fallback only for pure financial/markets/macro desks
    if (matched.length === 0) {
      const catFallbacks = {
        'crypto-and-digital-assets': ['BTC-USD', 'ETH-USD'],
        'indian-markets': ['NIFTY50', 'SENSEX'],
        'stocks-and-equities': ['SP500', 'NASDAQ'],
        'macro-and-banking': ['SP500', 'US10Y'],
        'energy-and-commodities': ['GOLD', 'BRENT']
      };
      const fb = catFallbacks[article.categorySlug];
      if (fb) {
        for (const sym of fb) {
          const asset = rawData.find(m => m.symbol === sym);
          if (asset && !seenSym.has(asset.symbol)) {
            seenSym.add(asset.symbol);
            matched.push(asset);
          }
        }
      }
    }

    if (matched.length === 0) return '';

    return `
      <div class="article-market-context" aria-label="Live Market Context">
        <div class="amc-header">
          <span class="amc-kicker">● LIVE MARKET CONTEXT</span>
          <a href="#/charts" class="amc-screener-link">Open Terminal Charts &rarr;</a>
        </div>
        <div class="amc-grid">
          ${matched.map(m => {
      const spark = this.chartService ? this.chartService.generateSvgSparkline(m.value, m.symbol, m.positive, 110, 26, m.sparkline7d) : '';
      return `
              <div class="amc-card" onclick="window.trinityApp.navigate('ticker/${m.symbol}')" title="Open ${this.escapeHtml(m.name || m.symbol)} quote">
                <div class="amc-card-top">
                  <span class="amc-sym">${this.escapeHtml(m.symbol)}</span>
                  ${this.renderTrendBadge(m.change, m.positive)}
                </div>
                <div class="amc-price">${this.escapeHtml(m.value)}</div>
                <div class="amc-spark">${spark}</div>
                <div class="amc-foot">
                  <span class="amc-name">${this.escapeHtml(m.name || m.symbol)}</span>
                  <button class="btn-explain-move compact" onclick="event.stopPropagation(); window.trinityApp.openExplainMove('${m.symbol}')" title="Explain why ${this.escapeHtml(m.symbol)} moved">${this.uiIcon('pulse', 11)} Why?</button>
                </div>
              </div>
            `;
    }).join('')}
        </div>
      </div>
    `;
  }

  isCoreBinanceAsset(symbol = '') {
    const base = String(symbol || '').replace(/-USD$|-INR$/i, '').toUpperCase();
    const core = new Set([
      'BTC', 'ETH', 'BNB', 'XRP', 'SOL', 'DOGE', 'ADA', 'TRX',
      'AVAX', 'TON', 'SHIB', 'LINK', 'DOT', 'SUI', 'XLM', 'HBAR', 'LTC', 'BCH', 'UNI',
      'NEAR', 'APT', 'PEPE', 'AAVE', 'ARB', 'OP', 'ATOM', 'FIL', 'ICP', 'VET', 'INJ',
      'SEI', 'RENDER', 'FET', 'TAO', 'ENA', 'WLD', 'BONK', 'FLOKI', 'TIA', 'IMX', 'GRT',
      'ALGO', 'RUNE', 'MKR', 'LDO', 'CRV', 'CAKE', 'PENGU', 'TRUMP'
    ]);
    return core.has(base);
  }

  isStablecoinSymbol(symbol = '') {
    const base = String(symbol || '').replace(/-USD$|-INR$/i, '').toUpperCase();
    return new Set(['USDT', 'USDC', 'FDUSD', 'DAI', 'USDS', 'TUSD', 'PYUSD', 'USDE', 'BUSD']).has(base);
  }

  renderBinanceLogoSvg(size = 24) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M32 10L46.5 24.5L41 30L32 21L23 30L17.5 24.5L32 10Z" fill="#F0B90B"/><path d="M12 27.2L16.8 32L12 36.8L7.2 32L12 27.2Z" fill="#F0B90B"/><path d="M32 26.8L37.2 32L32 37.2L26.8 32L32 26.8Z" fill="#F0B90B"/><path d="M52 27.2L56.8 32L52 36.8L47.2 32L52 27.2Z" fill="#F0B90B"/><path d="M32 54L46.5 39.5L41 34L32 43L23 34L17.5 39.5L32 54Z" fill="#F0B90B"/></svg>`;
  }

  renderLedgerLogoSvg(size = 22) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="10" y="7" width="19" height="34" rx="3.5" stroke="#e4e4e7" stroke-width="2.4"/><rect x="14.5" y="13" width="10" height="10" rx="1.5" stroke="#a1a1aa" stroke-width="1.8"/><circle cx="19.5" cy="32" r="2.2" fill="#f4f4f5"/><path d="M29 22H35C36.6 22 38 23.4 38 25V36C38 37.6 36.6 39 35 39H26" stroke="#a1a1aa" stroke-width="2" stroke-linecap="round"/></svg>`;
  }

  renderTrezorLogoSvg(size = 22) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M17 19V14C17 10.1 20.1 7 24 7C27.9 7 31 10.1 31 14V19" stroke="#e4e4e7" stroke-width="2.8" stroke-linecap="round"/><path d="M12 19H36V32.5L24 41L12 32.5V19Z" stroke="#a1a1aa" stroke-width="2.4" stroke-linejoin="round"/><rect x="21.5" y="24" width="5" height="7" rx="1.2" fill="#f4f4f5"/></svg>`;
  }

  buildMiniPartnerCardHtml(kind, symbol = '') {
    const rawClean = String(symbol || '').replace(/-USD$|-INR$|\.NS$/i, '');
    const cleanSym = this.escapeHtml(rawClean);
    const nonStable = !!cleanSym && !this.isStablecoinSymbol(symbol);
    if (kind === 'binance') {
      const title = nonStable && this.isCoreBinanceAsset(symbol) ? `Trade ${cleanSym} on Binance` : 'Trade Crypto on Binance';
      return `
        <a href="https://www.binance.com/en/join?ref=59466101" target="_blank" rel="sponsored noopener noreferrer" class="crypto-mini-partner">
          <div class="crypto-mini-icon is-binance" aria-hidden="true">${this.renderBinanceLogoSvg(22)}</div>
          <div class="crypto-mini-copy">
            <div class="crypto-mini-title">${title}</div>
            <div class="crypto-mini-sub">Spot &amp; futures liquidity</div>
          </div>
          <span class="crypto-mini-cta">Open &rarr;</span>
        </a>
      `;
    }
    if (kind === 'trezor') {
      const trezorOfferId = rawClean.toUpperCase() === 'BTC' ? '235' : '133';
      const title = nonStable ? `Store ${cleanSym} on Trezor` : 'Trezor Hardware Wallet';
      return `
        <a href="https://affil.trezor.io/aff_c?offer_id=${trezorOfferId}&aff_id=847256" target="_blank" rel="sponsored noopener noreferrer" class="crypto-mini-partner">
          <div class="crypto-mini-icon is-trezor" aria-hidden="true">${this.renderTrezorLogoSvg(20)}</div>
          <div class="crypto-mini-copy">
            <div class="crypto-mini-title">${title}</div>
            <div class="crypto-mini-sub">Open-source cold storage</div>
          </div>
          <span class="crypto-mini-cta is-subtle">Trezor &rarr;</span>
        </a>
      `;
    }
    if (kind === 'ledger') {
      const title = nonStable ? `Store ${cleanSym} on Ledger` : 'Cold Storage on Ledger';
      return `
        <a href="https://shop.ledger.com/?r=60993ea1317a&tracker=trinity9" target="_blank" rel="sponsored noopener noreferrer" class="crypto-mini-partner">
          <div class="crypto-mini-icon is-ledger" aria-hidden="true">${this.renderLedgerLogoSvg(20)}</div>
          <div class="crypto-mini-copy">
            <div class="crypto-mini-title">${title}</div>
            <div class="crypto-mini-sub">Hardware cold storage</div>
          </div>
          <span class="crypto-mini-cta is-subtle">Ledger &rarr;</span>
        </a>
      `;
    }
    const tvTitle = cleanSym ? `Analyze ${cleanSym} on TradingView` : 'Pro Charts on TradingView';
    return `
      <a href="https://www.tradingview.com/?aff_id=1177343&aff_sub=ticker_footer&source=trinity9" target="_blank" rel="sponsored noopener noreferrer" class="crypto-mini-partner">
        <div class="crypto-mini-icon is-tv" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="6" y="8" width="36" height="32" rx="4" fill="#111827" stroke="#3f3f46" stroke-width="2.4"/><path d="M13 30L20 22L26 26L35 16" stroke="#2ebd85" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
        <div class="crypto-mini-copy">
          <div class="crypto-mini-title">${tvTitle}</div>
          <div class="crypto-mini-sub">Full indicators &amp; $15 plan credit</div>
        </div>
        <span class="crypto-mini-cta">Chart &rarr;</span>
      </a>
    `;
  }

  renderCryptoPartnersStripHtml(symbol = '', mode = 'charts') {
    if (mode === 'ticker-binance') {
      return `
        <aside class="crypto-partner-strip is-single" aria-label="Binance Exchange Partner">
          <div class="crypto-partner-strip-head">
            <span class="partner-badge">EXCHANGE PARTNER &bull; SPONSORED</span>
            <a href="/disclaimer.html" class="partner-disclosure-link"><span class="partner-disc-long">Affiliate </span>Disclosure</a>
          </div>
          <div class="crypto-partner-strip-grid is-one">
            ${this.buildMiniPartnerCardHtml('binance', symbol)}
          </div>
        </aside>
      `;
    }
    if (mode === 'ticker-custody') {
      return `
        <aside class="crypto-partner-strip" aria-label="Self-Custody Hardware Wallets" style="margin-top: 1.5rem;">
          <div class="crypto-partner-strip-head">
            <span class="partner-badge">SELF-CUSTODY WALLETS &bull; SPONSORED</span>
            <a href="/disclaimer.html" class="partner-disclosure-link"><span class="partner-disc-long">Affiliate </span>Disclosure</a>
          </div>
          <div class="crypto-partner-strip-grid">
            ${this.buildMiniPartnerCardHtml('trezor', symbol)}
            ${this.buildMiniPartnerCardHtml('ledger', symbol)}
          </div>
        </aside>
      `;
    }
    if (mode === 'ticker-tradingview') {
      return `
        <aside class="crypto-partner-strip is-single" aria-label="TradingView Pro Charting" style="margin-top: 1.5rem;">
          <div class="crypto-partner-strip-head">
            <span class="partner-badge">CHARTING PARTNER &bull; SPONSORED</span>
            <a href="/disclaimer.html" class="partner-disclosure-link"><span class="partner-disc-long">Affiliate </span>Disclosure</a>
          </div>
          <div class="crypto-partner-strip-grid is-one">
            ${this.buildMiniPartnerCardHtml('tradingview', symbol)}
          </div>
        </aside>
      `;
    }
    return `
      <aside class="crypto-partner-strip" aria-label="Crypto Exchange and Self-Custody Partners">
        <div class="crypto-partner-strip-head">
          <span class="partner-badge">CRYPTO PARTNERS &bull; SPONSORED</span>
          <a href="/disclaimer.html" class="partner-disclosure-link"><span class="partner-disc-long">Affiliate </span>Disclosure</a>
        </div>
        <div class="crypto-partner-strip-grid">
          ${this.buildMiniPartnerCardHtml('binance', symbol)}
          ${this.buildMiniPartnerCardHtml('trezor', symbol)}
        </div>
      </aside>
    `;
  }

  renderBinancePartnerCardHtml(assetLabel = 'Crypto Markets') {
    const cleanSym = this.escapeHtml(String(assetLabel || '').replace(/-USD$|-INR$/i, ''));
    const useSym = !!cleanSym && this.isCoreBinanceAsset(assetLabel);
    const title = useSym ? `Trade ${cleanSym} Spot &amp; Futures on Binance` : 'Explore Global Crypto Liquidity on Binance';
    return `
      <aside class="partner-tool-card" aria-label="Binance Exchange Partner" style="margin: 1rem 0 1.25rem;">
        <div class="partner-tool-top">
          <span class="partner-badge">EXCHANGE PARTNER &bull; SPONSORED</span>
          <a href="/disclaimer.html" class="partner-disclosure-link">Affiliate Disclosure</a>
        </div>
        <div class="partner-tool-body">
          <div class="partner-tool-thumb" aria-hidden="true" style="background: #181A20; border-color: rgba(240, 185, 11, 0.35);">
            ${this.renderBinanceLogoSvg(34)}
          </div>
          <div class="partner-tool-copy">
            <div class="partner-tool-title">${title}</div>
            <p class="partner-tool-desc">Deep global liquidity &amp; live order books. Crypto involves risk; TRINITY9 may earn a commission.</p>
          </div>
          <a href="https://www.binance.com/en/join?ref=59466101" target="_blank" rel="sponsored noopener noreferrer" class="partner-cta-btn">
            Open Binance &rarr;
          </a>
        </div>
      </aside>
    `;
  }

  renderArticleSourcesHtml(article) {
    if (!article) return '';
    const src = article.sourceAttribution || {};
    const publisher = String(src.publisher || '').trim();
    const rawUrl = String(src.url || '').trim();
    const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
    const eventNote = String(article.verifiedSourceEvent || '').trim();

    let primaryHtml = 'Compiled from verified wire reporting and public disclosures.';
    if (publisher && url) {
      primaryHtml = `Primary reporting via <a href="${this.escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:var(--text-primary);text-decoration:underline;text-underline-offset:3px;font-weight:600;">${this.escapeHtml(publisher)} &#8599;</a>${eventNote ? ` &mdash; <em>"${this.escapeHtml(eventNote)}"</em>` : ''}`;
    } else if (url) {
      primaryHtml = `Primary reporting: <a href="${this.escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:var(--text-primary);text-decoration:underline;text-underline-offset:3px;font-weight:600;">View original source dispatch &#8599;</a>`;
    } else if (publisher) {
      primaryHtml = `Primary reporting attributed to <strong>${this.escapeHtml(publisher)}</strong>${eventNote ? ` &mdash; <em>"${this.escapeHtml(eventNote)}"</em>` : ''}`;
    } else if (eventNote) {
      primaryHtml = `Source wire basis: <em>"${this.escapeHtml(eventNote)}"</em>`;
    }

    return `
      <div class="article-sources-card" style="margin: 1.75rem 0; padding: 1rem 1.2rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--bg-card); font-size: 0.82rem; color: var(--text-secondary); line-height: 1.58;">
        <div style="font-family: var(--font-sans); font-size: 0.7rem; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-primary); margin-bottom: 0.45rem;">Sources &amp; How We Know</div>
        <div style="margin-bottom: 0.4rem;">${primaryHtml}</div>
        <div style="color: var(--text-muted); font-size: 0.78rem;">
          Live quotes and telemetry reflect real-time feeds (Yahoo Finance, CoinGecko, NSE India, Alternative.me). Editorial context and takeaways are prepared separately by TRINITY9.
          <a href="/editorial-policy.html" style="color: var(--text-primary); text-decoration: underline;">Editorial Policy</a> &middot;
          <a href="#/contact" style="color: var(--text-primary); text-decoration: underline;">Report an error</a>
        </div>
      </div>
    `;
  }

  renderArticlePartnerOffer(article) {
    if (!article) return '';
    const isCryptoDesk = article.categorySlug === 'crypto-and-digital-assets';
    const isTaxOrFinanceDesk = ['macro-and-banking', 'stocks-and-equities', 'indian-markets'].includes(article.categorySlug);
    const text = `${article.title || ''} ${article.subtitle || ''}`;
    const mentionsCrypto = /\b(bitcoin|btc|ethereum|eth|solana|sol|crypto|wallet|self-custody|blockchain|ledger|coinbase|binance)\b/i.test(text);
    const mentionsTax = /\b(tax|irs|capital gains|filing|audit|compliance|accounting|report)\b/i.test(text);

    if (isCryptoDesk || mentionsCrypto || (isTaxOrFinanceDesk && mentionsTax)) {
      const mentionsCustody = /\b(wallet|self-custody|cold storage|hack|breach|ledger|trezor|seed phrase|quantum)\b/i.test(text);
      const mentionsExchangeTrade = /\b(binance|exchange|spot|futures|trading|rally|surge|dip|price|altcoin|solana|xrp|etf|liquidity|volume)\b/i.test(text);
      if (!mentionsTax && !mentionsCustody && mentionsExchangeTrade) {
        return this.renderBinancePartnerCardHtml('Crypto');
      }
      let useCoinLedger = false;
      if (mentionsTax && !mentionsCustody) {
        useCoinLedger = true;
      } else if (!mentionsCustody) {
        const seed = (article.slug || article.id || '').length;
        useCoinLedger = seed % 2 === 1;
      }

      if (useCoinLedger) {
        return `
          <aside class="partner-tool-card" aria-label="Partner Tax Resource">
            <div class="partner-tool-top">
              <span class="partner-badge">PARTNER RESOURCE &bull; SPONSORED</span>
              <a href="/disclaimer.html" class="partner-disclosure-link">Affiliate Disclosure</a>
            </div>
            <div class="partner-tool-body">
              <a href="https://coinledger.io?fpr=trinity9" target="_blank" rel="sponsored noopener noreferrer" class="partner-banner-link">
                <img src="/assets/coinledger-banner.jpg" alt="CoinLedger Crypto Taxes Done In Minutes" class="partner-banner-img" loading="lazy">
              </a>
              <div class="partner-tool-copy">
                <div class="partner-tool-title">Crypto Taxes Done in Minutes with CoinLedger</div>
                <p class="partner-tool-desc">Import trades automatically and generate tax reports fast. Use code <strong>CRYPTOTAX10</strong> for <strong>10% off</strong>. TRINITY9 may earn a commission at no extra cost to you.</p>
              </div>
              <a href="https://coinledger.io?fpr=trinity9" target="_blank" rel="sponsored noopener noreferrer" class="partner-cta-btn">
                Get 10% Off &rarr;
              </a>
            </div>
          </aside>
        `;
      }

      const useTrezor = !/\bledger\b/i.test(text) && (/\b(trezor|bitcoin|btc)\b/i.test(text) || ((article.slug || article.id || '').length % 2 === 0));
      if (useTrezor) {
        return `
          <aside class="partner-tool-card" aria-label="Trezor Cold Storage Partner">
            <div class="partner-tool-top">
              <span class="partner-badge">PARTNER RESOURCE &bull; SPONSORED</span>
              <a href="/disclaimer.html" class="partner-disclosure-link">Affiliate Disclosure</a>
            </div>
            <div class="partner-tool-body">
              <div class="partner-tool-thumb" aria-hidden="true">
                ${this.renderTrezorLogoSvg(32)}
              </div>
              <div class="partner-tool-copy">
                <div class="partner-tool-title">Secure Your Bitcoin &amp; Crypto Offline with Trezor</div>
                <p class="partner-tool-desc">Open-source Trezor hardware wallets isolate your recovery seed offline away from exchange risk. TRINITY9 may earn a commission at no extra cost.</p>
              </div>
              <a href="https://affil.trezor.io/aff_c?offer_id=133&aff_id=847256" target="_blank" rel="sponsored noopener noreferrer" class="partner-cta-btn">
                Explore Trezor &rarr;
              </a>
            </div>
          </aside>
        `;
      }

      return `
        <aside class="partner-tool-card" aria-label="Partner Security Resource">
          <div class="partner-tool-top">
            <span class="partner-badge">PARTNER RESOURCE &bull; SPONSORED</span>
            <a href="/disclaimer.html" class="partner-disclosure-link">Affiliate Disclosure</a>
          </div>
          <div class="partner-tool-body">
            <div class="partner-tool-thumb" aria-hidden="true">
              <svg width="40" height="40" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="8" y="6" width="22" height="36" rx="4" fill="#111827" stroke="#e4e4e7" stroke-width="2"/>
                <rect x="13" y="12" width="12" height="12" rx="2" fill="#050507" stroke="#a1a1aa" stroke-width="1.5"/>
                <circle cx="19" cy="33" r="3" fill="#f4f4f5"/>
                <path d="M27 22H36C38.2 22 40 23.8 40 26V36C40 38.2 38.2 40 36 40H24" stroke="#a1a1aa" stroke-width="2" stroke-linecap="round"/>
                <path d="M16 18L18 20L22 16" stroke="#f4f4f5" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </div>
            <div class="partner-tool-copy">
              <div class="partner-tool-title">Protect Your Crypto Off Exchanges with Ledger</div>
              <p class="partner-tool-desc">Keep Bitcoin, Ethereum, and Solana private keys offline in cold storage. TRINITY9 may earn a commission at no extra cost to you.</p>
            </div>
            <a href="https://shop.ledger.com/?r=60993ea1317a&tracker=trinity9" target="_blank" rel="sponsored noopener noreferrer" class="partner-cta-btn">
              Explore Ledger &rarr;
            </a>
          </div>
        </aside>
      `;
    }

    const amazonPick = matchAmazonPick(article);
    if (amazonPick) {
      return renderAmazonPartnerCard(amazonPick);
    }

    const isTradingOrMarketDesk = ['stocks-and-equities', 'indian-markets', 'macro-and-banking', 'banking-and-fintech', 'policy-and-ratecuts', 'energy-and-commodities', 'global-trade', 'ai-and-frontier-tech', 'private-equity-and-vc', 'commercial-real-estate'].includes(article.categorySlug);
    const mentionsMarketSetup = /\b(stock|stocks|share|shares|nifty|sensex|s&p|nasdaq|dow|gold|crude|oil|forex|usd|yield|fed|rbi|earnings|ipo|rally|selloff|breakout|chart|trader|traders|nvidia|nvda|tsmc|apple|aapl|microsoft|msft|tesla|tsla|meta|amazon|amzn|alphabet|googl|broadcom|amd|intel|palantir|arm)\b/i.test(text);

    if (isTradingOrMarketDesk || (article.categorySlug === 'trending' && mentionsMarketSetup)) {
      return `
        <aside class="partner-tool-card" aria-label="TradingView Charting Resource">
          <div class="partner-tool-top">
            <span class="partner-badge">PARTNER RESOURCE &bull; SPONSORED</span>
            <a href="/disclaimer.html" class="partner-disclosure-link">Affiliate Disclosure</a>
          </div>
          <div class="partner-tool-body">
            <div class="partner-tool-thumb" aria-hidden="true">
              <svg width="40" height="40" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="6" y="8" width="36" height="32" rx="4" fill="#111827" stroke="#3f3f46" stroke-width="2"/>
                <line x1="15" y1="16" x2="15" y2="32" stroke="#2ebd85" stroke-width="2" stroke-linecap="round"/>
                <rect x="12.5" y="20" width="5" height="8" rx="1" fill="#2ebd85"/>
                <line x1="24" y1="14" x2="24" y2="30" stroke="#f6465d" stroke-width="2" stroke-linecap="round"/>
                <rect x="21.5" y="18" width="5" height="7" rx="1" fill="#f6465d"/>
                <line x1="33" y1="12" x2="33" y2="29" stroke="#2ebd85" stroke-width="2" stroke-linecap="round"/>
                <rect x="30.5" y="15" width="5" height="10" rx="1" fill="#2ebd85"/>
              </svg>
            </div>
            <div class="partner-tool-copy">
              <div class="partner-tool-title">Verify Multi-Timeframe Levels on TradingView Before Trading</div>
              <p class="partner-tool-desc">Inspect RSI, volume profiles, institutional support zones, and custom alerts across global equities, Nifty, forex, and commodities before executing entries. Claim a <strong>$15 credit</strong> on your next TradingView plan.</p>
            </div>
            <a href="https://www.tradingview.com/?aff_id=1177343&aff_sub=article&source=trinity9" target="_blank" rel="sponsored noopener noreferrer" class="partner-cta-btn">
              Open TradingView ($15 Off) &rarr;
            </a>
          </div>
        </aside>
      `;
    }

    return '';
  }

  async hydrateArticleBodyFromStaticHtml(slug) {
    if (!slug) return '';
    try {
      const res = await fetch(`./news/${encodeURIComponent(slug)}.html`, { cache: 'no-store' });
      if (!res.ok) return '';
      const html = await res.text();
      if (typeof DOMParser !== 'undefined') {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const bodyEl = doc.querySelector('.article-body');
        if (bodyEl && bodyEl.innerHTML.trim()) return bodyEl.innerHTML;
      }
      const m = html.match(/<div class="article-body"[^>]*>([\s\S]*?)<\/div>\s*(?:<aside|<section|<footer|<\/article>)/i);
      return m ? m[1] : '';
    } catch {
      return '';
    }
  }

  async renderArticleView(slug) {
    const container = document.getElementById('standaloneArticleContainer');
    if (!container) return;
    const renderToken = (this._articleRenderSeq = (this._articleRenderSeq || 0) + 1);

    const rawTarget = decodeURIComponent(slug || '').toLowerCase().trim();
    const normTarget = rawTarget.replace(/[^a-z0-9]/g, '');

    const findMatch = (list) => {
      if (!Array.isArray(list)) return null;
      return list.find(a => {
        if (!a) return false;
        const s = (a.slug || '').toLowerCase().trim();
        const id = (a.id || '').toLowerCase().trim();
        return (
          s === rawTarget ||
          id === rawTarget ||
          s.replace(/[^a-z0-9]/g, '') === normTarget ||
          id.replace(/[^a-z0-9]/g, '') === normTarget
        );
      });
    };

    let all = this.getAllArticles();
    let article = findMatch(all);

    if (!article) {
      article = findArticleBySlugOrId(slug, this.scraperService ? this.scraperService.getArticles() : [], this.state.aiArticles || []);
    }

    // If still loading daily edition from disk/network, show elegant loader and await completion!
    if (!article && this.state.aiArticlesLoading && this.articlesLoadPromise) {
      container.innerHTML = `
        <div style="text-align: center; padding: 6rem 1rem;">
          <div style="width: 32px; height: 32px; border: 2px solid var(--border-subtle); border-top-color: var(--text-primary); border-radius: 50%; margin: 0 auto 1.5rem auto; animation: spin 0.8s linear infinite;"></div>
          <div style="font-family: var(--font-mono); font-size: 0.75rem; letter-spacing: 0.1em; color: var(--text-muted); text-transform: uppercase;">Retrieving Institutional Dispatch...</div>
        </div>
      `;
      try {
        await this.articlesLoadPromise;
        if (renderToken !== this._articleRenderSeq) return;
        all = this.getAllArticles();
        article = findMatch(all) || findArticleBySlugOrId(slug, this.scraperService ? this.scraperService.getArticles() : [], this.state.aiArticles || []);
      } catch (e) { }
    }

    // Fast 14 KB static article hydration first, then fallback to full daily-edition.json
    if (!article || !article.content) {
      container.innerHTML = `
        <div style="text-align: center; padding: 6rem 1rem;">
          <div style="width: 32px; height: 32px; border: 2px solid var(--border-subtle); border-top-color: var(--text-primary); border-radius: 50%; margin: 0 auto 1.5rem auto; animation: spin 0.8s linear infinite;"></div>
          <div style="font-family: var(--font-mono); font-size: 0.75rem; letter-spacing: 0.1em; color: var(--text-muted); text-transform: uppercase;">Loading Full Dispatch...</div>
        </div>
      `;
      if (article && !article.content) {
        const staticBody = await this.hydrateArticleBodyFromStaticHtml(article.slug || slug);
        if (renderToken !== this._articleRenderSeq) return;
        if (staticBody) {
          article.content = staticBody;
          this.ensureFullEditionLoaded().catch(() => { });
        }
      }
      if (!article || !article.content) {
        try {
          await this.ensureFullEditionLoaded();
          if (renderToken !== this._articleRenderSeq) return;
          all = this.getAllArticles();
          article = findMatch(all) || findArticleBySlugOrId(slug, this.scraperService ? this.scraperService.getArticles() : [], this.state.aiArticles || []) || article;
          if (article && !article.content) {
            const fallbackBody = await this.hydrateArticleBodyFromStaticHtml(article.slug || slug);
            if (renderToken !== this._articleRenderSeq) return;
            if (fallbackBody) article.content = fallbackBody;
          }
        } catch (e) { }
      }
    }

    if (renderToken !== this._articleRenderSeq) return;

    if (!article) {
      container.innerHTML = `
        <div style="text-align: center; padding: 6rem 1rem;">
          <div style="font-family: var(--font-mono); font-size: 0.72rem; letter-spacing: 0.1em; color: var(--text-muted); text-transform: uppercase; margin-bottom: 1.5rem;">Dispatch Not Found</div>
          <h2 style="font-family: var(--font-serif); font-size: 2.2rem; margin-bottom: 1rem;">The requested dispatch could not be found.</h2>
          <p style="color: var(--text-secondary); margin-bottom: 2.5rem; max-width: 400px; margin-left: auto; margin-right: auto;">Explore today's verified executive dispatches on the main cover.</p>
          <a href="#/" class="btn-scrape-now" style="display: inline-flex;">← Return to Today's Cover</a>
        </div>
      `;
      return;
    }

    this.state.activeArticle = article;
    this.updateSEO({
      title: article.seoTitle || `${article.title} | TRINITY NEWS`,
      description: article.metaDescription || article.subtitle || 'Breaking news and analysis from TRINITY NEWS.',
      image: article.image,
      type: 'article',
      article: article
    });

    const isSaved = this.state.savedBookmarks.includes(article.id);
    const catSlug = article.categorySlug || 'stocks-and-equities';
    const safeAuthor = this.getSafeAuthor(article.author);

    // Get 3 related articles in same category
    const related = this.getAllArticles()
      .filter(a => a.id !== article.id && (a.category === article.category || a.categorySlug === catSlug))
      .slice(0, 3);

    // Get 4 distinct cross-desk recommendations (never duplicating current article or "More from ..." list)
    const shownRecIds = new Set([article.id, ...related.map(r => r.id)]);
    const allWithImages = this.getAllArticles().filter(a => !shownRecIds.has(a.id) && a.image);
    const crossDesk = allWithImages.filter(a => a.categorySlug !== catSlug);
    const sameDeskExtra = allWithImages.filter(a => a.categorySlug === catSlug);
    const recommendedArticles = [...crossDesk, ...sameDeskExtra].slice(0, 4);

    // Get next/prev articles in the same category
    const sameCategory = this.getAllArticles().filter(a => a.categorySlug === catSlug);
    const currentIdx = sameCategory.findIndex(a => a.id === article.id);
    const prevArticle = currentIdx > 0 ? sameCategory[currentIdx - 1] : null;
    const nextArticle = currentIdx < sameCategory.length - 1 ? sameCategory[currentIdx + 1] : null;

    // Share URL
    const shareUrl = `${window.location.origin}${window.location.pathname}#/article/${article.slug || article.id}`;
    const encodedTitle = encodeURIComponent(article.title);
    const encodedUrl = encodeURIComponent(shareUrl);

    container.innerHTML = `
      <!-- Reading Progress Bar -->
      <div class="article-progress-bar" id="articleProgressBar"></div>

      <!-- Breadcrumb + Smart Back -->
      <nav class="article-breadcrumb" aria-label="Breadcrumb">
        <button type="button" class="article-back-btn" onclick="window.trinityApp.goBackFromArticle('#/category/${catSlug}')">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          <span>Back</span>
        </button>
        <span class="breadcrumb-sep" aria-hidden="true">&middot;</span>
        <a href="#/">Cover</a>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
        <a href="#/category/${catSlug}">${article.category}</a>
      </nav>

      <!-- Two-column article layout -->
      <div class="article-layout-grid">

        <!-- LEFT: Main Article Column -->
        <div class="article-main-col">

          <!-- Article Header -->
          <header class="standalone-article-header">
            <div class="reader-meta-pills">
              <a href="#/category/${catSlug}" class="reader-category-pill">${article.category}</a>
              ${article.region ? `<span class="reader-region-pill"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10z"/></svg>${article.region}</span>` : ''}
            </div>

            <h1 class="standalone-headline">${article.title}</h1>
            <p class="standalone-subtitle">${article.subtitle || ''}</p>

            <!-- Author + Meta toolbar -->
            <div class="standalone-toolbar">
              <div class="article-author-block">
                <img class="author-avatar-lg" src="${safeAuthor.avatar}" alt="${safeAuthor.name}" onerror="this.src='https://ui-avatars.com/api/?name=TRINITY+Desk&background=0a0a0a&color=ffffff&size=80&format=svg'">
                <div>
                  <div class="author-name-lg">${safeAuthor.name}</div>
                  <div class="author-role-lg">${safeAuthor.role}</div>
                  <div class="article-date-meta">
                    <span>${article.date || 'Today'}</span>
                    <span class="meta-dot">·</span>
                    <span>${article.readTime || '5 min read'}</span>
                  </div>
                </div>
              </div>

              <div class="article-action-group">
                <button class="reader-btn" id="standaloneAudioBtn" onclick="window.trinityApp.toggleAudioNarration()" title="Listen">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
                  <span id="standaloneAudioText">Listen</span>
                </button>
                <div class="reader-font-group">
                  <button class="reader-btn reader-btn-font" onclick="window.trinityApp.adjustFontSize('dec')">A−</button>
                  <button class="reader-btn reader-btn-font" onclick="window.trinityApp.adjustFontSize('inc')">A+</button>
                </div>
                <button class="reader-btn ${isSaved ? 'bookmarked' : ''}" onclick="window.trinityApp.toggleBookmark('${article.id}', event)">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                  ${isSaved ? 'Saved' : 'Save'}
                </button>
                <button class="reader-btn" onclick="window.trinityApp.exportArticlePDF()" title="Print PDF">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                  PDF
                </button>
              </div>
            </div>
          </header>

          <!-- Bespoke Editorial Cover Artwork (only for verified local TRINITY9 illustrations) -->
          ${article.image && String(article.image).startsWith('/assets/') ? `
          <figure class="article-hero-figure" style="margin: 0 0 1.35rem; border: 1px solid var(--border-subtle); border-radius: 10px; overflow: hidden; background: var(--surface-elevated);">
            <img src="${this.escapeHtml(article.image)}" alt="${this.escapeHtml(article.title)}" style="width: 100%; max-height: 460px; object-fit: cover; display: block;">
          </figure>
          ` : ''}

          <!-- Live Market Context (Auto-Linked Mini-Charts) -->
          <div id="articleMarketContextHost">${this.renderArticleMarketContext(article)}</div>

          <!-- Key Takeaways -->
          ${article.takeaways && article.takeaways.length ? `
          <div class="takeaways-box" style="margin: 1.25rem 0 1.5rem;">
            <div class="takeaways-title">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
              Key Takeaways
            </div>
            <ul class="takeaways-list">
              ${article.takeaways.map(t => `<li>${t}</li>`).join('')}
            </ul>
          </div>
          ` : ''}

          <!-- Article Body -->
          <div class="reader-article-prose" id="readerProseContent">
            ${this.cleanProseContent(article.content, Boolean(article.humanReviewed)) || `<p class="lead-para">${this.escapeHtml(article.subtitle || '')}</p><p style="color:var(--text-muted);font-size:0.88rem;">Full dispatch body is syncing. <button type="button" class="action-btn" onclick="window.trinityApp.renderArticleView('${this.escapeHtml(article.slug || article.id)}')">Reload Dispatch</button></p>`}
          </div>

          <!-- Contextual Partner Resource (Sponsored) -->
          ${this.renderArticlePartnerOffer(article)}

          <!-- Transparent Sourcing & Verification Attribution -->
          ${this.renderArticleSourcesHtml(article)}

          <!-- Share Bar -->
          <div class="article-share-bar">
            <span class="share-label">Share this dispatch</span>
            <div class="share-btn-group">
              <a href="https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}" target="_blank" rel="noopener" class="share-btn share-twitter" title="Share on X/Twitter">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.742l7.735-8.835L1.254 2.25H8.08l4.259 5.63zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                Post
              </a>
              <a href="https://www.linkedin.com/shareArticle?mini=true&url=${encodedUrl}&title=${encodedTitle}" target="_blank" rel="noopener" class="share-btn share-linkedin" title="Share on LinkedIn">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/></svg>
                LinkedIn
              </a>
              <a href="https://api.whatsapp.com/send?text=${encodedTitle}%20${encodedUrl}" target="_blank" rel="noopener" class="share-btn share-whatsapp" title="Share via WhatsApp">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M11.938 0C5.351 0 0 5.351 0 11.938c0 2.101.549 4.079 1.508 5.789L0 24l6.502-1.683A11.876 11.876 0 0 0 11.938 23.875C18.524 23.875 24 18.524 24 11.938 24 5.351 18.524 0 11.938 0z"/></svg>
                WhatsApp
              </a>
              <button class="share-btn share-copy" onclick="window.trinityApp.shareArticle('${article.id}', event)" title="Copy link">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                Copy Link
              </button>
            </div>
          </div>

          <!-- Prev / Next navigation -->
          <nav class="article-prev-next">
            ${prevArticle ? `
            <a href="#/article/${prevArticle.slug || prevArticle.id}" class="article-nav-btn article-nav-prev">
              <div class="nav-arrow">←</div>
              <div class="nav-text">
                <div class="nav-label">Previous Dispatch</div>
                <div class="nav-title">${prevArticle.title.slice(0, 65)}…</div>
              </div>
            </a>` : '<div class="nav-placeholder"></div>'}
            ${nextArticle ? `
            <a href="#/article/${nextArticle.slug || nextArticle.id}" class="article-nav-btn article-nav-next">
              <div class="nav-text" style="text-align: right;">
                <div class="nav-label">Next Dispatch</div>
                <div class="nav-title">${nextArticle.title.slice(0, 65)}…</div>
              </div>
              <div class="nav-arrow">→</div>
            </a>` : '<div class="nav-placeholder"></div>'}
          </nav>

          <!-- Related Articles (Clean text-only institutional headline list — NO extra images) -->
          ${related.length > 0 ? `
          <div class="article-related-section">
            <div class="section-head" style="margin-bottom: 1.25rem;">
              <div>
                <h3 class="section-title" style="font-size: 1.15rem;">More from ${article.category}</h3>
              </div>
              <a href="#/category/${catSlug}" class="btn-scrape-now">View All Sector Dispatches →</a>
            </div>
            <div class="article-related-list">
              ${related.map((rel, idx) => `
              <a href="#/article/${rel.slug || rel.id}" class="related-text-item">
                <div class="related-item-num">${String(idx + 1).padStart(2, '0')}</div>
                <div class="related-item-content">
                  <div class="related-item-title">${rel.title}</div>
                  <div class="related-item-meta">
                    <span class="related-item-cat">${rel.category}</span>
                    <span class="meta-dot">·</span>
                    <span>${rel.date || 'Today'}</span>
                    <span class="meta-dot">·</span>
                    <span>${rel.readTime || '5 min read'}</span>
                  </div>
                </div>
                <div class="related-item-arrow">→</div>
              </a>`).join('')}
            </div>
          </div>
          ` : ''}

          <!-- Native Recommended For You Grid (Boosts Pages/Session & Ad Impressions) -->
          <div class="recommended-section">
            <div class="section-head" style="margin-bottom: 0.75rem;">
              <div>
                <h3 class="section-title" style="font-size: 1.1rem;">Recommended Across TRINITY</h3>
                <p class="section-subtitle" style="font-size: 0.75rem;">Top trending stories you may have missed</p>
              </div>
            </div>
            <div class="recommended-grid">
              ${recommendedArticles.map(rec => `
                <a href="#/article/${rec.slug || rec.id}" class="recommended-card">
                  <img src="${rec.image}" alt="${this.escapeHtml(rec.title)}" loading="lazy">
                  <div class="recommended-card-body">
                    <div class="recommended-card-cat">${rec.category || 'News'}</div>
                    <div class="recommended-card-title">${rec.title}</div>
                  </div>
                </a>
              `).join('')}
            </div>
          </div>

        </div>

        <!-- RIGHT: Sticky Sidebar -->
        <aside class="article-sidebar">

          <!-- Quick Info Card -->
          <div class="article-sidebar-card">
            <div class="sidebar-card-label">Dispatch Info</div>
            <div class="dispatch-info-grid">
              <div><div class="dispatch-info-key">Category</div><div class="dispatch-info-val">${article.category}</div></div>
              <div><div class="dispatch-info-key">Region</div><div class="dispatch-info-val">${article.region || 'Global'}</div></div>
              <div><div class="dispatch-info-key">Read time</div><div class="dispatch-info-val">${article.readTime || '5 min'}</div></div>
              <div><div class="dispatch-info-key">Published</div><div class="dispatch-info-val">${article.date || 'Today'}</div></div>
            </div>
          </div>

          <!-- Cite / Save card -->
          <div class="article-sidebar-card">
            <div class="sidebar-card-label">Actions</div>
            <div class="sidebar-actions-stack">
              <button class="sidebar-action-btn ${isSaved ? 'saved' : ''}" onclick="window.trinityApp.toggleBookmark('${article.id}', event)">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                ${isSaved ? 'Saved to Portfolio' : 'Save Dispatch'}
              </button>
              <button class="sidebar-action-btn" onclick="window.trinityApp.copyCitation('${article.id}')">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                Copy Citation
              </button>
              <button class="sidebar-action-btn" onclick="window.trinityApp.exportArticlePDF()">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                Export PDF
              </button>
            </div>
          </div>

          <!-- Disclaimer -->
          <div class="article-sidebar-card article-sidebar-disclaimer">
            <div class="sidebar-card-label">Disclaimer</div>
            <p>TRINITY9 content is compiled and synthesized for informational purposes only. This is <strong>not financial or investment advice</strong>. Always consult a qualified advisor before making financial decisions.</p>
          </div>

        </aside>
      </div>
    `;

    this.applyFontScaling();

    // Inject reading progress bar
    this._initReadingProgress();
  }

  _initReadingProgress() {
    const bar = document.getElementById('articleProgressBar');
    if (!bar) return;
    const prose = document.getElementById('readerProseContent');
    if (!prose) return;
    const onScroll = () => {
      const proseRect = prose.getBoundingClientRect();
      const totalHeight = prose.offsetHeight;
      const scrolled = Math.max(0, -proseRect.top);
      const pct = Math.min(100, Math.round((scrolled / totalHeight) * 100));
      bar.style.width = pct + '%';
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    // Clean up on next navigation
    this._cleanupProgressBar = () => window.removeEventListener('scroll', onScroll);
  }


  /* ==================== PAGE VIEW 3: Dedicated Category / Sector Hub Page ==================== */
  renderCategoryView(catSlug) {
    const container = document.getElementById('categoryPageContainer');
    if (!container) return;

    const cleanCatSlug = (catSlug || '').toLowerCase().trim();
    const removedCats = new Set(['entertainment', 'bollywood', 'hollywood', 'paparazzi', 'viral']);
    if (removedCats.has(cleanCatSlug)) {
      return this.renderCategoryView('trending');
    }
    const slugAliases = {
      'trending': 'trending',
      'trending-news': 'trending',
      'india': 'indian-markets',
      'dalal-street': 'indian-markets',
      'policy': 'policy-and-ratecuts',
      'ratecuts': 'policy-and-ratecuts',
      'stocks': 'stocks-and-equities',
      'equities': 'stocks-and-equities',
      'real-estate': 'commercial-real-estate',
      'crypto': 'crypto-and-digital-assets',
      'pe-vc': 'private-equity-and-vc',
      'private-equity': 'private-equity-and-vc',
      'macro': 'macro-and-banking',
      'banking': 'banking-and-fintech',
      'fintech': 'banking-and-fintech',
      'ai': 'ai-and-frontier-tech',
      'tech': 'ai-and-frontier-tech',
      'energy': 'energy-and-commodities',
      'commodities': 'energy-and-commodities',
      'trade': 'global-trade',
      'geopolitics': 'global-trade'
    };
    const resolvedSlug = slugAliases[cleanCatSlug] || cleanCatSlug;

    const catData = CATEGORY_MAP[resolvedSlug] || CATEGORY_MAP[cleanCatSlug] || {
      name: "Financial Sector",
      tagline: "Institutional market intelligence and capital allocation analysis.",
      icon: "bars",
      leadTicker: "Active Markets Terminal"
    };

    this.updateSEO({
      title: `${catData.name} | TRINITY9`,
      description: `Latest breaking news, market updates, and analysis across ${catData.name} on TRINITY9.`,
      type: 'website'
    });
    const all = this.getAllArticles();

    const articles = all.filter(a => {
      if (!a) return false;
      const aCat = (a.category || '').toLowerCase();
      const aSlug = (a.categorySlug || '').toLowerCase();
      const targetCatName = (catData.name || '').toLowerCase();

      return (
        aSlug === resolvedSlug ||
        aSlug === cleanCatSlug ||
        aCat === targetCatName ||
        (resolvedSlug === 'trending' && (a.isTrending || aSlug.includes('trending') || aCat.includes('trending') || (a.tags && a.tags.some(t => t.toLowerCase().includes('trending'))))) ||
        (resolvedSlug === 'ai-and-frontier-tech' && (aCat.includes('ai') || aCat.includes('frontier') || aSlug.includes('ai') || (a.tags && a.tags.some(t => t.toLowerCase().includes('ai') || t.toLowerCase().includes('semiconductor'))))) ||
        (resolvedSlug === 'energy-and-commodities' && (aCat.includes('energy') || aCat.includes('commodit') || aSlug.includes('energy') || (a.tags && a.tags.some(t => t.toLowerCase().includes('oil') || t.toLowerCase().includes('energy') || t.toLowerCase().includes('commodit'))))) ||
        (resolvedSlug === 'global-trade' && (aCat.includes('trade') || aCat.includes('geopolitic') || aSlug.includes('trade') || (a.tags && a.tags.some(t => t.toLowerCase().includes('trade') || t.toLowerCase().includes('tariff') || t.toLowerCase().includes('geopolitic'))))) ||
        (resolvedSlug === 'banking-and-fintech' && (aCat.includes('fintech') || aCat.includes('banking') || aSlug.includes('banking') || (a.tags && a.tags.some(t => t.toLowerCase().includes('bank') || t.toLowerCase().includes('fintech'))))) ||
        (resolvedSlug === 'indian-markets' && (aCat.includes('india') || aSlug.includes('india') || (a.tags && a.tags.some(t => t.toLowerCase().includes('india') || t.toLowerCase().includes('rbi'))))) ||
        (resolvedSlug === 'policy-and-ratecuts' && (aCat.includes('policy') || aCat.includes('rate') || aSlug.includes('policy') || (a.tags && a.tags.some(t => t.toLowerCase().includes('rate') || t.toLowerCase().includes('policy') || t.toLowerCase().includes('fed') || t.toLowerCase().includes('rbi'))))) ||
        (resolvedSlug === 'stocks-and-equities' && (aCat.includes('stock') || aCat.includes('equit') || aSlug.includes('stock') || (a.tags && a.tags.some(t => t.toLowerCase().includes('stock') || t.toLowerCase().includes('equity') || t.toLowerCase().includes('semiconductor'))))) ||
        (resolvedSlug === 'commercial-real-estate' && (aCat.includes('real estate') || aCat.includes('reit') || aSlug.includes('real-estate') || (a.tags && a.tags.some(t => t.toLowerCase().includes('real estate') || t.toLowerCase().includes('reit'))))) ||
        (resolvedSlug === 'crypto-and-digital-assets' && (aCat.includes('crypto') || aCat.includes('digital') || aSlug.includes('crypto') || (a.tags && a.tags.some(t => t.toLowerCase().includes('crypto') || t.toLowerCase().includes('bitcoin') || t.toLowerCase().includes('token'))))) ||
        (resolvedSlug === 'private-equity-and-vc' && (aCat.includes('private equity') || aCat.includes('vc') || aSlug.includes('private-equity') || (a.tags && a.tags.some(t => t.toLowerCase().includes('private equity') || t.toLowerCase().includes('debt') || t.toLowerCase().includes('infrastructure'))))) ||
        (resolvedSlug === 'macro-and-banking' && (aCat.includes('macro') || aCat.includes('bank') || aSlug.includes('macro') || (a.tags && a.tags.some(t => t.toLowerCase().includes('macro') || t.toLowerCase().includes('yield') || t.toLowerCase().includes('gold') || t.toLowerCase().includes('energy')))))
      );
    });

    const liveMarkets = this.marketService ? this.marketService.getMarkets() : [];
    const benchmarkMap = {
      'crypto-and-digital-assets': { sym: 'BTC-USD', label: 'BTC' },
      'ai-and-frontier-tech': { sym: 'NVDA', label: 'NVDA' },
      'stocks-and-equities': { sym: 'SPX', label: 'S&P 500' },
      'indian-markets': { sym: 'NIFTY50', label: 'NIFTY 50' },
      'india': { sym: 'NIFTY50', label: 'NIFTY 50' },
      'energy-and-commodities': { sym: 'GOLD', label: 'GOLD' },
      'banking-and-fintech': { sym: 'JPM', label: 'JPM' }
    };
    let liveBenchmarkText = catData.leadTicker;
    const bm = benchmarkMap[catSlug];
    if (bm) {
      const m = liveMarkets.find(x => x.symbol === bm.sym);
      if (m && m.value) {
        liveBenchmarkText = `${bm.label}: ${m.value} (${m.change || '0.00%'})`;
      }
    }

    container.innerHTML = `
      <div class="sector-hero-banner">
        <div class="sector-hero-content">
          <div class="sector-meta-badge">${catData.icon ? this.uiIcon(catData.icon, 12) + ' ' : ''}SECTOR INTELLIGENCE HUB</div>
          <h1 class="sector-title">${catData.name}</h1>
          <p class="sector-tagline">${catData.tagline}</p>
        </div>
        <div class="sector-ticker-pill">
          <span style="color: var(--brand-accent);">●</span>
          <span>LIVE BENCHMARK:</span>
          <strong style="color: var(--text-primary);">${liveBenchmarkText}</strong>
        </div>
      </div>

      <div class="section-head">
        <div>
          <h2 class="section-title">Sector Dispatches (${articles.length})</h2>
          <p class="section-subtitle">Deep Research, Sector Blogs & Verified Filings</p>
        </div>
        <div style="display: flex; gap: 0.5rem;">
          <a href="#/data" class="btn-scrape-now">Data Dashboard</a>
          <a href="#/terminal" class="btn-scrape-now">Market Search &rarr;</a>
        </div>
      </div>

      ${resolvedSlug === 'cricket-and-sports' ? '<div id="categoryCricketScoreStrip" style="display: none;"></div>' : ''}

      <div class="news-cards-grid">
        ${(() => {
        if (this._lastCatSlug !== resolvedSlug) {
          this._lastCatSlug = resolvedSlug;
          this.state.categoryVisibleCount = 24;
        }
        const limit = this.state.categoryVisibleCount || 24;
        const visibleArticles = articles.slice(0, limit);
        const usedGridImages = new Set();
        return visibleArticles.map(story => {
          const cardImg = this.getUniqueGridImage(story, usedGridImages);
          return this.renderStoryCardHtml(story, cardImg, { fallbackCategory: catData.name });
        }).join('');
      })()}
      </div>
      ${articles.length > (this.state.categoryVisibleCount || 24) ? `
        <div class="load-more-wrap">
          <button class="btn-load-more" onclick="window.trinityApp.loadMoreCategoryArticles('${this.escapeHtml(catSlug)}')">
            <span>Load More in ${this.escapeHtml(catData.name)}</span>
            <span class="load-more-count">${Math.min(24, articles.length - (this.state.categoryVisibleCount || 24))} of ${articles.length - (this.state.categoryVisibleCount || 24)} remaining</span>
          </button>
        </div>
      ` : ''}
    `;
    if (resolvedSlug === 'cricket-and-sports') {
      this.renderLiveCricketScoreStrip('categoryCricketScoreStrip');
    }
  }

  parseQuoteNum(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : null;
    const n = parseFloat(String(val || '').replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : null;
  }

  getUsdInrRate() {
    const ltRate = this.state.liveTelemetry?.macro?.usdInr;
    if (Number.isFinite(ltRate) && ltRate > 50) {
      return ltRate;
    }
    if (this.marketService && typeof this.marketService.getUsdToInrRate === 'function') {
      return this.marketService.getUsdToInrRate();
    }
    return 91.5;
  }

  getAssetUnitPrices(asset) {
    if (!asset) return { usd: 0, inr: 0, native: 'USD' };
    const isInr = asset.category === 'India' || String(asset.value || '').trim().startsWith('₹');
    const raw = (Number.isFinite(asset.rawPrice) && asset.rawPrice > 0)
      ? asset.rawPrice
      : (this.parseQuoteNum(asset.value) || 0);
    const fx = this.getUsdInrRate();
    if (isInr) {
      return { usd: fx > 0 ? raw / fx : 0, inr: raw, native: 'INR' };
    }
    return { usd: raw, inr: raw * fx, native: 'USD' };
  }

  formatMoneyVal(amount, curr = 'USD', compactDecimals = false) {
    const n = Number(amount);
    if (!Number.isFinite(n)) return '--';
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    const dec = compactDecimals ? (abs >= 100 ? 0 : 2) : (abs >= 1 ? 2 : 4);
    if (curr === 'INR') {
      return `${sign}₹${abs.toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
    }
    return `${sign}$${abs.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
  }

  persistPortfolio() {
    try {
      localStorage.setItem('trinity_portfolio_v1', JSON.stringify(this.state.portfolioHoldings || {}));
    } catch { }
  }

  savePortfolioHolding(symbol, qty, avgPrice = null, avgCurrency = null) {
    const cleanQty = parseFloat(qty);
    if (!symbol || !Number.isFinite(cleanQty) || cleanQty <= 0) {
      this.removePortfolioHolding(symbol);
      return;
    }
    const cleanAvg = parseFloat(avgPrice);
    const holdings = { ...(this.state.portfolioHoldings || {}) };
    holdings[symbol] = {
      qty: cleanQty,
      avgPrice: (Number.isFinite(cleanAvg) && cleanAvg > 0) ? cleanAvg : null,
      avgCurrency: avgCurrency || null,
      updatedAt: Date.now()
    };
    this.state.portfolioHoldings = holdings;
    this.persistPortfolio();
    this.showToast(`Saved ${cleanQty} ${symbol} to Portfolio`);
    this.reRenderAssetOrCharts();
  }

  removePortfolioHolding(symbol) {
    if (!symbol) return;
    const holdings = { ...(this.state.portfolioHoldings || {}) };
    if (holdings[symbol]) {
      delete holdings[symbol];
      this.state.portfolioHoldings = holdings;
      this.persistPortfolio();
      this.showToast(`Removed ${symbol} from Portfolio`);
      this.reRenderAssetOrCharts();
    }
  }

  reRenderAssetOrCharts() {
    const route = this.state.currentRoute || '';
    if (!meta.isTick && this.marketService?.latestTelemetry?.updatedAt) {
      const mLt = this.marketService.latestTelemetry;
      const curTs = this.state.liveTelemetry?.updatedAt ? new Date(this.state.liveTelemetry.updatedAt).getTime() : 0;
      const newTs = new Date(mLt.updatedAt).getTime();
      if (!this.state.liveTelemetry || newTs >= curTs) {
        this.state.liveTelemetry = mLt;
      }
      if (!route || route === 'home') {
        this.renderRailMarketsPulse();
        this.renderMarketSnapshot();
      }
    }
    if (this.isChartsRoute(route) || route === 'terminal') {
      this.renderMarketsView();
    } else if (route.startsWith('ticker/')) {
      this.renderTickerView(route.replace('ticker/', '').split('?')[0]);
    }
  }

  setPortfolioCurrency(curr) {
    this.state.portfolioCurrency = curr === 'USD' ? 'USD' : 'INR';
    this.reRenderAssetOrCharts();
  }

  toggleInlineHoldingEditor(boxId) {
    const el = document.getElementById(boxId);
    if (el) el.classList.toggle('hidden');
  }

  submitInlineHolding(prefix, symbol, defaultCurr) {
    const qtyEl = document.getElementById(`${prefix}HoldQty`);
    const avgEl = document.getElementById(`${prefix}HoldAvg`);
    const qty = parseFloat(qtyEl?.value || '');
    const avg = parseFloat(avgEl?.value || '');
    if (!Number.isFinite(qty) || qty <= 0) {
      this.showToast('Enter a valid quantity > 0');
      return;
    }
    this.savePortfolioHolding(symbol, qty, Number.isFinite(avg) && avg > 0 ? avg : null, defaultCurr);
  }

  submitPortfolioForm() {
    const symEl = document.getElementById('pfAddSymbol');
    const qtyEl = document.getElementById('pfAddQty');
    const avgEl = document.getElementById('pfAddAvg');
    const sym = symEl?.value;
    const qty = parseFloat(qtyEl?.value || '');
    const avg = parseFloat(avgEl?.value || '');
    if (!sym || !Number.isFinite(qty) || qty <= 0) {
      this.showToast('Choose an asset and enter quantity > 0');
      return;
    }
    const rawData = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    const asset = rawData.find(m => m.symbol === sym);
    const native = this.getAssetUnitPrices(asset).native;
    this.savePortfolioHolding(sym, qty, Number.isFinite(avg) && avg > 0 ? avg : null, native);
  }

  syncConverterInputs(prefix, source, symbol) {
    const rawData = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    const asset = rawData.find(m => m.symbol === symbol) || findTickerBySymbol(symbol);
    const { usd, inr } = this.getAssetUnitPrices(asset);
    if (!usd || !inr) return;

    const qtyEl = document.getElementById(`${prefix}ConvQty`);
    const inrEl = document.getElementById(`${prefix}ConvInr`);
    const usdEl = document.getElementById(`${prefix}ConvUsd`);
    if (!qtyEl || !inrEl || !usdEl) return;

    const fmtInput = (v, d = 2) => {
      if (!Number.isFinite(v) || v <= 0) return '';
      if (v < 0.01) return v.toFixed(6).replace(/\.?0+$/, '');
      if (v < 1) return v.toFixed(4).replace(/\.?0+$/, '');
      return v.toFixed(d);
    };

    if (source === 'qty') {
      const q = parseFloat(qtyEl.value);
      if (!Number.isFinite(q) || q < 0) { inrEl.value = ''; usdEl.value = ''; return; }
      inrEl.value = fmtInput(q * inr, 2);
      usdEl.value = fmtInput(q * usd, 2);
    } else if (source === 'inr') {
      const val = parseFloat(inrEl.value);
      if (!Number.isFinite(val) || val < 0) { qtyEl.value = ''; usdEl.value = ''; return; }
      const q = val / inr;
      qtyEl.value = fmtInput(q, 4);
      usdEl.value = fmtInput(q * usd, 2);
    } else if (source === 'usd') {
      const val = parseFloat(usdEl.value);
      if (!Number.isFinite(val) || val < 0) { qtyEl.value = ''; inrEl.value = ''; return; }
      const q = val / usd;
      qtyEl.value = fmtInput(q, 4);
      inrEl.value = fmtInput(q * inr, 2);
    }
  }

  applyConverterPreset(prefix, type, amount, symbol) {
    const qtyEl = document.getElementById(`${prefix}ConvQty`);
    const inrEl = document.getElementById(`${prefix}ConvInr`);
    const usdEl = document.getElementById(`${prefix}ConvUsd`);
    if (type === 'qty' && qtyEl) {
      qtyEl.value = String(amount);
      this.syncConverterInputs(prefix, 'qty', symbol);
    } else if (type === 'inr' && inrEl) {
      inrEl.value = String(amount);
      this.syncConverterInputs(prefix, 'inr', symbol);
    } else if (type === 'usd' && usdEl) {
      usdEl.value = String(amount);
      this.syncConverterInputs(prefix, 'usd', symbol);
    }
  }

  renderAssetConverterHtml(asset, prefix = 'asset') {
    if (!asset) return '';
    const { usd, inr, native } = this.getAssetUnitPrices(asset);
    if (!usd || !inr) return '';
    const shortSym = asset.symbol.replace(/-USD$|-INR$|\.NS$/i, '');
    const initInr = inr < 1 ? inr.toFixed(4) : inr.toFixed(2);
    const initUsd = usd < 1 ? usd.toFixed(4) : usd.toFixed(2);
    const fx = this.getUsdInrRate();
    const holding = (this.state.portfolioHoldings || {})[asset.symbol];
    const hValInr = holding ? holding.qty * inr : 0;
    const hValUsd = holding ? holding.qty * usd : 0;

    return `
      <div class="asset-tools-strip">
        <div class="asset-converter-box">
          <div class="asset-tool-head">
            <span class="asset-tool-kicker">INSTANT CONVERTER &bull; 1 ${this.escapeHtml(shortSym)} = ${this.formatMoneyVal(inr, 'INR')} (${this.formatMoneyVal(usd, 'USD')})</span>
            <span class="asset-tool-fx">1 USD = ₹${fx.toFixed(2)}</span>
          </div>
          <div class="asset-converter-grid">
            <label class="conv-field conv-field-qty">
              <span class="conv-label">${this.escapeHtml(shortSym)} Qty</span>
              <input id="${prefix}ConvQty" type="number" step="any" min="0" value="1" oninput="window.trinityApp.syncConverterInputs('${prefix}', 'qty', '${this.escapeHtml(asset.symbol)}')">
            </label>
            <span class="conv-eq" aria-hidden="true">=</span>
            <label class="conv-field">
              <span class="conv-label">INR (₹)</span>
              <input id="${prefix}ConvInr" type="number" step="any" min="0" value="${initInr}" oninput="window.trinityApp.syncConverterInputs('${prefix}', 'inr', '${this.escapeHtml(asset.symbol)}')">
            </label>
            <span class="conv-eq" aria-hidden="true">=</span>
            <label class="conv-field">
              <span class="conv-label">USD ($)</span>
              <input id="${prefix}ConvUsd" type="number" step="any" min="0" value="${initUsd}" oninput="window.trinityApp.syncConverterInputs('${prefix}', 'usd', '${this.escapeHtml(asset.symbol)}')">
            </label>
          </div>
          <div class="conv-presets">
            <button type="button" onclick="window.trinityApp.applyConverterPreset('${prefix}', 'qty', 1, '${this.escapeHtml(asset.symbol)}')">1 ${this.escapeHtml(shortSym)}</button>
            <button type="button" onclick="window.trinityApp.applyConverterPreset('${prefix}', 'qty', 10, '${this.escapeHtml(asset.symbol)}')">10</button>
            <button type="button" onclick="window.trinityApp.applyConverterPreset('${prefix}', 'inr', 10000, '${this.escapeHtml(asset.symbol)}')">₹10K</button>
            <button type="button" onclick="window.trinityApp.applyConverterPreset('${prefix}', 'inr', 100000, '${this.escapeHtml(asset.symbol)}')">₹1L</button>
            <button type="button" onclick="window.trinityApp.applyConverterPreset('${prefix}', 'usd', 1000, '${this.escapeHtml(asset.symbol)}')">$1K</button>
          </div>
        </div>

        <div class="asset-holding-box">
          <div class="asset-tool-head">
            <span class="asset-tool-kicker">${this.uiIcon('portfolio', 12)} MY ${this.escapeHtml(shortSym)} HOLDING</span>
            ${holding ? `<button type="button" class="holding-remove-link" onclick="window.trinityApp.removePortfolioHolding('${this.escapeHtml(asset.symbol)}')">Remove</button>` : ''}
          </div>
          ${holding ? `
            <div class="holding-live-summary">
              <strong>${holding.qty} ${this.escapeHtml(shortSym)}</strong>
              <span>= ${this.formatMoneyVal(hValInr, 'INR', true)} <small>(${this.formatMoneyVal(hValUsd, 'USD', true)})</small></span>
            </div>
          ` : `
            <div class="holding-empty-hint">Track quantity &amp; buy price privately in your browser for live P&amp;L.</div>
          `}
          <div class="holding-inline-form">
            <input id="${prefix}HoldQty" type="number" step="any" min="0" placeholder="Qty" value="${holding ? holding.qty : ''}">
            <input id="${prefix}HoldAvg" type="number" step="any" min="0" placeholder="Avg Cost (${native === 'INR' ? '₹' : '$'})" value="${holding?.avgPrice || ''}">
            <button type="button" class="holding-save-btn" onclick="window.trinityApp.submitInlineHolding('${prefix}', '${this.escapeHtml(asset.symbol)}', '${native}')">${holding ? 'Update' : '+ Track'}</button>
          </div>
        </div>
      </div>
    `;
  }

  renderPeakAndSupplyHtml(asset) {
    if (!asset || asset.symbol === 'USD-INR' || asset.symbol === 'IN10Y' || asset.symbol === 'US10Y' || asset.symbol === 'DXY') return '';
    const curPrice = Number.isFinite(asset.rawPrice) && asset.rawPrice > 0 ? asset.rawPrice : this.parseQuoteNum(asset.value);
    const athRaw = asset.rawAth || this.parseQuoteNum(asset.ath);
    const hi52 = this.parseQuoteNum(asset.high52w);
    const lo52 = this.parseQuoteNum(asset.low52w);

    const blocks = [];

    // 1. Peak & % from ATH / 52W High
    if (athRaw && curPrice && athRaw > 0) {
      const pctFromPeak = Number.isFinite(asset.athChangePct)
        ? asset.athChangePct
        : Number((((curPrice - athRaw) / athRaw) * 100).toFixed(2));
      const fillPct = Math.max(4, Math.min(100, Math.round((curPrice / athRaw) * 100)));
      const athDisplay = asset.ath || this.formatMoneyVal(athRaw, this.getAssetUnitPrices(asset).native);
      const isNearPeak = pctFromPeak >= -5;
      blocks.push(`
        <div class="peak-supply-card">
          <div class="peak-supply-top">
            <span>ALL-TIME HIGH (ATH)</span>
            <strong class="${isNearPeak ? 'pos' : 'neg'}">${pctFromPeak >= 0 ? '+' : ''}${pctFromPeak.toFixed(1)}% from peak</strong>
          </div>
          <div class="peak-supply-val">${this.escapeHtml(athDisplay)}</div>
          <div class="peak-bar-track"><div class="peak-bar-fill ${isNearPeak ? 'is-high' : ''}" style="width:${fillPct}%;"></div></div>
          <div class="peak-supply-foot">Trading at <strong>${fillPct}%</strong> of peak level</div>
        </div>
      `);
    } else if (hi52 && lo52 && curPrice && hi52 > lo52) {
      const pctFrom52w = Number((((curPrice - hi52) / hi52) * 100).toFixed(2));
      const rangePos = Math.max(3, Math.min(97, Math.round(((curPrice - lo52) / (hi52 - lo52)) * 100)));
      const isNearPeak = pctFrom52w >= -5;
      blocks.push(`
        <div class="peak-supply-card">
          <div class="peak-supply-top">
            <span>52-WEEK PEAK &amp; RANGE</span>
            <strong class="${isNearPeak ? 'pos' : 'neg'}">${pctFrom52w >= 0 ? '+' : ''}${pctFrom52w.toFixed(1)}% from 52W High</strong>
          </div>
          <div class="peak-supply-val">${this.escapeHtml(asset.low52w)} &ndash; ${this.escapeHtml(asset.high52w)}</div>
          <div class="peak-bar-track">
            <div class="peak-bar-fill is-high" style="width:${rangePos}%;"></div>
            <div class="peak-bar-marker" style="left:${rangePos}%;"></div>
          </div>
          <div class="peak-supply-foot">At <strong>${rangePos}th percentile</strong> of 52-week band</div>
        </div>
      `);
    }

    // 2. Supply & FDV Card (Crypto / Equity Share float)
    const maxOrTotal = asset.rawMaxSupply || asset.rawTotalSupply || null;
    if (asset.circulating || asset.fdv || maxOrTotal) {
      let supplyPct = null;
      let maxLabel = '';
      if (asset.rawCirculating && maxOrTotal && maxOrTotal >= asset.rawCirculating) {
        supplyPct = Math.min(100, Math.round((asset.rawCirculating / maxOrTotal) * 1000) / 10);
        const fmtMax = this.marketService ? this.marketService.formatLargeNumber(maxOrTotal).replace(/^\$/, '') : maxOrTotal;
        maxLabel = `${fmtMax} ${asset.rawMaxSupply ? 'max' : 'total'}`;
      }
      blocks.push(`
        <div class="peak-supply-card">
          <div class="peak-supply-top">
            <span>${asset.category === 'Crypto' ? 'SUPPLY & FDV TELEMETRY' : 'FLOAT & SHARE SUPPLY'}</span>
            ${asset.fdv ? `<strong>FDV: ${this.escapeHtml(asset.fdv)}</strong>` : (supplyPct !== null ? `<strong>${supplyPct}% issued</strong>` : '')}
          </div>
          <div class="peak-supply-val">${this.escapeHtml(asset.circulating || '--')}</div>
          ${supplyPct !== null ? `
            <div class="peak-bar-track"><div class="peak-bar-fill is-high" style="width:${supplyPct}%;"></div></div>
            <div class="peak-supply-foot"><strong>${supplyPct}%</strong> circulating of ${this.escapeHtml(maxLabel)}</div>
          ` : `<div class="peak-supply-foot">Market Cap: <strong>${this.escapeHtml(asset.marketCap || '--')}</strong></div>`}
        </div>
      `);
    }

    if (!blocks.length) return '';
    return `<div class="peak-supply-grid">${blocks.join('')}</div>`;
  }

  renderMoversBannerHtml(tabPool, primaryTab) {
    if (!Array.isArray(tabPool) || tabPool.length < 4) return '';
    const withChg = tabPool
      .map(m => ({ m, pct: this.parseQuoteNum(m.change) }))
      .filter(x => x.pct !== null && x.m.symbol !== 'SENSEX' && x.m.symbol !== 'NIFTY50');

    const gainers = withChg.filter(x => x.pct > 0).sort((a, b) => b.pct - a.pct).slice(0, 4);
    const losers = withChg.filter(x => x.pct < 0).sort((a, b) => a.pct - b.pct).slice(0, 4);
    if (!gainers.length && !losers.length) return '';

    const fmtPill = ({ m, pct }) => {
      const shortSym = m.symbol.replace(/-USD$|-INR$|\.NS$/i, '');
      const dispVal = (primaryTab === 'Crypto' && this.state.cryptoCurrency === 'INR' && m.rawPrice && this.marketService)
        ? this.marketService.formatInrPrice(m.rawPrice)
        : m.value;
      const pos = pct >= 0;
      return `
        <button type="button" class="mover-pill-chip" onclick="window.trinityApp.selectMarketsChartSymbol('${this.escapeHtml(m.symbol)}')">
          <span class="mover-sym">${this.escapeHtml(shortSym)}</span>
          <span class="mover-price">${this.escapeHtml(dispVal || '--')}</span>
          <span class="mover-pct ${pos ? 'pos' : 'neg'}">${pos ? '+' : ''}${pct.toFixed(2)}%</span>
        </button>
      `;
    };

    const scopeLabel = primaryTab === 'India' ? 'SENSEX 30' : (primaryTab === 'Stocks' ? 'US Tech' : 'Top 100 Crypto');
    return `
      <div class="movers-banner-grid">
        <div class="mover-box">
          <div class="mover-box-head">
            <span class="mover-box-title pos">▲ 24h Top Gainers</span>
            <span class="mover-box-scope">${scopeLabel}</span>
          </div>
          <div class="mover-chips-row">
            ${gainers.length ? gainers.map(fmtPill).join('') : '<span class="mover-none">No gainers this session</span>'}
          </div>
        </div>
        <div class="mover-box">
          <div class="mover-box-head">
            <span class="mover-box-title neg">▼ 24h Top Losers</span>
            <span class="mover-box-scope">${scopeLabel}</span>
          </div>
          <div class="mover-chips-row">
            ${losers.length ? losers.map(fmtPill).join('') : '<span class="mover-none">No losers this session</span>'}
          </div>
        </div>
      </div>
    `;
  }

  renderPortfolioSectionHtml(rawData) {
    const holdings = this.state.portfolioHoldings || {};
    const pfCurr = this.state.portfolioCurrency === 'USD' ? 'USD' : 'INR';
    const fx = this.getUsdInrRate();

    const eligible = rawData.filter(m => ['Crypto', 'Stocks', 'India'].includes(m.category) && m.symbol !== 'USD-INR' && m.symbol !== 'IN10Y');
    const byCat = {
      India: eligible.filter(m => m.category === 'India'),
      Crypto: eligible.filter(m => m.category === 'Crypto').slice(0, 60),
      Stocks: eligible.filter(m => m.category === 'Stocks').slice(0, 60)
    };

    const rows = [];
    let totalInr = 0;
    let totalUsd = 0;
    let dayPnlInr = 0;
    let dayPnlUsd = 0;
    let costKnownValInr = 0;
    let costKnownBasisInr = 0;
    const alloc = { Crypto: 0, Stocks: 0, India: 0 };

    for (const [sym, h] of Object.entries(holdings)) {
      if (!h || !Number.isFinite(h.qty) || h.qty <= 0) continue;
      const asset = rawData.find(m => m.symbol === sym) || findTickerBySymbol(sym);
      if (!asset) continue;
      const { usd, inr, native } = this.getAssetUnitPrices(asset);
      const valInr = h.qty * inr;
      const valUsd = h.qty * usd;
      const chgPct = this.parseQuoteNum(asset.change) || 0;
      const dPnlInr = chgPct !== -100 ? valInr - (valInr / (1 + chgPct / 100)) : 0;
      const dPnlUsd = dPnlInr / (fx || 91.5);

      totalInr += valInr;
      totalUsd += valUsd;
      dayPnlInr += dPnlInr;
      dayPnlUsd += dPnlUsd;
      if (alloc[asset.category] !== undefined) alloc[asset.category] += valInr;

      let costInr = null;
      let totalRetInr = null;
      let totalRetPct = null;
      if (Number.isFinite(h.avgPrice) && h.avgPrice > 0) {
        const avgCurr = h.avgCurrency || native;
        const unitCostInr = avgCurr === 'INR' ? h.avgPrice : h.avgPrice * fx;
        costInr = h.qty * unitCostInr;
        totalRetInr = valInr - costInr;
        totalRetPct = costInr > 0 ? ((valInr - costInr) / costInr) * 100 : null;
        costKnownValInr += valInr;
        costKnownBasisInr += costInr;
      }

      rows.push({ sym, asset, qty: h.qty, avgPrice: h.avgPrice, valInr, valUsd, chgPct, dPnlInr, dPnlUsd, totalRetInr, totalRetPct, native });
    }

    rows.sort((a, b) => b.valInr - a.valInr);
    const totalDisp = pfCurr === 'INR' ? this.formatMoneyVal(totalInr, 'INR', true) : this.formatMoneyVal(totalUsd, 'USD', true);
    const altDisp = pfCurr === 'INR' ? this.formatMoneyVal(totalUsd, 'USD', true) : this.formatMoneyVal(totalInr, 'INR', true);
    const dayPnlDisp = pfCurr === 'INR' ? this.formatMoneyVal(dayPnlInr, 'INR', true) : this.formatMoneyVal(dayPnlUsd, 'USD', true);
    const prevDayVal = totalInr - dayPnlInr;
    const dayPnlPct = prevDayVal > 0 ? (dayPnlInr / prevDayVal) * 100 : 0;

    const hasCostBasis = costKnownBasisInr > 0;
    const unrealInr = costKnownValInr - costKnownBasisInr;
    const unrealUsd = unrealInr / (fx || 91.5);
    const unrealDisp = pfCurr === 'INR' ? this.formatMoneyVal(unrealInr, 'INR', true) : this.formatMoneyVal(unrealUsd, 'USD', true);
    const unrealPct = costKnownBasisInr > 0 ? (unrealInr / costKnownBasisInr) * 100 : 0;

    const mixParts = totalInr > 0
      ? Object.entries(alloc).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${Math.round((v / totalInr) * 100)}%`).join(' · ')
      : 'Crypto · US Tech · Sensex 30';

    return `
      <div class="portfolio-panel">
        <div class="portfolio-summary-bar">
          <div>
            <div class="pf-label">UNIFIED NET WORTH (CRYPTO + US + INDIA)</div>
            <div class="pf-total-val">${totalDisp} <span class="pf-alt-val">(${altDisp})</span></div>
            <div class="pf-mix-line">${this.escapeHtml(mixParts)} &bull; Saved privately on this device</div>
          </div>
          <div class="pf-metrics-group">
            <div class="pf-stat-card">
              <span class="pf-stat-lbl">24h P&amp;L</span>
              <strong class="${dayPnlInr >= 0 ? 'pos' : 'neg'}">${dayPnlInr >= 0 ? '+' : ''}${dayPnlDisp} (${dayPnlPct >= 0 ? '+' : ''}${dayPnlPct.toFixed(2)}%)</strong>
            </div>
            <div class="pf-stat-card">
              <span class="pf-stat-lbl">Unrealized P&amp;L</span>
              <strong>${hasCostBasis ? `<span class="${unrealInr >= 0 ? 'pos' : 'neg'}">${unrealInr >= 0 ? '+' : ''}${unrealDisp} (${unrealPct >= 0 ? '+' : ''}${unrealPct.toFixed(1)}%)</span>` : '<span style="color:var(--text-muted);">Add Avg Cost</span>'}</strong>
            </div>
            <div class="cg-currency-toggle" role="group" aria-label="Portfolio Display Currency">
              <button type="button" class="cg-curr-btn ${pfCurr === 'INR' ? 'active' : ''}" onclick="window.trinityApp.setPortfolioCurrency('INR')">INR ₹</button>
              <button type="button" class="cg-curr-btn ${pfCurr === 'USD' ? 'active' : ''}" onclick="window.trinityApp.setPortfolioCurrency('USD')">USD $</button>
            </div>
          </div>
        </div>

        <div class="pf-add-form">
          <select id="pfAddSymbol" aria-label="Select Asset">
            <optgroup label="India & SENSEX">
              ${byCat.India.map(m => `<option value="${this.escapeHtml(m.symbol)}">${this.escapeHtml(m.symbol)} — ${this.escapeHtml(m.name)}</option>`).join('')}
            </optgroup>
            <optgroup label="Top Crypto">
              ${byCat.Crypto.map(m => `<option value="${this.escapeHtml(m.symbol)}">${this.escapeHtml(m.symbol.replace('-USD', ''))} — ${this.escapeHtml(m.name)}</option>`).join('')}
            </optgroup>
            <optgroup label="US Tech & Stocks">
              ${byCat.Stocks.map(m => `<option value="${this.escapeHtml(m.symbol)}">${this.escapeHtml(m.symbol)} — ${this.escapeHtml(m.name)}</option>`).join('')}
            </optgroup>
          </select>
          <input id="pfAddQty" type="number" step="any" min="0" placeholder="Quantity (e.g. 0.5 or 25)">
          <input id="pfAddAvg" type="number" step="any" min="0" placeholder="Avg Buy Price (optional)">
          <button type="button" class="holding-save-btn" onclick="window.trinityApp.submitPortfolioForm()">+ Save Holding</button>
        </div>

        ${rows.length === 0 ? `
          <div style="text-align: center; padding: 2.25rem 1rem; color: var(--text-muted); font-size: 0.86rem;">
            No holdings saved yet. Pick any BTC, NVDA, or RELIANCE holding above — your balances stay privately in your browser's localStorage.
          </div>
        ` : `
          <div class="pf-holdings-list">
            ${rows.map(r => {
              const valDisp = pfCurr === 'INR' ? this.formatMoneyVal(r.valInr, 'INR', true) : this.formatMoneyVal(r.valUsd, 'USD', true);
              const dDisp = pfCurr === 'INR' ? this.formatMoneyVal(r.dPnlInr, 'INR', true) : this.formatMoneyVal(r.dPnlUsd, 'USD', true);
              const tRetVal = r.totalRetInr !== null ? (pfCurr === 'INR' ? r.totalRetInr : r.totalRetInr / (fx || 91.5)) : null;
              const tRetDisp = tRetVal !== null ? this.formatMoneyVal(tRetVal, pfCurr, true) : null;
              return `
                <div class="pf-holding-row">
                  <div class="pf-h-asset" onclick="window.trinityApp.navigate('ticker/${this.escapeHtml(r.sym)}')">
                    <strong>${this.escapeHtml(r.sym.replace('-USD', ''))}</strong>
                    <span>${this.escapeHtml(r.asset.name)} &bull; ${r.qty} units</span>
                  </div>
                  <div class="pf-h-col">
                    <span class="pf-h-lbl">Value</span>
                    <strong>${valDisp}</strong>
                  </div>
                  <div class="pf-h-col">
                    <span class="pf-h-lbl">24h P&amp;L</span>
                    <strong class="${r.dPnlInr >= 0 ? 'pos' : 'neg'}">${r.dPnlInr >= 0 ? '+' : ''}${dDisp} (${r.chgPct >= 0 ? '+' : ''}${r.chgPct.toFixed(2)}%)</strong>
                  </div>
                  <div class="pf-h-col">
                    <span class="pf-h-lbl">Total P&amp;L</span>
                    <strong>${tRetDisp !== null ? `<span class="${tRetVal >= 0 ? 'pos' : 'neg'}">${tRetVal >= 0 ? '+' : ''}${tRetDisp} (${r.totalRetPct >= 0 ? '+' : ''}${r.totalRetPct.toFixed(1)}%)</span>` : '<span style="color:var(--text-muted);">--</span>'}</strong>
                  </div>
                  <div class="pf-h-actions">
                    <button type="button" class="action-btn" onclick="window.trinityApp.selectAssetForProChart('${this.escapeHtml(r.sym)}')">Chart</button>
                    <button type="button" class="action-btn" onclick="window.trinityApp.removePortfolioHolding('${this.escapeHtml(r.sym)}')">✕</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  getAssetLogoUrl(asset) {
    if (!asset) return null;
    if (asset.image && /^https?:\/\//i.test(asset.image)) return asset.image;
    const sym = String(asset.symbol || '').trim();
    if (!sym) return null;
    const skip = new Set(['SENSEX', 'NIFTY50', 'SP500', 'NASDAQ', 'DOW', 'USD-INR', 'IN10Y', 'US10Y', 'DXY', 'GOLD', 'OIL']);
    if (skip.has(sym)) return null;
    if (asset.category === 'Stocks') {
      return `https://financialmodelingprep.com/image-stock/${encodeURIComponent(sym.replace('-', '.'))}.png`;
    }
    if (asset.category === 'India') {
      return `https://financialmodelingprep.com/image-stock/${encodeURIComponent(sym + '.NS')}.png`;
    }
    return null;
  }

  renderAssetIconHtml(asset) {
    const sym = asset?.symbol || 'A';
    const shortSym = sym.replace(/-USD$|-INR$|\.NS$/i, '');
    const fallback = this.escapeHtml(shortSym.slice(0, 3));
    const url = this.getAssetLogoUrl(asset);
    if (url) {
      const isEq = asset?.category === 'Stocks' || asset?.category === 'India';
      return `<img src="${this.escapeHtml(url)}" alt="${this.escapeHtml(shortSym)}" class="asset-logo-img ${isEq ? 'is-equity' : ''}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='inline';"><span style="display:none;">${fallback}</span>`;
    }
    return fallback;
  }

  getChartsTabData(rawData = [], primaryTab = 'Crypto') {
    const cryptoItems = rawData
      .filter(i => i.category === 'Crypto')
      .sort((a, b) => (a.rank || 999) - (b.rank || 999))
      .slice(0, 100);
    const excludeFromTop100Stocks = new Set(['SP500', 'NASDAQ', 'DOW', 'NIFTY50', 'SENSEX', 'RELIANCE', 'HDFCBANK', 'TCS', 'ICICIBANK', 'INFY']);
    const stockItems = rawData
      .filter(i => i.category === 'Stocks' && !excludeFromTop100Stocks.has(i.symbol))
      .sort((a, b) => (a.rank || 999) - (b.rank || 999))
      .slice(0, 100);
    const indiaItems = rawData
      .filter(i => i.category === 'India' && i.symbol !== 'USD-INR' && i.symbol !== 'IN10Y')
      .sort((a, b) => {
        const ord = { SENSEX: -2, NIFTY50: -1 };
        const oa = ord[a.symbol] ?? (a.rank || 999);
        const ob = ord[b.symbol] ?? (b.rank || 999);
        return oa - ob;
      });
    const tabPool = primaryTab === 'Stocks' ? stockItems : (primaryTab === 'India' ? indiaItems : cryptoItems);
    return { cryptoItems, stockItems, indiaItems, tabPool };
  }

  formatAssetDisplayPrice(m, primaryTab = '') {
    const useInr = primaryTab === 'Crypto' && this.state.cryptoCurrency === 'INR' && m.rawPrice && this.marketService;
    const rawDisp = useInr ? this.marketService.formatInrPrice(m.rawPrice) : (m.value || '--');
    if (rawDisp.startsWith('$') || rawDisp.startsWith('₹') || m.symbol === 'SENSEX' || m.symbol === 'NIFTY50') return rawDisp;
    return (m.category === 'India' || m.symbol.includes('INR')) ? `₹${rawDisp}` : `$${rawDisp}`;
  }

  /* ==================== PAGE VIEW 4: Dedicated Pro Charts & Market Screener Workstation ==================== */
  renderMarketsView() {
    const container = document.getElementById('marketsPageContainer') || document.getElementById('terminalPageContainer');
    if (!container) return;

    const rawData = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    const primaryTab = this.state.chartsPrimaryTab || 'Crypto';
    const subFilter = this.state.terminalCategory || 'All';
    const query = (this.state.terminalSearchQuery || '').toLowerCase().trim();
    const watchlist = this.state.watchlist || [];

    const { cryptoItems, stockItems, indiaItems, tabPool } = this.getChartsTabData(rawData, primaryTab);
    this._lastRenderedCryptoCount = cryptoItems.length;
    this._lastRenderedStocksCount = stockItems.length;

    // Filter assets strictly within the active tab (Crypto OR Stocks, never mixed)
    let filtered = tabPool.filter(item => {
      let matchSub = true;
      if (subFilter === 'Watchlist') {
        matchSub = watchlist.includes(item.symbol);
      } else if (subFilter === 'Gainers') {
        matchSub = item.positive === true;
      }

      const matchQuery = !query ||
        item.symbol.toLowerCase().includes(query) ||
        (item.name && item.name.toLowerCase().includes(query));

      return matchSub && matchQuery;
    });

    if (subFilter === 'Gainers') {
      filtered.sort((a, b) => {
        const aVal = parseFloat(String(a.change).replace(/[^0-9.-]+/g, '')) || 0;
        const bVal = parseFloat(String(b.change).replace(/[^0-9.-]+/g, '')) || 0;
        return bVal - aVal;
      });
    }

    // Active Asset for Pro Chart Workstation (must belong to active tabPool)
    let activeSymbol = this.state.terminalActiveSymbol || (primaryTab === 'Stocks' ? 'NVDA' : (primaryTab === 'India' ? 'SENSEX' : 'BTC-USD'));
    const normActive = activeSymbol.replace(/-(USD|INR)$/i, '').replace(/\.(NS|BO)$/i, '');
    let activeAsset = tabPool.find(m => m.symbol === activeSymbol)
      || tabPool.find(m => m.symbol === normActive || `${m.symbol}-USD` === activeSymbol)
      || filtered[0]
      || tabPool[0]
      || rawData[0];
    if (activeAsset) this.state.terminalActiveSymbol = activeAsset.symbol;

    // Calculate 24h range needle position (0% - 100%)
    let rangePct = 50;
    if (activeAsset && activeAsset.low24h && activeAsset.high24h) {
      const lowNum = parseFloat(String(activeAsset.low24h).replace(/[^0-9.-]+/g, '')) || 0;
      const highNum = parseFloat(String(activeAsset.high24h).replace(/[^0-9.-]+/g, '')) || 0;
      const curNum = parseFloat(String(activeAsset.value).replace(/[^0-9.-]+/g, '')) || 0;
      if (highNum > lowNum && curNum >= lowNum) {
        rangePct = Math.min(100, Math.max(0, ((curNum - lowNum) / (highNum - lowNum)) * 100));
      }
    }

    const isStarred = watchlist.includes(activeAsset?.symbol);
    const quoteSourceLabel = activeAsset?.dataSource
      || (activeAsset?.category === 'Crypto' ? 'CoinGecko / Binance' : (activeAsset?.category === 'India' ? 'NSE / BSE Telemetry' : 'Public Market Feed'));
    const updatedTimeLabel = this.marketService?.lastUpdated
      ? this.marketService.lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : 'Syncing...';
    const researchSym = this.mapAssetToResearchSymbol(activeAsset);

    container.innerHTML = `
      <!-- Section Title -->
      <div class="section-head charts-view-head" style="display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1.15rem;">
        <div>
          <h1 class="section-title">Markets &amp; Charts</h1>
          <p class="section-subtitle">Watchlist, interactive charts, RSI, moving averages &amp; gainers across Crypto, US Tech &amp; India</p>
        </div>
        <div class="charts-live-pill">
          <span class="data-live-dot"></span>
          <span>${this.escapeHtml(quoteSourceLabel)} &middot; Updated ${this.escapeHtml(updatedTimeLabel)}</span>
        </div>
      </div>

      <!-- Primary Tab Switcher: Crypto, Global Stocks & India / BSE SENSEX 30 -->
      <div class="charts-primary-tabs-row">
        <div class="charts-primary-tabs" id="chartsPrimaryTabs">
          <button class="charts-primary-tab ${primaryTab === 'Crypto' ? 'active' : ''}" data-primary="Crypto">
            <span>${this.uiIcon('crypto', 14)} <span class="tab-label-long">Top 100 </span>Crypto</span>
            <span class="tab-count-pill">${cryptoItems.length}</span>
          </button>
          <button class="charts-primary-tab ${primaryTab === 'Stocks' ? 'active' : ''}" data-primary="Stocks">
            <span>${this.uiIcon('stocks', 14)} <span class="tab-label-long">Top 100 </span>Stocks</span>
            <span class="tab-count-pill">${stockItems.length}</span>
          </button>
          <button class="charts-primary-tab ${primaryTab === 'India' ? 'active' : ''}" data-primary="India">
            <span>${this.uiIcon('india', 14)} <span class="tab-label-long">India &amp; </span>Sensex</span>
            <span class="tab-count-pill">${indiaItems.length}</span>
          </button>
        </div>
        ${primaryTab === 'Crypto' ? `
          <div class="cg-currency-toggle" id="cgCurrencyToggle" role="group" aria-label="Crypto Display Currency">
            <button class="cg-curr-btn ${(this.state.cryptoCurrency || 'USD') === 'USD' ? 'active' : ''}" data-curr="USD">USD $</button>
            <button class="cg-curr-btn ${this.state.cryptoCurrency === 'INR' ? 'active' : ''}" data-curr="INR">INR ₹</button>
          </div>
        ` : ''}
      </div>
      ${primaryTab === 'Crypto' ? `<div id="cgHeatmapStrip" class="cg-strip-wrap"></div>` : ''}
      <div id="moversBannerWrap">${this.renderMoversBannerHtml(tabPool, primaryTab)}</div>

      <!-- Pro Chart Workstation Studio -->
      <div class="pro-chart-workstation" id="proChartStudioBox">
        <div class="pro-chart-header">
          <div class="pro-chart-asset-info">
            <div class="screener-asset-icon" style="width: 44px; height: 44px; font-size: 1rem; border-color: rgba(255,255,255,0.2);">
              ${this.renderAssetIconHtml(activeAsset)}
            </div>
            <div>
              <div style="display: flex; align-items: center; gap: 0.6rem;">
                <span class="pro-chart-symbol-badge">${activeAsset?.symbol || 'BTC-USD'}</span>
                <span class="pro-chart-category-tag">${activeAsset?.category || 'Market'} • ${activeAsset?.exchange || 'EXCHANGE'}</span>
                <span style="color: var(--text-muted); font-size: 0.72rem; font-family: var(--font-mono);">Rank #${activeAsset?.rank || 1}</span>
              </div>
              <div class="pro-chart-name">${activeAsset?.name || activeAsset?.symbol}</div>
              <div class="pro-chart-freshness" style="font-size:0.72rem;color:var(--text-muted);font-family:var(--font-mono);margin-top:0.2rem;">
                Source: ${this.escapeHtml(quoteSourceLabel)} &middot; Updated ${this.escapeHtml(updatedTimeLabel)}
              </div>
            </div>
          </div>

          <div class="pro-chart-price-block">
            <div style="display: flex; align-items: baseline; gap: 0.75rem;">
              <span class="pro-chart-big-price" id="proChartPriceDisplay">${(primaryTab === 'Crypto' && this.state.cryptoCurrency === 'INR' && activeAsset?.rawPrice && this.marketService) ? this.marketService.formatInrPrice(activeAsset.rawPrice) : activeAsset?.value}</span>
              <span id="proChartTrendBadgeWrap">${this.renderTrendBadge(activeAsset?.change, activeAsset?.positive, 'pro-chart-badge-style')}</span>
            </div>
            <div class="pro-chart-range-bar-wrap">
              <span>Low: ${activeAsset?.low24h || '--'}</span>
              <div class="pro-chart-range-track" title="24h Price Range: ${activeAsset?.low24h} - ${activeAsset?.high24h}">
                <div class="pro-chart-range-fill" style="width: 100%;"></div>
                <div class="pro-chart-range-needle" style="left: ${rangePct}%;"></div>
              </div>
              <span>High: ${activeAsset?.high24h || '--'}</span>
            </div>
          </div>
        </div>

        <!-- Embedded Interactive Canvas Engine -->
        <div id="terminalProChartCanvasBox"></div>

        <!-- Secondary Meta & Action Row -->
        <div class="pro-chart-meta-row">
          <div style="display: flex; align-items: center; gap: 1.25rem; flex-wrap: wrap;">
            <div class="pro-chart-meta-pill">
              <span>Market Cap:</span> <strong>${activeAsset?.marketCap || 'Institutional Asset'}</strong>
            </div>
            <div class="pro-chart-meta-pill">
              <span>24h Volume:</span> <strong>${activeAsset?.volume || '$14.2B'}</strong>
            </div>
            <div class="pro-chart-meta-pill">
              <span>All-Time High:</span> <strong>${activeAsset?.ath || '--'}</strong>
            </div>
            <div class="pro-chart-meta-pill">
              <span>Circulating:</span> <strong>${activeAsset?.circulating || 'Global'}</strong>
            </div>
          </div>

          <div class="pro-chart-actions-group">
            <button class="btn-chart-action ${isStarred ? 'starred' : ''}" onclick="window.trinityApp.toggleWatchlist('${activeAsset?.symbol}', event)">
              <span>${isStarred ? '★' : '☆'}</span>
              <span>${isStarred ? 'Saved' : 'Watchlist'}</span>
            </button>
            <button class="btn-chart-action btn-explain-move" onclick="window.trinityApp.openExplainMove('${activeAsset?.symbol}')" style="background: var(--ui-accent-soft); color: var(--text-primary); border-color: var(--border-strong);">
              <span>Why Moving?</span>
            </button>
            <button class="btn-chart-action" onclick="window.trinityApp.copyPrice('${activeAsset?.symbol}', '${activeAsset?.value}', event)">
              <span>Copy Price</span>
            </button>
            <a href="#/ticker/${activeAsset?.symbol}" class="btn-chart-action">
              <span>Full Detail &rarr;</span>
            </a>
            <a href="#/quant?symbol=${encodeURIComponent(researchSym)}" class="btn-chart-action btn-risk-research-link">
              <span>Understand this asset&rsquo;s risk &rarr;</span>
            </a>
          </div>
        </div>
      </div>

      <!-- Contextual TradingView Partner Card (Cleanly Disclosed, Below Chart) -->
      <aside class="partner-tool-card" aria-label="TradingView Pro Charting" style="margin: 1rem 0 1.25rem;">
        <div class="partner-tool-top">
          <span class="partner-badge">TRADING WORKFLOW &bull; SPONSORED</span>
          <a href="/disclaimer.html" class="partner-disclosure-link">Affiliate Disclosure</a>
        </div>
        <div class="partner-tool-body">
          <div class="partner-tool-thumb" aria-hidden="true">
            <svg width="38" height="38" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="6" y="8" width="36" height="32" rx="4" fill="#111827" stroke="#3f3f46" stroke-width="2"/>
              <path d="M13 30L20 22L26 26L35 16" stroke="#2ebd85" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
              <circle cx="35" cy="16" r="2.5" fill="#2ebd85"/>
            </svg>
          </div>
          <div class="partner-tool-copy">
            <div class="partner-tool-title">Analyze ${this.escapeHtml(activeAsset?.symbol || 'Global Markets')} With Full Indicators on TradingView</div>
            <p class="partner-tool-desc">TRINITY9 snapshots highlight macro direction; verify multi-timeframe price action, Pine Script strategies, and live order alerts on TradingView before placing trades. Get a <strong>$15 plan coupon</strong> via TRINITY9.</p>
          </div>
          <a href="https://www.tradingview.com/?aff_id=1177343&aff_sub=charts&source=trinity9" target="_blank" rel="sponsored noopener noreferrer" class="partner-cta-btn">
            Chart on TradingView ($15 Off) &rarr;
          </a>
        </div>
      </aside>

      <!-- CoinGecko / CoinMarketCap Style Ranking Screener Table Section -->
      <div class="screener-section-wrap">
        <div class="screener-filter-bar">
          <div class="screener-tabs-list" id="screenerTabsList">
            <button class="screener-tab-btn ${subFilter === 'All' ? 'active' : ''}" data-cat="All">All ${primaryTab} (${tabPool.length})</button>
            <button class="screener-tab-btn ${subFilter === 'Watchlist' ? 'active' : ''}" data-cat="Watchlist">
              <span style="color: #f59e0b;">★</span> Watchlist (${tabPool.filter(i => watchlist.includes(i.symbol)).length})
            </button>
            <button class="screener-tab-btn ${subFilter === 'Portfolio' ? 'active' : ''}" data-cat="Portfolio">
              ${this.uiIcon('portfolio', 13)} Portfolio P&amp;L (${Object.keys(this.state.portfolioHoldings || {}).length})
            </button>
            <button class="screener-tab-btn ${subFilter === 'Gainers' ? 'active' : ''}" data-cat="Gainers">${this.uiIcon('gainers', 13)} Top Gainers</button>
          </div>

          <div class="screener-search-wrap" style="${subFilter === 'Portfolio' ? 'display:none;' : ''}">
            <span class="screener-search-ico">${this.uiIcon('search', 14)}</span>
            <input type="text" class="screener-search-input" id="screenerSearchInput" placeholder="Search ${primaryTab === 'Stocks' ? 'US stocks, ticker...' : (primaryTab === 'India' ? 'Sensex 30, symbol...' : 'tokens, symbol...')}" value="${this.state.terminalSearchQuery || ''}">
          </div>
        </div>

        ${subFilter === 'Portfolio' ? this.renderPortfolioSectionHtml(rawData) : `
        <div class="screener-table-wrap">
          <table class="screener-table">
            <colgroup>
              <col style="width: 50px;">
              <col style="width: 250px;">
              <col style="width: 120px;">
              <col style="width: 85px;">
              <col style="width: 85px;">
              <col style="width: 85px;">
              <col style="width: 120px;">
              <col style="width: 140px;">
              <col style="width: 170px;">
            </colgroup>
            <thead>
              <tr>
                <th style="text-align: center;">#</th>
                <th style="text-align: left; padding-left: 0.5rem;">Asset</th>
                <th style="text-align: right; padding-right: 1.25rem;">Price</th>
                <th style="text-align: right;">1h %</th>
                <th style="text-align: right;">24h %</th>
                <th style="text-align: right;">7d %</th>
                <th style="text-align: right; padding-right: 0.75rem;">24h Volume</th>
                <th style="text-align: right; padding-right: 1.25rem;">Market Cap</th>
                <th style="text-align: right; padding-right: 1.75rem;">Last 7 Days</th>
              </tr>
            </thead>
            <tbody id="screenerTableBody">
              ${filtered.length === 0 ? `
                <tr>
                  <td colspan="9" style="text-align: center; padding: 3rem; color: var(--text-muted);">
                    ${subFilter === 'Watchlist' ? 'No assets in your Watchlist yet. Click the star ★ next to any asset to save it here!' : 'No assets match your search criteria.'}
                  </td>
                </tr>
              ` : filtered.map(m => {
      const isSelected = m.symbol === activeAsset?.symbol;
      const starActive = watchlist.includes(m.symbol);
      const isPos1h = (m.change1h || '').startsWith('+');
      const isPos7d = (m.change7d || '').startsWith('+');

      const rawDisp = (primaryTab === 'Crypto' && this.state.cryptoCurrency === 'INR' && m.rawPrice && this.marketService)
        ? this.marketService.formatInrPrice(m.rawPrice)
        : m.value;
      const displayPrice = rawDisp.startsWith('$') || rawDisp.startsWith('₹') || m.symbol === 'SENSEX' || m.symbol === 'NIFTY50'
        ? rawDisp
        : (m.category === 'India' || m.symbol.includes('INR') ? `₹${rawDisp}` : `$${rawDisp}`);

      const sparklineSvg = this.chartService ? this.chartService.generateSvgSparkline(m.value, m.symbol, m.positive, 120, 36, m.sparkline7d) : '';

      return `
                  <tr class="screener-row ${isSelected ? 'active-chart-row' : ''}" onclick="window.trinityApp.selectMarketsChartSymbol('${this.escapeHtml(m.symbol)}')" title="Select ${this.escapeHtml(m.name || m.symbol)} on chart &amp; screener">
                    <td class="screener-rank-cell">
                      <div class="screener-rank-wrap">
                        <button class="screener-star-btn ${starActive ? 'starred' : ''}" onclick="window.trinityApp.toggleWatchlist('${m.symbol}', event)" title="Toggle Watchlist">
                          ${starActive ? '★' : '☆'}
                        </button>
                        <span class="rank-num">${m.rank || '--'}</span>
                      </div>
                    </td>
                    <td style="padding-left: 0.5rem;">
                      <div class="screener-asset-cell">
                        <div class="screener-asset-icon">${this.renderAssetIconHtml(m)}</div>
                        <div class="screener-asset-info">
                          <span class="screener-asset-sym">${m.symbol}</span>
                          <span class="screener-asset-name" title="${m.name || m.symbol}">${m.name || m.symbol}</span>
                        </div>
                        <button class="btn-explain-move compact" onclick="event.stopPropagation(); window.trinityApp.openExplainMove('${m.symbol}')" title="Explain why ${m.symbol} is moving" style="margin-left: 0.35rem;">
                          <span>${this.uiIcon('pulse', 12)}</span>
                        </button>
                      </div>
                    </td>
                    <td style="text-align: right; padding-right: 1.25rem;" class="screener-price-cell" id="screener-price-${m.symbol}">
                      ${displayPrice}
                    </td>
                    <td style="text-align: right;">
                      ${this.renderTrendBadge(m.change1h, isPos1h)}
                    </td>
                    <td style="text-align: right;" id="screener-24h-${m.symbol}">
                      ${this.renderTrendBadge(m.change, m.positive)}
                    </td>
                    <td style="text-align: right;">
                      ${this.renderTrendBadge(m.change7d, isPos7d)}
                    </td>
                    <td style="text-align: right; padding-right: 0.75rem; color: var(--text-secondary); font-size: 0.8rem;">
                      ${m.volume || '--'}
                    </td>
                    <td style="text-align: right; padding-right: 1.25rem;">
                      ${this.formatMarketCapDisplay(m.marketCap)}
                    </td>
                    <td style="text-align: right; padding-right: 1.75rem;">
                      <div class="sparkline-container" id="screener-spark-${this.escapeHtml(m.symbol)}">
                        ${sparklineSvg}
                      </div>
                    </td>
                  </tr>
                `;
    }).join('')}
            </tbody>
          </table>
        </div>

        <!-- Mobile CoinMarketCap-Style Token List (<= 768px) -->
        <div class="cmc-mobile-token-list" id="cmcMobileTokenList">
          <div class="cmc-mobile-header">
            <span>#</span>
            <span>Market Cap</span>
            <span style="text-align: right;">Price</span>
            <span style="text-align: right;">24h %</span>
          </div>
          ${filtered.length === 0 ? `
            <div style="text-align: center; padding: 2rem 1rem; color: var(--text-muted); font-size: 0.82rem;">
              ${subFilter === 'Watchlist' ? 'No assets in your Watchlist yet.' : 'No assets match your search.'}
            </div>
          ` : filtered.map(m => {
      const isSelected = m.symbol === activeAsset?.symbol;
      const rawMobDisp = (primaryTab === 'Crypto' && this.state.cryptoCurrency === 'INR' && m.rawPrice && this.marketService)
        ? this.marketService.formatInrPrice(m.rawPrice)
        : m.value;
      const displayPrice = rawMobDisp.startsWith('$') || rawMobDisp.startsWith('₹') || m.symbol === 'SENSEX' || m.symbol === 'NIFTY50'
        ? rawMobDisp
        : (m.category === 'India' || m.symbol.includes('INR') ? `₹${rawMobDisp}` : `$${rawMobDisp}`);
      const miniSpark = this.chartService ? this.chartService.generateSvgSparkline(m.value, m.symbol, m.positive, 64, 22, m.sparkline7d) : '';
      const shortSym = m.symbol.replace(/-USD$|-INR$|\.NS$/i, '');
      const iconHtml = this.renderAssetIconHtml(m);
      return `
              <div class="cmc-token-row ${isSelected ? 'active-chart-row' : ''}" onclick="window.trinityApp.selectMarketsChartSymbol('${this.escapeHtml(m.symbol)}')">
                <span class="cmc-rank">${m.rank || '--'}</span>
                <div class="cmc-asset-col">
                  <div class="cmc-asset-circle">${iconHtml}</div>
                  <div class="cmc-asset-meta">
                    <span class="cmc-asset-sym">${shortSym}</span>
                    <span class="cmc-asset-cap">${this.formatMarketCapDisplay(m.marketCap)}</span>
                  </div>
                </div>
                <div class="cmc-price-col" id="cmc-price-${m.symbol}">${displayPrice}</div>
                <div class="cmc-change-col">
                  <div class="cmc-mini-spark" id="cmc-spark-${this.escapeHtml(m.symbol)}">${miniSpark}</div>
                  <span class="cmc-pct ${m.positive ? 'pos' : 'neg'}" id="cmc-pct-${m.symbol}">${m.positive ? '▲' : '▼'} ${(m.change || '').replace(/^[+-]/, '')}</span>
                </div>
              </div>
            `;
    }).join('')}
        </div>
        `}
      </div>
      ${primaryTab === 'Crypto' ? this.renderCryptoPartnersStripHtml() : ''}
    `;

    // Mount the interactive Pro Chart Canvas inside #terminalProChartCanvasBox
    setTimeout(() => {
      if (this.chartService && activeAsset) {
        this.chartService.mount('terminalProChartCanvasBox', activeAsset, this.chartService.activeTimeframe || '1M');
      }
    }, 40);

    // Attach Primary Tab Switcher (Crypto vs Stocks vs India)
    document.querySelectorAll('#chartsPrimaryTabs .charts-primary-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.primary;
        if (nextTab === this.state.chartsPrimaryTab) return;
        this.state.chartsPrimaryTab = nextTab;
        this.state.terminalCategory = 'All';
        this.state.terminalSearchQuery = '';
        this.state.terminalActiveSymbol = nextTab === 'Stocks' ? 'NVDA' : (nextTab === 'India' ? 'SENSEX' : 'BTC-USD');
        try { localStorage.setItem('trinity_charts_primary_tab', nextTab); } catch { }
        const targetSubRoute = `charts/${nextTab.toLowerCase()}`;
        this.state.currentRoute = targetSubRoute;
        try {
          if (window.location.hash !== `#/${targetSubRoute}`) {
            window.history.replaceState(null, '', `#/${targetSubRoute}`);
          }
        } catch { }
        this.renderMarketsView();
      });
    });

    // Attach Screener Tab Filter Listeners
    document.querySelectorAll('#screenerTabsList .screener-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#screenerTabsList .screener-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.state.terminalCategory = btn.dataset.cat;
        this.renderMarketsView();
      });
    });

    // Attach Search Filter Listener
    const searchInput = document.getElementById('screenerSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.state.terminalSearchQuery = e.target.value;
        this.renderMarketsView();
        const reInput = document.getElementById('screenerSearchInput');
        if (reInput) {
          reInput.focus();
          reInput.setSelectionRange(reInput.value.length, reInput.value.length);
        }
      });
    }
    this.loadLiveGlobalTelemetry();
    if (primaryTab === 'Crypto') {
      document.querySelectorAll('#cgCurrencyToggle .cg-curr-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const next = btn.dataset.curr || 'USD';
          if (next === (this.state.cryptoCurrency || 'USD')) return;
          this.state.cryptoCurrency = next;
          if (next === 'INR' && this.marketService) {
            await this.marketService.refreshUsdInrRate();
          }
          this.renderMarketsView();
        });
      });
      this.loadCoinGeckoHeatmapInto('cgHeatmapStrip');
    }
  }

  async loadCoinGeckoHeatmapInto(containerId) {
    const el = document.getElementById(containerId);
    if (!el || !this.marketService) return;
    const cats = await this.marketService.fetchCryptoCategories();
    if (!cats || !cats.length) return;

    el.innerHTML = `
      <div class="cg-strip-label">CRYPTO SECTORS (24H)</div>
      <div class="cg-strip-scroll">
        ${cats.map(c => {
      const pos = c.change24h >= 0;
      return `
            <div class="cg-sector-chip">
              <span class="cg-sector-name">${this.escapeHtml(c.label)}</span>
              <span class="cg-chg ${pos ? 'pos' : 'neg'}">${pos ? '+' : ''}${c.change24h.toFixed(2)}%</span>
            </div>
          `;
    }).join('')}
      </div>
    `;
  }

  async loadLiveGlobalTelemetry() {
    const now = Date.now();
    if (this.state.globalTelemetry && (now - (this.state.globalTelemetry.fetchedAt || 0) < 300000)) {
      return;
    }
    try {
      const [cgRes, fngRes] = await Promise.allSettled([
        fetch('https://api.coingecko.com/api/v3/global').then(r => r.ok ? r.json() : null),
        fetch('https://api.alternative.me/fng/?limit=1').then(r => r.ok ? r.json() : null)
      ]);
      const cg = cgRes.status === 'fulfilled' ? cgRes.value?.data : null;
      const fng = fngRes.status === 'fulfilled' ? fngRes.value?.data?.[0] : null;

      const fmtBig = (n) => {
        if (!n) return '--';
        if (n >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
        if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
        return '$' + n.toLocaleString();
      };

      const chg = cg?.market_cap_change_percentage_24h_usd;
      const fngVal = Number(fng?.value);
      const fngClass = !isNaN(fngVal) ? (fngVal >= 55 ? 'greed' : (fngVal <= 45 ? 'fear' : '')) : '';

      const telemetry = {
        fetchedAt: now,
        totalCap: fmtBig(cg?.total_market_cap?.usd),
        capChgHtml: typeof chg === 'number' ? this.renderTrendBadge(`${Math.abs(chg).toFixed(2)}%`, chg >= 0) : '',
        totalVol: fmtBig(cg?.total_volume?.usd),
        btcDom: cg?.market_cap_percentage?.btc ? cg.market_cap_percentage.btc.toFixed(1) + '%' : '--',
        ethDom: cg?.market_cap_percentage?.eth ? cg.market_cap_percentage.eth.toFixed(1) + '%' : '--',
        fngText: fng ? `${fng.value} • ${fng.value_classification}` : '--',
        fngClass
      };
      this.state.globalTelemetry = telemetry;

      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      setTxt('gtTotalCap', telemetry.totalCap);
      setTxt('gtTotalVol', telemetry.totalVol);
      setTxt('gtBtcDom', telemetry.btcDom);
      setTxt('gtEthDom', telemetry.ethDom);
      const chgEl = document.getElementById('gtCapChg');
      if (chgEl) chgEl.innerHTML = telemetry.capChgHtml;
      const fngEl = document.getElementById('gtFearGreed');
      if (fngEl) {
        fngEl.textContent = telemetry.fngText;
        fngEl.className = `stat-pill-badge ${telemetry.fngClass}`;
      }
    } catch { }
  }

  selectAssetForProChart(symbol) {
    this.state.terminalActiveSymbol = symbol;
    this.renderTerminalView();
    const studio = document.getElementById('proChartStudioBox');
    if (studio) {
      studio.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  selectAssetAndGoToCharts(symbol) {
    this.state.terminalActiveSymbol = symbol;
    const rawData = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    const found = Array.isArray(rawData) ? rawData.find(m => m.symbol === symbol) : null;
    if (found) {
      this.state.chartsPrimaryTab = found.category === 'Crypto' ? 'Crypto' : (found.category === 'India' ? 'India' : 'Stocks');
      try { localStorage.setItem('trinity_charts_primary_tab', this.state.chartsPrimaryTab); } catch { }
    }
    this.closeExplainMove();
    document.getElementById('aiCopilotDrawer')?.classList.add('hidden');
    document.getElementById('copilotBackdrop')?.classList.add('hidden');
    this.navigate(`charts/${(this.state.chartsPrimaryTab || 'Crypto').toLowerCase()}`);
  }

  toggleWatchlist(symbol, event) {
    if (event) event.stopPropagation();
    let list = this.state.watchlist || [];
    if (list.includes(symbol)) {
      list = list.filter(s => s !== symbol);
      this.showToast(`Removed ${symbol} from Watchlist`);
    } else {
      list.push(symbol);
      this.showToast(`★ Added ${symbol} to Watchlist`);
    }
    this.state.watchlist = list;
    try {
      localStorage.setItem('trinity_watchlist', JSON.stringify(list));
    } catch { }

    if (this.isChartsRoute(this.state.currentRoute)) {
      this.renderMarketsView();
    }
  }

  renderTerminalView() {
    return this.renderMarketsView();
  }

  copyPrice(symbol, price, event) {
    if (event) event.stopPropagation();
    const text = `${symbol}: ${price} via TRINITY9 (https://www.trinity9.online/#/ticker/${symbol})`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        this.showToast(`Copied ${symbol} quote: ${price}`);
      }).catch(() => {
        this.showToast(`Quote: ${price}`);
      });
    } else {
      this.showToast(`Quote: ${price}`);
    }
  }

  renderOilContextPanelHtml(ticker, liveMarkets = []) {
    const sym = ticker?.symbol;
    if (sym !== 'BRENT' && sym !== 'OIL') return '';

    const ltMacro = this.state.liveTelemetry?.macro || {};
    const brentAsset = liveMarkets.find(m => m.symbol === 'BRENT');
    const wtiAsset = liveMarkets.find(m => m.symbol === 'OIL');
    const brentPx = ltMacro.brent?.price || brentAsset?.rawPrice || this.parseQuoteNum(brentAsset?.value);
    const wtiPx = ltMacro.oil?.price || wtiAsset?.rawPrice || this.parseQuoteNum(wtiAsset?.value);
    const brentChg = Number.isFinite(ltMacro.brent?.chgPct) ? ltMacro.brent.chgPct : this.parseQuoteNum(brentAsset?.change);
    const wtiChg = Number.isFinite(ltMacro.oil?.chgPct) ? ltMacro.oil.chgPct : this.parseQuoteNum(wtiAsset?.change);
    const fx = this.getUsdInrRate();
    const activeUsd = sym === 'BRENT' ? brentPx : wtiPx;
    const spread = (Number.isFinite(brentPx) && Number.isFinite(wtiPx)) ? (brentPx - wtiPx) : null;
    const inrPerBbl = Number.isFinite(activeUsd) && fx ? Math.round(activeUsd * fx) : null;

    const watchDefs = [
      { syms: ['XOM'], role: 'US Integrated Oil' },
      { syms: ['CVX'], role: 'Upstream / Refining' },
      { syms: ['RELIANCE', 'RELIANCE.NS'], role: 'India Refining GRM' },
      { syms: ['USD-INR'], role: 'India Import FX' },
      { syms: ['GOLD'], role: 'Inflation Hedge' },
      { syms: ['SENSEX'], role: 'India Macro Beta' }
    ];
    const exposureItems = [];
    for (const def of watchDefs) {
      const m = liveMarkets.find(x => def.syms.includes(x.symbol));
      if (m) exposureItems.push({ m, role: def.role });
    }

    const fmtPct = (v) => Number.isFinite(v) ? `${v >= 0 ? '+' : ''}${v.toFixed(2)}%` : '';

    return `
      <div class="oil-intel-box">
        <div class="oil-intel-head">
          <div>
            <span class="oil-intel-kicker">GLOBAL CRUDE OIL TELEMETRY</span>
            <p class="oil-intel-sub">Global Benchmark Comparison, Spread &amp; India Import Cost</p>
          </div>
          <span class="oil-intel-pill">${sym === 'BRENT' ? 'ICE BRENT ACTIVE' : 'NYMEX WTI ACTIVE'}</span>
        </div>

        <div class="oil-macro-grid">
          <button type="button" class="oil-stat-card ${sym === 'BRENT' ? 'is-active' : ''}" onclick="window.trinityApp.navigate('ticker/BRENT')">
            <span class="oil-stat-lbl">Brent Crude (ICE)</span>
            <strong class="oil-stat-val">${Number.isFinite(brentPx) ? `$${brentPx.toFixed(2)}` : '--'}</strong>
            <span class="oil-stat-meta ${Number.isFinite(brentChg) ? (brentChg >= 0 ? 'pos' : 'neg') : ''}">${Number.isFinite(brentChg) ? fmtPct(brentChg) : 'Global Standard'}</span>
          </button>
          <button type="button" class="oil-stat-card ${sym === 'OIL' ? 'is-active' : ''}" onclick="window.trinityApp.navigate('ticker/OIL')">
            <span class="oil-stat-lbl">WTI Crude (NYMEX)</span>
            <strong class="oil-stat-val">${Number.isFinite(wtiPx) ? `$${wtiPx.toFixed(2)}` : '--'}</strong>
            <span class="oil-stat-meta ${Number.isFinite(wtiChg) ? (wtiChg >= 0 ? 'pos' : 'neg') : ''}">${Number.isFinite(wtiChg) ? fmtPct(wtiChg) : 'US Benchmark'}</span>
          </button>
          <div class="oil-stat-card">
            <span class="oil-stat-lbl">Brent &ndash; WTI Spread</span>
            <strong class="oil-stat-val">${spread !== null ? `${spread >= 0 ? '+' : ''}$${spread.toFixed(2)}` : '--'}</strong>
            <span class="oil-stat-meta">Export &amp; Freight Parity</span>
          </div>
          <div class="oil-stat-card">
            <span class="oil-stat-lbl">1 Barrel Cost (India)</span>
            <strong class="oil-stat-val">${inrPerBbl !== null ? `₹${inrPerBbl.toLocaleString('en-IN')}` : '--'}</strong>
            <span class="oil-stat-meta">At 1 USD = ₹${fx.toFixed(2)}</span>
          </div>
        </div>

        ${exposureItems.length ? `
          <div class="oil-impact-section">
            <div class="oil-impact-title">WHO MOVES WHEN OIL MOVES (LIVE)</div>
            <div class="oil-impact-grid">
              ${exposureItems.map(({ m, role }) => `
                <button type="button" class="oil-impact-chip" onclick="window.trinityApp.navigate('ticker/${this.escapeHtml(m.symbol)}')">
                  <div class="oil-chip-top">
                    <span class="oil-chip-sym">${this.escapeHtml(m.symbol.replace(/\.NS$/i, ''))}</span>
                    <span class="oil-chip-chg ${m.positive ? 'pos' : 'neg'}">${this.escapeHtml(m.change || '0.00%')}</span>
                  </div>
                  <div class="oil-chip-price">${this.escapeHtml(m.value)}</div>
                  <div class="oil-chip-role">${this.escapeHtml(role)}</div>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  /* ==================== PAGE VIEW 5: Dedicated Single Ticker Page ==================== */
  renderTickerView(symbol) {
    const container = document.getElementById('tickerPageContainer');
    if (!container) return;

    const liveMarkets = this.marketService ? this.marketService.getMarkets() : [];
    const ticker = liveMarkets.find(m => m.symbol === symbol) || findTickerBySymbol(symbol) || {
      symbol: symbol || 'ASSET',
      name: symbol || 'Market Asset',
      category: 'Market',
      value: '--',
      change: '0.00%',
      positive: true
    };
    document.title = `${ticker.symbol} Quote & Telemetry | TRINITY9`;

    // Related sector news — prioritize India / Markets stories for Indian benchmarks
    const allStories = this.getAllArticles();
    const isIndiaAsset = ticker.category === 'India' || ['SENSEX', 'NIFTY50', 'IN10Y', 'USD-INR'].includes(ticker.symbol);
    let relatedNews = isIndiaAsset
      ? allStories.filter(s => s.categorySlug === 'indian-markets' || s.categorySlug === 'india' || /\b(sensex|nifty|bse|nse|dalal|rbi|rupee|sebi|reliance|hdfc|tcs|infosys|india)\b/i.test(`${s.title || ''} ${s.subtitle || ''}`))
      : allStories.filter(s => /\b(stock|market|fed|crypto|gold|oil|ai|tech|treasury|yield)\b/i.test(`${s.title || ''} ${s.subtitle || ''} ${ticker.name || ''}`));
    if (relatedNews.length < 3) {
      const seenIds = new Set(relatedNews.map(s => s.id || s.slug));
      for (const s of allStories) {
        if (!seenIds.has(s.id || s.slug)) relatedNews.push(s);
        if (relatedNews.length >= 3) break;
      }
    }
    relatedNews = relatedNews.slice(0, 3);

    const lt = this.state.liveTelemetry;
    const isIndiaIndex = ticker.symbol === 'SENSEX' || ticker.symbol === 'NIFTY50';
    const parseNum = (s) => {
      const n = parseFloat(String(s || '').replace(/[^0-9.-]/g, ''));
      return Number.isFinite(n) ? n : null;
    };
    const rangePct = (lowStr, highStr, curVal) => {
      const lo = parseNum(lowStr), hi = parseNum(highStr), cur = Number.isFinite(curVal) ? curVal : parseNum(ticker.value);
      if (lo === null || hi === null || cur === null || hi <= lo) return null;
      return Math.max(4, Math.min(96, Math.round(((cur - lo) / (hi - lo)) * 100)));
    };

    const getIstMarketStatus = () => {
      try {
        const parts = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Kolkata',
          weekday: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }).formatToParts(new Date());
        const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
        const wd = map.weekday || '';
        const h = parseInt(map.hour || '0', 10);
        const m = parseInt(map.minute || '0', 10);
        const mins = h * 60 + m;
        const isWeekday = !['Sat', 'Sun'].includes(wd);
        const isLive = isWeekday && mins >= (9 * 60 + 15) && mins <= (15 * 60 + 30);
        const clock = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} IST`;
        return {
          isLive,
          label: isLive ? `BSE / NSE LIVE • ${clock}` : `MARKET CLOSED • ${clock}`
        };
      } catch {
        return { isLive: false, label: 'BSE / NSE • 09:15–15:30 IST' };
      }
    };

    const indiaStatus = isIndiaIndex ? getIstMarketStatus() : null;
    const indiaVix = lt?.indiaMarket?.indiaVix || null;
    const dayPct = isIndiaIndex ? rangePct(ticker.low24h, ticker.high24h, ticker.rawPrice) : null;
    const wk52Pct = isIndiaIndex ? rangePct(ticker.low52w, ticker.high52w, ticker.rawPrice) : null;

    const indiaPanelHtml = isIndiaIndex ? (() => {
      const pairSym = ticker.symbol === 'SENSEX' ? 'NIFTY50' : 'SENSEX';
      const pairAsset = liveMarkets.find(m => m.symbol === pairSym) || findTickerBySymbol(pairSym);
      const usdInrAsset = liveMarkets.find(m => m.symbol === 'USD-INR');
      const in10yAsset = liveMarkets.find(m => m.symbol === 'IN10Y');
      const fiiDii = lt?.nseFlows || null;

      // Build unified heavyweight list (15 live stocks from telemetry + local market fallback)
      const fallbackSyms = ['RELIANCE', 'HDFCBANK', 'TCS', 'ICICIBANK', 'INFY'];
      const telList = Array.isArray(lt?.indiaMarket?.sensexHeavyweights) ? lt.indiaMarket.sensexHeavyweights : [];
      const heavyMap = new Map();
      for (const item of telList) {
        heavyMap.set(item.symbol, item);
      }
      for (const sym of fallbackSyms) {
        if (!heavyMap.has(sym)) {
          const lm = liveMarkets.find(m => m.symbol === sym) || findTickerBySymbol(sym);
          if (lm) {
            heavyMap.set(sym, {
              symbol: sym,
              name: lm.name,
              sector: 'BSE 30 Bluechip',
              priceFormatted: lm.value,
              changePct: parseNum(lm.change) ?? 0,
              changeFormatted: lm.change,
              positive: lm.positive
            });
          }
        }
      }
      const allHeavy = [...heavyMap.values()];
      this._indiaHeavyweightsCache = allHeavy;
      const gainers = [...allHeavy].filter(x => (x.changePct ?? 0) >= 0).sort((a, b) => (b.changePct ?? 0) - (a.changePct ?? 0)).slice(0, 6);
      const losers = [...allHeavy].filter(x => (x.changePct ?? 0) < 0).sort((a, b) => (a.changePct ?? 0) - (b.changePct ?? 0)).slice(0, 6);
      const activeTab = this._indiaMoversTab || 'all';
      const activeList = activeTab === 'gainers'
        ? (gainers.length ? gainers : [...allHeavy].sort((a, b) => (b.changePct ?? 0) - (a.changePct ?? 0)).slice(0, 6))
        : activeTab === 'losers'
          ? (losers.length ? losers : [...allHeavy].sort((a, b) => (a.changePct ?? 0) - (b.changePct ?? 0)).slice(0, 6))
          : allHeavy;

      const renderMoverCards = (items) => items.map(h => {
        const lm = liveMarkets.find(m => m.symbol === h.symbol);
        const price = lm?.value || h.priceFormatted || '--';
        const chg = lm?.change || h.changeFormatted || '0.00%';
        const pos = lm ? lm.positive : (h.positive ?? true);
        return `
          <a href="#/ticker/${h.symbol}" class="india-mover-card">
            <div class="india-mover-top">
              <strong style="color:var(--text-primary);">${this.escapeHtml(h.symbol)}</strong>
              <span style="font-weight:800;color:${pos ? 'var(--mkt-up)' : 'var(--mkt-down)'};">${this.escapeHtml(chg)}</span>
            </div>
            <div class="india-mover-sub">${this.escapeHtml(h.name || h.symbol)} &bull; ${this.escapeHtml(h.sector || 'BSE 30')}</div>
            <div class="india-mover-price-row">
              <span style="font-size:0.95rem;font-weight:800;color:var(--text-primary);">${this.escapeHtml(price)}</span>
              ${Number.isFinite(h.pointsChange) ? `<span style="font-size:0.68rem;color:var(--text-muted);">${h.pointsChange > 0 ? `+${h.pointsChange}` : h.pointsChange}</span>` : ''}
            </div>
          </a>
        `;
      }).join('');
      this._renderIndiaMoverCardsFn = renderMoverCards;

      return `
        <div class="india-pulse-panel">
          <div class="india-pulse-head">
            <div>
              <div style="font-family: var(--font-mono); font-size: 0.72rem; font-weight: 800; color: var(--text-muted); letter-spacing: 0.06em; text-transform: uppercase;">DALAL STREET &amp; BSE 30 SNAPSHOT</div>
              <h3 style="font-family: var(--font-serif); font-size: 1.22rem; margin: 0.15rem 0 0; color: var(--text-primary);">${ticker.symbol === 'SENSEX' ? 'BSE SENSEX Session Pulse &amp; Index Movers' : 'NIFTY 50 Session Pulse &amp; Index Movers'}</h3>
            </div>
            <div style="display:flex;gap:0.75rem;flex-wrap:wrap;align-items:center;">
              <a href="${ticker.symbol === 'SENSEX' ? '#/charts/india' : '#/ticker/SENSEX'}" style="font-family: var(--font-mono); font-size: 0.72rem; font-weight: 700; color: var(--text-secondary); text-decoration: none;">${ticker.symbol === 'SENSEX' ? 'Sensex 32 & Charts' : 'BSE SENSEX Desk'} &rarr;</a>
              <a href="#/data" style="font-family: var(--font-mono); font-size: 0.72rem; font-weight: 700; color: var(--text-secondary); text-decoration: none;">Full Macro &amp; FII Flows &rarr;</a>
            </div>
          </div>

          <div class="india-macro-grid">
            <a href="#/ticker/${pairSym}" class="india-macro-card">
              <div style="font-family:var(--font-mono);font-size:0.68rem;color:var(--text-muted);text-transform:uppercase;">${pairSym === 'NIFTY50' ? 'NSE Companion Benchmark' : 'BSE Companion Benchmark'}</div>
              <div style="font-weight:800;font-size:1.02rem;color:var(--text-primary);margin:0.2rem 0;font-variant-numeric:tabular-nums;">${pairAsset?.name || pairSym}: ${pairAsset?.value || '--'}</div>
              <div style="font-family:var(--font-mono);font-size:0.75rem;font-weight:700;color:${pairAsset?.positive ? 'var(--mkt-up)' : 'var(--mkt-down)'};">${pairAsset?.change || '--'}${Number.isFinite(pairAsset?.changeVal) ? ` (${pairAsset.changeVal > 0 ? `+${pairAsset.changeVal}` : pairAsset.changeVal} pts)` : ''}</div>
            </a>
            <div class="india-macro-card">
              <div style="font-family:var(--font-mono);font-size:0.68rem;color:var(--text-muted);text-transform:uppercase;">Institutional FII / DII Cash${fiiDii?.asOfDate ? ` (${this.escapeHtml(fiiDii.asOfDate)})` : ''}</div>
              <div style="font-weight:800;font-size:0.95rem;color:var(--text-primary);margin:0.2rem 0;font-variant-numeric:tabular-nums;">DII: ${this.escapeHtml(fiiDii?.diiNetFormatted || '--')}</div>
              <div style="font-family:var(--font-mono);font-size:0.75rem;color:var(--text-secondary);font-variant-numeric:tabular-nums;">FII: ${this.escapeHtml(fiiDii?.fiiNetFormatted || '--')}</div>
            </div>
            <a href="#/ticker/USD-INR" class="india-macro-card">
              <div style="font-family:var(--font-mono);font-size:0.68rem;color:var(--text-muted);text-transform:uppercase;">Currency &amp; India Volatility</div>
              <div style="font-weight:800;font-size:0.98rem;color:var(--text-primary);margin:0.2rem 0;font-variant-numeric:tabular-nums;">USD/INR: ₹${usdInrAsset?.value || (lt?.macro?.usdInr ?? '--')}</div>
              <div style="font-family:var(--font-mono);font-size:0.75rem;color:var(--text-secondary);font-variant-numeric:tabular-nums;">10Y Yield: ${in10yAsset?.value || (lt?.macro?.india10y ? `${lt.macro.india10y}%` : '--')}${indiaVix ? ` &bull; VIX: ${indiaVix.priceFormatted}` : ''}</div>
            </a>
          </div>

          <div class="india-movers-head">
            <div style="font-family:var(--font-mono);font-size:0.7rem;font-weight:800;color:var(--text-muted);letter-spacing:0.05em;text-transform:uppercase;">
              BSE SENSEX Constituents (${allHeavy.length} Live Bluechips)
            </div>
            <div class="india-movers-tabs" role="tablist" aria-label="Filter Sensex Movers">
              <button type="button" class="india-mover-tab ${activeTab === 'all' ? 'active' : ''}" onclick="window.trinityApp.setIndiaMoversTab('all', this)">All (${allHeavy.length})</button>
              <button type="button" class="india-mover-tab ${activeTab === 'gainers' ? 'active' : ''}" onclick="window.trinityApp.setIndiaMoversTab('gainers', this)">Top Gainers</button>
              <button type="button" class="india-mover-tab ${activeTab === 'losers' ? 'active' : ''}" onclick="window.trinityApp.setIndiaMoversTab('losers', this)">Top Losers</button>
            </div>
          </div>
          <div class="india-movers-grid" id="indiaMoversGrid">
            ${renderMoverCards(activeList)}
          </div>
        </div>
      `;
    })() : '';

    const faqHtml = ticker.symbol === 'SENSEX' ? `
      <div class="india-pulse-panel" style="margin-top: 1.5rem;">
        <div style="font-family: var(--font-mono); font-size: 0.72rem; font-weight: 800; color: var(--text-muted); letter-spacing: 0.06em; text-transform: uppercase;">BSE SENSEX REFERENCE</div>
        <h3 style="font-family: var(--font-serif); font-size: 1.18rem; margin: 0.15rem 0 0; color: var(--text-primary);">Frequently Asked Questions</h3>
        <div class="sensex-faq-list">
          <details class="sensex-faq-item" open>
            <summary>What are BSE SENSEX trading hours in IST?</summary>
            <p>Normal equity trading on BSE and NSE runs Monday to Friday from <strong>9:15 AM to 3:30 PM IST</strong>, with a 15-minute pre-open session from 9:00 AM to 9:15 AM IST.</p>
          </details>
          <details class="sensex-faq-item">
            <summary>Which heavyweights drive daily SENSEX points movement?</summary>
            <p>S&amp;P BSE SENSEX tracks 30 large-cap companies by free-float market capitalization. Private financials (HDFC Bank, ICICI Bank, Axis Bank), Reliance Industries, IT majors (TCS, Infosys), Bharti Airtel, L&amp;T, and ITC carry the largest point weightage.</p>
          </details>
          <details class="sensex-faq-item">
            <summary>Why follow India VIX and FII/DII data alongside SENSEX?</summary>
            <p>India VIX reflects expected 30-day volatility priced into NSE index options, while daily provisional FII and domestic institutional (DII / SIP) cash flows show whether moves are foreign-driven or domestic-supported.</p>
          </details>
        </div>
      </div>
    ` : '';

    if (ticker.dataSource === 'TRINITY9 Telemetry Live') {
      this._tickerLiveSyncedFor = ticker.symbol;
    }

    const isIndiaConstituent = ticker.category === 'India' && !isIndiaIndex;
    const parentTargetTab = ticker.category === 'Crypto' ? 'Crypto' : (ticker.category === 'India' ? 'India' : 'Stocks');
    const parentBreadcrumb = isIndiaConstituent
      ? `<a href="#/ticker/SENSEX">BSE SENSEX</a>`
      : `<a href="#/charts" onclick="window.trinityApp.state.chartsPrimaryTab='${parentTargetTab}'">${ticker.category === 'Crypto' ? 'Crypto' : (ticker.category === 'India' ? 'India &amp; SENSEX' : 'Stocks')}</a>`;
    const backBtnLabel = isIndiaConstituent ? 'Sensex' : (ticker.category === 'Crypto' ? 'Crypto' : (ticker.category === 'India' ? 'Charts' : 'Stocks'));

    container.innerHTML = `
      <nav class="article-breadcrumb" aria-label="Breadcrumb">
        <button type="button" class="article-back-btn" onclick="window.trinityApp.goBackFromTicker('${this.escapeHtml(ticker.symbol)}', '${this.escapeHtml(ticker.category || '')}')">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          <span>Back to ${backBtnLabel}</span>
        </button>
        <span class="breadcrumb-sep" aria-hidden="true">&middot;</span>
        <a href="#/">Cover</a>
        <span>/</span>
        ${parentBreadcrumb}
        <span>/</span>
        <span>${ticker.symbol}</span>
      </nav>

      <div class="ticker-hero-box">
        ${isIndiaIndex ? `
          <div class="india-status-row">
            <span class="india-status-pill ${indiaStatus.isLive ? 'is-open' : ''}">
              <span class="india-status-dot"></span>
              <span>${this.escapeHtml(indiaStatus.label)}</span>
            </span>
            ${indiaVix ? `<span class="india-vix-pill">India VIX: <strong>${this.escapeHtml(indiaVix.priceFormatted)}</strong> <span style="color:${indiaVix.positive ? 'var(--mkt-down)' : 'var(--mkt-up)'};">(${this.escapeHtml(indiaVix.changeFormatted)})</span></span>` : ''}
          </div>
        ` : ''}

        <div class="ticker-hero-head">
          <div style="min-width:0;display:flex;align-items:center;gap:0.9rem;">
            <div class="screener-asset-icon" style="width:52px;height:52px;font-size:1.05rem;">${this.renderAssetIconHtml(ticker)}</div>
            <div style="min-width:0;">
              <span class="market-badge-type" style="font-size: 0.75rem;">${ticker.category} • ${ticker.exchange || 'GLOBAL EXCHANGE'}</span>
              <h1 style="font-family: var(--font-mono); font-size: 2.35rem; font-weight: 900; margin: 0.25rem 0; word-break: break-word;">${ticker.symbol}</h1>
              <p style="color: var(--text-secondary); font-size: 1.02rem; margin: 0;">${ticker.name}</p>
            </div>
          </div>
          <div class="ticker-quote-meta">
            <div style="display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap;">
              ${this.renderTrendBadge(ticker.change, ticker.positive, 'pro-chart-badge-style')}
              ${Number.isFinite(ticker.changeVal) && ticker.changeVal !== 0 ? `<span style="font-size: 0.86rem; color: var(--text-muted); font-family: var(--font-mono); font-variant-numeric: tabular-nums;">(${ticker.changeVal > 0 ? `+${ticker.changeVal}` : ticker.changeVal}${isIndiaIndex ? ' pts' : ''})</span>` : ''}
            </div>
            <div style="font-size: 0.72rem; color: var(--text-muted); font-family: var(--font-mono); margin-top: 0.25rem;">${ticker.dataSource === 'TRINITY9 Telemetry Live' ? 'LIVE TELEMETRY QUOTE' : 'MARKET QUOTE'} &bull; ${this.marketService ? this.marketService.getLastUpdatedTime() : 'LIVE'}</div>
          </div>
        </div>

        <div class="ticker-big-price-row">
          <div class="ticker-huge-val" style="font-variant-numeric: tabular-nums;">${ticker.value}</div>
        </div>

        <div class="pro-chart-actions-group" style="margin:0.75rem 0 1rem;">
          <button type="button" class="btn-chart-action" onclick="window.trinityApp.state.terminalActiveSymbol='${this.escapeHtml(ticker.symbol)}'; window.trinityApp.navigate('charts/${ticker.category === 'Crypto' ? 'crypto' : (ticker.category === 'India' ? 'india' : 'stocks')}');">
            <span>Chart &amp; RSI &rarr;</span>
          </button>
          <a href="#/quant?symbol=${encodeURIComponent(this.mapAssetToResearchSymbol(ticker))}" class="btn-chart-action btn-risk-research-link">
            <span>Understand this asset&rsquo;s risk &rarr;</span>
          </a>
        </div>

        <p style="color: var(--text-secondary); max-width: 800px; line-height: 1.6; margin-bottom: 1rem;">
          ${ticker.description || 'Institutional real-time liquidity quote monitored continuously across global primary exchanges.'}
        </p>

        <div class="ticker-stat-grid">
          <div class="ticker-stat-item">
            <div class="ticker-stat-label">${isIndiaIndex ? 'Session Open' : '24h High Range'}</div>
            <div class="ticker-stat-number">${isIndiaIndex ? (ticker.open || '--') : (ticker.high24h || '--')}</div>
          </div>
          <div class="ticker-stat-item">
            <div class="ticker-stat-label">${ticker.prevClose ? 'Prev. Close' : '24h Low Range'}</div>
            <div class="ticker-stat-number">${ticker.prevClose || ticker.low24h || '--'}</div>
          </div>
          <div class="ticker-stat-item">
            <div class="ticker-stat-label">${isIndiaIndex ? 'Day High' : 'Estimated Volume'}</div>
            <div class="ticker-stat-number">${isIndiaIndex ? (ticker.high24h || '--') : (ticker.volume || '$14.2B')}</div>
          </div>
          <div class="ticker-stat-item">
            <div class="ticker-stat-label">${isIndiaIndex ? 'Day Low' : 'Market Capitalization'}</div>
            <div class="ticker-stat-number">${isIndiaIndex ? (ticker.low24h || '--') : (ticker.marketCap || 'Institutional Asset')}</div>
          </div>
        </div>

        ${isIndiaIndex && (dayPct !== null || wk52Pct !== null) ? `
          <div class="india-ranges-row">
            ${dayPct !== null ? `
              <div class="india-range-block">
                <div class="india-range-labels">
                  <span>Day Low: <strong>${this.escapeHtml(ticker.low24h)}</strong></span>
                  <span>TODAY'S RANGE</span>
                  <span>Day High: <strong>${this.escapeHtml(ticker.high24h)}</strong></span>
                </div>
                <div class="india-range-track">
                  <div class="india-range-fill" style="width:${dayPct}%;"></div>
                  <div class="india-range-marker" style="left:${dayPct}%;"></div>
                </div>
              </div>
            ` : ''}
            ${wk52Pct !== null ? `
              <div class="india-range-block">
                <div class="india-range-labels">
                  <span>52W Low: <strong>${this.escapeHtml(ticker.low52w)}</strong></span>
                  <span>52-WEEK RANGE</span>
                  <span>52W High: <strong>${this.escapeHtml(ticker.high52w)}</strong></span>
                </div>
                <div class="india-range-track">
                  <div class="india-range-fill" style="width:${wk52Pct}%;"></div>
                  <div class="india-range-marker" style="left:${wk52Pct}%;"></div>
                </div>
              </div>
            ` : ''}
          </div>
        ` : ''}

        ${!isIndiaIndex ? this.renderPeakAndSupplyHtml(ticker) : ''}
        ${this.renderAssetConverterHtml(ticker, 'ticker')}

        <!-- Interactive Institutional Chart Engine -->
        <div id="tickerChartContainer" style="margin-top: 1.5rem;"></div>

        ${ticker.category === 'Crypto' ? this.renderCryptoPartnersStripHtml(ticker.symbol, 'ticker-binance') : ''}

        ${indiaPanelHtml}
        ${this.renderOilContextPanelHtml(ticker, liveMarkets)}
        ${faqHtml}

        <!-- Signature Intelligence: Explain This Move Inline Section (Section 5 of Brief) -->
        ${(() => {
        const exp = this.explainMoveService ? this.explainMoveService.explainMove(ticker.symbol, this.getAllArticles()) : null;
        if (!exp) return '';
        return `
            <div class="ticker-explain-box">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; border-bottom: 1px solid var(--border-subtle); padding-bottom: 0.55rem; flex-wrap: wrap; gap: 0.45rem;">
                <div style="font-family: var(--font-mono); font-size: 0.74rem; font-weight: 800; color: var(--text-primary); letter-spacing: 0.05em; text-transform: uppercase;">
                  <span>WHY IS ${ticker.symbol} MOVING TODAY?</span>
                </div>
              </div>

              <!-- Lead Thesis -->
              <div class="explain-thesis-box" style="margin-bottom: 0.85rem;">
                <div class="explain-thesis-label">Primary Market Thesis</div>
                <p class="explain-thesis-text">${exp.leadThesis}</p>
              </div>

              <details class="ticker-explain-details">
                <summary class="ticker-explain-toggle">
                  <span>Show Full Drivers &amp; Evidence (${exp.drivers.length})</span>
                  <svg class="ticker-explain-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </summary>
                <div class="ticker-explain-body">
                  <!-- Drivers Grid -->
                  <div class="ticker-drivers-grid">
                    ${exp.drivers.map(drv => `
                      <div class="explain-driver-card" style="margin-bottom: 0;">
                        <div class="driver-card-top">
                          <span class="driver-title">${drv.title}</span>
                          <div class="driver-badges-wrap">
                            <span class="driver-weight-badge">${drv.weight}</span>
                            <span class="driver-bias-badge ${drv.bias.toLowerCase()}">${drv.bias}</span>
                          </div>
                        </div>
                        <div class="driver-summary">${drv.summary}</div>
                        <div class="driver-metric-row">
                          <span>● Telemetry Metric:</span>
                          <strong>${drv.metric}</strong>
                        </div>
                      </div>
                    `).join('')}
                  </div>

                  <!-- Evidence Layer (Section 8: FACT vs DATA vs AI INTERPRETATION) -->
                  <div class="explain-evidence-card" style="margin-bottom: 0;">
                    <div class="evidence-row">
                      <span class="evidence-badge fact">FACT</span>
                      <div class="evidence-content">${exp.evidenceLayer.fact}</div>
                    </div>
                    <div class="evidence-row">
                      <span class="evidence-badge data">DATA</span>
                      <div class="evidence-content">${exp.evidenceLayer.data}</div>
                    </div>
                    <div class="evidence-row">
                      <span class="evidence-badge interpretation">INTERPRETATION</span>
                      <div class="evidence-content">${exp.evidenceLayer.interpretation}</div>
                    </div>
                  </div>
                </div>
              </details>
            </div>
          `;
      })()}
      </div>

      <div class="section-head">
        <div>
          <h2 class="section-title">Related Market Dispatches</h2>
          <p class="section-subtitle">Intelligence Relevant to ${ticker.symbol}</p>
        </div>
        <a href="#/charts" class="btn-scrape-now">← Back to Screener &amp; Charts</a>
      </div>

      <div class="news-cards-grid">
        ${relatedNews.map(story => `
          <article class="story-card">
            <a href="#/article/${story.slug || story.id}" class="story-media">
              <img src="${story.image}" alt="${story.title}">
            </a>
            <div class="story-content">
              <h3 class="story-title">
                <a href="#/article/${story.slug || story.id}">${story.title}</a>
              </h3>
              <p class="story-excerpt">${story.subtitle}</p>
            </div>
          </article>
        `).join('')}
      </div>
      ${ticker.category === 'Crypto'
        ? this.renderCryptoPartnersStripHtml(ticker.symbol, 'ticker-custody')
        : this.renderCryptoPartnersStripHtml(ticker.symbol, 'ticker-tradingview')}
    `;

    // Mount interactive chart
    setTimeout(() => {
      if (this.chartService) {
        this.chartService.mount('tickerChartContainer', ticker);
      }
    }, 50);
  }

  setIndiaMoversTab(tab = 'all', btn = null) {
    this._indiaMoversTab = tab;
    const grid = document.getElementById('indiaMoversGrid');
    const allHeavy = this._indiaHeavyweightsCache || [];
    if (!grid || !allHeavy.length || !this._renderIndiaMoverCardsFn) return;

    if (btn && btn.parentElement) {
      btn.parentElement.querySelectorAll('.india-mover-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    }

    const gainers = [...allHeavy].filter(x => (x.changePct ?? 0) >= 0).sort((a, b) => (b.changePct ?? 0) - (a.changePct ?? 0)).slice(0, 6);
    const losers = [...allHeavy].filter(x => (x.changePct ?? 0) < 0).sort((a, b) => (a.changePct ?? 0) - (b.changePct ?? 0)).slice(0, 6);
    const list = tab === 'gainers'
      ? (gainers.length ? gainers : [...allHeavy].sort((a, b) => (b.changePct ?? 0) - (a.changePct ?? 0)).slice(0, 6))
      : tab === 'losers'
        ? (losers.length ? losers : [...allHeavy].sort((a, b) => (a.changePct ?? 0) - (b.changePct ?? 0)).slice(0, 6))
        : allHeavy;

    grid.innerHTML = this._renderIndiaMoverCardsFn(list);
  }

  /* ==================== PAGE VIEW 6: Dedicated Live Wire Page ==================== */
  renderWireView() {
    const container = document.getElementById('wirePageContainer');
    if (!container) return;
    if (this.scraperService && (!this.scraperService.lastScrapedTime || (Date.now() - this.scraperService.lastScrapedTime.getTime()) >= 300_000)) {
      this.scraperService.scrapeAllChannels(true);
    }

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h1 class="section-title">Live Financial Wire</h1>
          <p class="section-subtitle">Real-Time Macro, Wall Street & Cryptographic Dispatches 24/7</p>
        </div>
        <div style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-secondary); display: inline-flex; align-items: center; gap: 0.35rem; border: 1px solid var(--border-subtle); padding: 0.25rem 0.6rem; border-radius: 4px; background: var(--bg-elevated);">
          <span style="width: 7px; height: 7px; border-radius: 50%; background: var(--brand-accent); display: inline-block;"></span>
          <span>STREAMING 24/7</span>
        </div>
      </div>

      <div style="margin-top: 2rem;">
        ${LIVE_WIRE.map(item => `
          <div class="wire-full-card">
            <div class="wire-full-card-meta">
              <span class="wire-tag">${item.category}</span>
              <span>•</span>
              <span>${item.region}</span>
              <span>•</span>
              <span>${item.time}</span>
            </div>
            <h2 style="font-family: var(--font-serif); font-size: 1.45rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.75rem;">
              ${item.headline}
            </h2>
            <p style="color: var(--text-secondary); line-height: 1.6; font-size: 0.95rem;">
              ${item.fullText || item.headline}
            </p>
            <div style="margin-top: 1rem;">
              <a href="#/category/${item.categorySlug || 'stocks-and-equities'}" class="btn-scrape-now" style="display: inline-flex; font-size: 0.72rem;">
                Explore ${item.category} Hub →
              </a>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  /* ==================== PAGE VIEW 7: Dedicated Perspectives Hub ==================== */
  renderPerspectivesView() {
    const container = document.getElementById('perspectivesPageContainer');
    if (!container) return;

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h1 class="section-title">Institutional Perspectives & Essays</h1>
          <p class="section-subtitle">Deep Theses from Senior Correspondents and Financial Economists</p>
        </div>
      </div>

      <div class="columns-grid" style="grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); margin-top: 2rem;">
        ${EDITORIAL_OPINIONS.map(op => `
          <div class="columnist-card" onclick="window.trinityApp.navigate('perspective/${op.slug || op.id}')">
            <div class="columnist-head">
              <img src="${op.avatar}" alt="${op.author}">
              <div>
                <div class="columnist-name">${op.author}</div>
                <div class="columnist-role">${op.role}</div>
              </div>
            </div>
            <div class="columnist-quote-icon">“</div>
            <h3 class="columnist-title">${op.title}</h3>
            <p class="columnist-snippet">${op.snippet}</p>
            <div style="margin-top: 1.25rem; font-family: var(--font-mono); font-size: 0.75rem; text-decoration: underline;">
              Read Full Essay →
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  /* ==================== PAGE VIEW 8: Dedicated Single Perspective Page ==================== */
  renderPerspectiveDetailView(slugOrId) {
    const container = document.getElementById('perspectiveDetailContainer');
    if (!container) return;

    const op = findPerspectiveBySlugOrId(slugOrId);
    document.title = `${op.title} | TRINITY9`;

    container.innerHTML = `
      <nav class="article-breadcrumb">
        <a href="#/">Cover</a>
        <span>/</span>
        <a href="#/perspectives">Perspectives</a>
        <span>/</span>
        <span>${op.author}</span>
      </nav>

      <div style="max-width: 840px; margin: 0 auto;">
        <header class="standalone-article-header">
          <div class="reader-meta-pills">
            <span class="reader-category-pill">INSTITUTIONAL ESSAY</span>
          </div>
          <h1 class="standalone-headline">${op.title}</h1>
          
          <div class="standalone-toolbar">
            <div class="author-chip">
              <img src="${op.avatar}" alt="${op.author}" style="width: 48px; height: 48px;">
              <div class="author-info">
                <div class="name" style="font-size: 1rem;">${op.author}</div>
                <div class="role">${op.role}</div>
              </div>
            </div>
            <a href="#/perspectives" class="btn-scrape-now">← All Columnists</a>
          </div>
        </header>

        <div class="reader-article-prose" style="font-size: 1.25rem;">
          ${op.thesis || `<p class="lead-para">${op.snippet}</p>`}
        </div>
      </div>
    `;
  }

  /* ==================== PAGE VIEW 9: Dedicated Morning Briefing Page ==================== */
  renderBriefingView(skipFetch = false) {
    const container = document.getElementById('briefingPageContainer');
    if (!container) return;

    const lt = this.state.liveTelemetry;
    const isStale = !lt?.updatedAt || (Date.now() - new Date(lt.updatedAt).getTime() > 300_000);
    if (!skipFetch && (!lt || isStale) && !this.state.liveTelemetryLoading) {
      this.loadLiveDashboardTelemetry(false);
    }

    const all = this.getAllArticles();
    // Pick top 10 trending-first dispatches with diverse categories
    const prioritized = [...all.filter(a => a.isTrending), ...all.filter(a => !a.isTrending)];
    const seen = new Set();
    const allArticles = [];
    for (const a of prioritized) {
      const id = a.slug || a.id;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      allArticles.push(a);
      if (allArticles.length >= 10) break;
    }
    this._dailyBriefStories = allArticles.slice(0, 5);

    const now = new Date();
    const dateStr = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    const bySym = new Map((lt?.worldIndices || []).map(i => [i.symbol, i]));
    const nifty = bySym.get('^NSEI');
    const sensex = bySym.get('^BSESN');
    const sp500 = bySym.get('^GSPC');
    const gold = lt?.macro?.gold;
    const oil = lt?.macro?.oil;
    const usdInr = lt?.macro?.usdInr;
    const india10y = lt?.macro?.india10y;
    const btcPrice = lt?.wealthBenchmarks?.current?.btcUsd || lt?._meta?.btcPrice;
    const stockFg = lt?.stockFearGreed;

    const pulseTiles = [
      { label: 'BSE SENSEX', href: '#/ticker/SENSEX', val: sensex?.priceFormatted || '--', chg: sensex?.changeFormatted || '', pos: sensex?.positive ?? true },
      { label: 'NIFTY 50', href: '#/ticker/NIFTY50', val: nifty?.priceFormatted || '--', chg: nifty?.changeFormatted || '', pos: nifty?.positive ?? true },
      { label: 'S&P 500', href: '#/ticker/SP500', val: sp500?.priceFormatted || '--', chg: sp500?.changeFormatted || '', pos: sp500?.positive ?? true },
      { label: 'Bitcoin', href: '#/ticker/BTC-USD', val: btcPrice ? `$${Math.round(btcPrice).toLocaleString('en-US')}` : '--', chg: stockFg ? `Stocks Mood ${stockFg.score}/100` : '', pos: true },
      { label: 'Gold (oz)', href: '#/ticker/GOLD', val: gold?.price ? `$${Number(gold.price).toLocaleString('en-US', { maximumFractionDigits: 1 })}` : '--', chg: gold ? `${gold.chgPct >= 0 ? '+' : ''}${gold.chgPct}%` : '', pos: gold?.positive ?? true },
      { label: 'WTI Oil', href: '#/ticker/BRENT', val: oil?.price ? `$${Number(oil.price).toFixed(2)}` : '--', chg: oil ? `${oil.chgPct >= 0 ? '+' : ''}${oil.chgPct}%` : '', pos: oil?.positive ?? true },
      { label: 'USD / INR', href: '#/ticker/USD-INR', val: usdInr ? `₹${Number(usdInr).toFixed(2)}` : '--', chg: 'FX Spot', pos: true },
      { label: 'India 10Y', href: '#/ticker/IN10Y', val: india10y ? `${Number(india10y).toFixed(2)}%` : '--', chg: 'G-Sec Yield', pos: true }
    ];

    container.innerHTML = `
      <div class="sector-hero-banner">
        <div class="sector-hero-content">
          <div class="sector-meta-badge">DAILY EDITION BRIEFING &bull; ${this.escapeHtml(dateStr.toUpperCase())}</div>
          <h1 class="sector-title">The Daily Morning Briefing</h1>
          <p class="sector-tagline">Today's 10 essential stories across India, global markets, policy &amp; technology — scannable in 90 seconds.</p>
        </div>
        <div class="briefing-hero-actions">
          <button type="button" class="btn-scrape-now" onclick="window.trinityApp.play60SecondBrief()" style="background:var(--btn-primary-bg);color:var(--btn-primary-fg);border-color:var(--btn-primary-bg);font-weight:700;">Listen Audio Brief</button>
          <a href="#/wealth" class="btn-scrape-now">Morning Card PNG &rarr;</a>
          <a href="#/data" class="btn-scrape-now">World Money Flow</a>
        </div>
      </div>

      <div class="briefing-pulse-strip">
        ${pulseTiles.map(t => `
          <a href="${t.href || '#/data'}" class="briefing-pulse-pill" style="text-decoration:none;color:inherit;">
            <span class="briefing-pulse-lbl">${this.escapeHtml(t.label)}</span>
            <span class="briefing-pulse-val">${this.escapeHtml(t.val)}</span>
            ${t.chg ? `<span class="briefing-pulse-chg ${t.pos ? 'pos' : 'neg'}">${this.escapeHtml(t.chg)}</span>` : ''}
          </a>
        `).join('')}
      </div>

      <div class="section-head" style="margin-top: 1.5rem;">
        <div>
          <h2 class="section-title">Today's 10 Key Dispatches</h2>
          <p class="section-subtitle">${lt?.flowNarrative ? this.escapeHtml(lt.flowNarrative) : 'Curated daily news and key takeaways'}</p>
        </div>
        <a href="/archive.html" class="btn-scrape-now">Full Archive (${all.length}) &rarr;</a>
      </div>

      <div class="briefing-list">
        ${allArticles.map((art, idx) => {
      const slug = art.slug || art.id;
      const takeaways = Array.isArray(art.takeaways) ? art.takeaways.slice(0, 2) : [];
      return `
            <article class="briefing-item-card">
              <a href="#/article/${slug}" class="briefing-item-media">
                <img src="${art.image || 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=900&auto=format&fit=crop&q=85'}" alt="${this.escapeHtml(art.title)}" loading="lazy" referrerpolicy="no-referrer">
              </a>
              <div class="briefing-item-body">
                <div class="briefing-item-meta">
                  <span class="briefing-num">#${String(idx + 1).padStart(2, '0')}</span>
                  <span class="wire-tag">${this.escapeHtml(art.category || 'News')}</span>
                  <span>${this.escapeHtml(art.date || 'Today')}</span>
                  <span>&bull; ${this.escapeHtml(art.readTime || '4 min read')}</span>
                </div>
                <h3 class="briefing-item-title">
                  <a href="#/article/${slug}">${this.escapeHtml(art.title)}</a>
                </h3>
                ${art.subtitle ? `<p class="briefing-item-sub">${this.escapeHtml(art.subtitle)}</p>` : ''}
                ${takeaways.length ? `
                  <ul class="briefing-takeaways">
                    ${takeaways.map(t => `<li>${this.escapeHtml(t)}</li>`).join('')}
                  </ul>
                ` : ''}
                <div class="briefing-item-foot">
                  <a href="#/article/${slug}" class="btn-scrape-now">Read Full Dispatch &rarr;</a>
                </div>
              </div>
            </article>
          `;
    }).join('')}
      </div>
    `;
  }

  /* ==================== PAGE VIEW 10: Dedicated Private Markets Intelligence ==================== */
  renderPrivateMarketsView() {
    const container = document.getElementById('privateMarketsContainer') || document.getElementById('bureausPageContainer');
    if (!container) return;

    const allArticles = this.getAllArticles();
    const pmArticles = allArticles.filter(a =>
      (a.category || '').toLowerCase().includes('private') ||
      (a.category || '').toLowerCase().includes('real estate') ||
      (a.tags || []).some(t => t.toLowerCase().includes('pe') || t.toLowerCase().includes('vc') || t.toLowerCase().includes('buyout') || t.toLowerCase().includes('credit'))
    );

    const displayArticles = pmArticles.length > 0 ? pmArticles : allArticles.slice(0, 6);

    container.innerHTML = `
      <div class="section-head" style="margin-bottom: 2rem;">
        <div>
          <div style="display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.4rem;">
            <span class="narrative-badge">ALTERNATIVE ASSETS &amp; SOVEREIGN CAPITAL</span>
            <span style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted);">Q3/Q4 2026 RUN-RATE</span>
          </div>
          <h1 class="section-title">Private Markets &amp; Capital</h1>
          <p class="section-subtitle">Tracking Venture Capital, Private Equity, Private Credit &amp; Alternative Liquidity</p>
        </div>
        <div style="display: flex; gap: 0.75rem;">
          <a href="#/terminal?q=Analyze+Private+Markets+Dry+Powder+and+LBO+Valuations" class="btn-scrape-now" style="font-size: 0.78rem;">
            Ask AI Terminal &rarr;
          </a>
        </div>
      </div>

      <!-- 1. Key Metrics Strip -->
      <div class="pm-metrics-grid">
        ${(PRIVATE_MARKETS_METRICS || []).map(m => `
          <div class="pm-metric-card">
            <div class="pm-metric-label">${m.label}</div>
            <div class="pm-metric-val">${m.value}</div>
            <div class="pm-metric-sub">
              <span class="pm-metric-chip ${m.change.startsWith('+') ? 'up' : 'down'}">${m.change}</span>
              <span>${m.subtext}</span>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- 2. Active Vehicles & Sovereign Allocation Deals -->
      <div class="pm-section-block">
        <div class="pm-block-header">
          <div class="pm-block-title">
            <span>ACTIVE VEHICLES &amp; CAPITAL ALLOCATIONS</span>
          </div>
          <span style="font-family: var(--font-mono); font-size: 0.7rem; color: var(--text-muted);">Updated Today • 6 Major Vehicles Tracked</span>
        </div>

        <div class="pm-deals-grid">
          ${(PRIVATE_MARKETS_DEALS || []).map(d => `
            <div class="pm-deal-card">
              <div class="pm-deal-top">
                <span class="pm-deal-badge">${d.impact}</span>
                <span class="pm-deal-status">${d.status}</span>
              </div>
              <h3 class="pm-deal-name">${d.vehicle}</h3>
              <div class="pm-deal-sponsor">Lead Sponsor: <strong>${d.sponsor}</strong></div>
              <div class="pm-deal-row">
                <div class="pm-deal-stat">
                  <span class="stat-label">Target Allocation</span>
                  <span class="stat-val highlight">${d.allocation}</span>
                </div>
                <div class="pm-deal-stat">
                  <span class="stat-label">Strategy</span>
                  <span class="stat-val">${d.strategy}</span>
                </div>
                <div class="pm-deal-stat">
                  <span class="stat-label">Geography</span>
                  <span class="stat-val">${d.geo}</span>
                </div>
              </div>
              <p class="pm-deal-focus">${d.focus}</p>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- 3. In-Depth Alternative Asset Dispatches -->
      <div class="pm-section-block" style="margin-top: 2.5rem;">
        <div class="pm-block-header">
          <div class="pm-block-title">
            <span>${this.uiIcon('doc', 14)}</span>
            <span>PRIVATE CAPITAL DISPATCHES &amp; SECTOR RESEARCH</span>
          </div>
          <span style="font-family: var(--font-mono); font-size: 0.7rem; color: var(--text-muted);">Institutional Reports</span>
        </div>

        <div class="news-cards-grid" style="margin-top: 1.25rem;">
          ${displayArticles.map(art => {
      const safeArt = this.getSafeArticle(art);
      const slug = `#/article/${safeArt.slug || safeArt.id}`;
      const auth = this.getSafeAuthor(safeArt.author);
      return `
              <article class="story-card">
                <a href="${slug}" class="story-media">
                  <img src="${safeArt.image}" alt="${safeArt.title}" loading="lazy">
                  <div class="story-tags-overlay">
                    <span class="story-category-tag">${safeArt.category}</span>
                  </div>
                </a>
                <div class="story-content">
                  <div class="story-meta">
                    <span>${safeArt.date || 'Today'}</span> • <span>${safeArt.readTime || '5 min read'}</span>
                  </div>
                  <h3 class="story-title">
                    <a href="${slug}">${safeArt.title}</a>
                  </h3>
                  <p class="story-excerpt">${safeArt.subtitle}</p>
                  <div class="story-footer">
                    <div class="author-chip">
                      <img src="${auth.avatar}" alt="${auth.name}">
                      <div class="author-info">
                        <div class="name">${auth.name}</div>
                        <div class="role">${auth.role}</div>
                      </div>
                    </div>
                    <div class="card-actions">
                      <button class="action-btn" onclick="window.trinityApp.toggleBookmark('${safeArt.id}', event)" title="Save Dispatch">Save</button>
                    </div>
                  </div>
                </div>
              </article>
            `;
    }).join('')}
        </div>
      </div>
    `;
  }

  /* ==================== PAGE VIEW 11: Dedicated Saved Reading Portfolio ==================== */
  renderSavedView() {
    const grid = document.getElementById('savedCardsGrid');
    if (!grid) return;

    const allArticles = this.getAllArticles();
    const saved = allArticles.filter(a => this.state.savedBookmarks.includes(a.id));

    if (saved.length === 0) {
      grid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 4rem 1rem; color: var(--text-muted);">
          <div style="margin-bottom: 1rem; color: var(--text-secondary);">${this.uiIcon('bookmark', 34)}</div>
          <h3 style="font-family: var(--font-display); font-size: 1.5rem; color: var(--text-primary); margin-bottom: 0.5rem;">Your Portfolio is Empty</h3>
          <p>Bookmark any article using the Save button across the journal to save it for offline review.</p>
          <a href="#/" class="btn-scrape-now" style="display: inline-flex; margin-top: 1.5rem;">Explore Today's Cover →</a>
        </div>
      `;
      return;
    }

    grid.innerHTML = saved.map(story => `
      <article class="story-card">
        <a href="#/article/${story.slug || story.id}" class="story-media">
          <img src="${story.image}" alt="${story.title}" loading="lazy">
        </a>
        <div class="story-content">
          <div class="story-meta">
            <span>${story.date}</span> • <span>${story.readTime}</span>
          </div>
          <h3 class="story-title">
            <a href="#/article/${story.slug || story.id}">${story.title}</a>
          </h3>
          <p class="story-excerpt">${story.subtitle}</p>
          <div class="story-footer">
            <button class="action-btn bookmarked" onclick="window.trinityApp.toggleBookmark('${story.id}', event)" title="Remove from saved">
              ${this.uiIcon('bookmark', 14)} Saved
            </button>
          </div>
        </div>
      </article>
    `).join('');
  }

  /* ==================== PAGE VIEW 12: Unified Trinity AI Financial Terminal & Intelligent Search ==================== */
  renderSearchView(query = '') {
    return this.renderAITerminalView(query);
  }

  setAITerminalQuery(q) {
    this.state.aiTerminalQuery = q;
    const input = document.getElementById('aiTerminalInput');
    if (input) input.value = q;
    this.renderAITerminalView(q);
  }

  submitAITerminalQuery() {
    const input = document.getElementById('aiTerminalInput');
    const q = input ? input.value : (this.state.aiTerminalQuery || '');
    this.setAITerminalQuery(q);
  }

  updateAITerminalResults(query) {
    const body = document.getElementById('aiTerminalBody');
    if (!body) return;
    const cleanQuery = (query || '').trim();
    const rawMarkets = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    const allArticles = this.getAllArticles();

    if (!cleanQuery) {
      body.innerHTML = this.renderAITerminalInitialStateHtml(rawMarkets, allArticles);
      return;
    }

    const matchedAsset = this.findMatchingAssetForQuery(cleanQuery, rawMarkets);
    const matchingArticles = this.findMatchingArticlesForQuery(cleanQuery, allArticles);
    body.innerHTML = this.renderAITerminalResultsHtml(cleanQuery, matchedAsset, matchingArticles);
    this.generateAITerminalSynthesis(cleanQuery, matchedAsset);
  }

  findMatchingAssetForQuery(query, rawMarkets) {
    const qRaw = (query || '').toUpperCase().trim();
    if (!qRaw || !Array.isArray(rawMarkets)) return null;

    const aliasMap = [
      { re: /\b(BTC|BITCOIN)\b/, keys: ['BTC', 'BTC-USD', 'BITCOIN'] },
      { re: /\b(ETH|ETHEREUM)\b/, keys: ['ETH', 'ETH-USD', 'ETHEREUM'] },
      { re: /\b(SOL|SOLANA)\b/, keys: ['SOL', 'SOL-USD', 'SOLANA'] },
      { re: /\b(NVDA|NVIDIA|SEMICONDUCTOR|CHIP)\b/, keys: ['NVDA', 'NVIDIA'] },
      { re: /\b(AAPL|APPLE)\b/, keys: ['AAPL', 'APPLE'] },
      { re: /\b(TSLA|TESLA)\b/, keys: ['TSLA', 'TESLA'] },
      { re: /\b(MSFT|MICROSOFT)\b/, keys: ['MSFT', 'MICROSOFT'] },
      { re: /\b(GOLD|XAU)\b/, keys: ['GOLD', 'XAUUSD', 'GC=F', 'GLD'] },
      { re: /\b(OIL|CRUDE|BRENT|WTI)\b/, keys: ['OIL', 'CL=F', 'WTI', 'BRENT'] },
      { re: /\b(SENSEX|BSESN|BSE 30|BSE)\b/, keys: ['SENSEX', 'BSE SENSEX'] },
      { re: /\b(NIFTY|DALAL|NSE)\b/, keys: ['NIFTY', 'NIFTY 50', '^NSEI', 'NIFTYBEES'] },
      { re: /\b(S&P|SP500|SPY)\b/, keys: ['S&P', 'SPY', '^GSPC', 'S&P 500'] },
      { re: /\b(NASDAQ|QQQ)\b/, keys: ['NASDAQ', 'QQQ', '^IXIC'] },
      { re: /\b(DOLLAR|DXY)\b/, keys: ['DXY', 'DX-Y.NYB', 'US DOLLAR'] },
      { re: /\b(TREASURY|US10Y|BOND|YIELD)\b/, keys: ['US10Y', '^TNX', 'TLT'] },
      { re: /\b(VISA)\b/, keys: ['V', 'VISA'] }
    ];

    const findByKey = (keys) => rawMarkets.find(m => {
      const sym = (m.symbol || '').toUpperCase();
      const name = (m.name || '').toUpperCase();
      return keys.some(k => sym === k || sym.startsWith(k + '-') || name.includes(k));
    });

    // 1. Exact ticker match
    const exact = rawMarkets.find(m => (m.symbol || '').toUpperCase() === qRaw);
    if (exact) return exact;

    // 2. Word-boundary symbol match (never substring-match single-letter tickers like V in MOVING)
    const wordBoundMatch = rawMarkets.find(m => {
      const sym = (m.symbol || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!sym) return false;
      const re = new RegExp(`(?:^|[^A-Z0-9])${sym}(?:$|[^A-Z0-9])`);
      return re.test(qRaw);
    });
    if (wordBoundMatch) return wordBoundMatch;

    // 3. Semantic alias match
    for (const entry of aliasMap) {
      if (entry.re.test(qRaw)) {
        const hit = findByKey(entry.keys);
        if (hit) return hit;
      }
    }

    // 4. Full company/asset name match (min 4 chars)
    return rawMarkets.find(m => {
      const name = (m.name || '').toUpperCase().replace(/\s*(INC\.?|CORP\.?|PLC)\s*/g, '').trim();
      return name.length >= 4 && new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(qRaw);
    }) || null;
  }

  extractTerminalKeywords(query) {
    const stop = new Set([
      'why', 'what', 'how', 'when', 'where', 'is', 'are', 'was', 'the', 'a', 'an', 'in', 'on', 'at', 'of', 'to', 'for',
      'and', 'or', 'vs', 'with', 'today', 'now', 'moving', 'move', 'price', 'doing', 'path', 'supercycle', 'real'
    ]);
    const rawTokens = (query || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(t => t.length >= 2 && !stop.has(t));
    const expanded = new Set(rawTokens);
    const synonyms = {
      btc: 'bitcoin',
      eth: 'ethereum',
      sol: 'solana',
      nvda: 'nvidia',
      fed: 'federal reserve',
      fomc: 'rate',
      mpc: 'rbi',
      dxy: 'dollar',
      reit: 'real estate'
    };
    for (const t of rawTokens) {
      if (synonyms[t]) expanded.add(synonyms[t]);
    }
    return Array.from(expanded);
  }

  findMatchingArticlesForQuery(query, allArticles) {
    const q = (query || '').toLowerCase().trim();
    if (!q || !Array.isArray(allArticles)) return [];
    const tokens = this.extractTerminalKeywords(q);

    const scored = [];
    for (const a of allArticles) {
      const title = (a.title || '').toLowerCase();
      const sub = (a.subtitle || '').toLowerCase();
      const cat = (a.category || '').toLowerCase();
      const tags = (a.tags || []).join(' ').toLowerCase();
      const haystack = `${title} ${sub} ${cat} ${tags}`;

      if (haystack.includes(q)) {
        scored.push({ a, score: 100 });
        continue;
      }
      if (!tokens.length) continue;
      let hits = 0;
      for (const tok of tokens) {
        if (title.includes(tok)) hits += 3;
        else if (tags.includes(tok) || sub.includes(tok)) hits += 2;
        else if ((a.content || '').toLowerCase().includes(tok)) hits += 1;
      }
      if (hits > 0) scored.push({ a, score: hits });
    }
    return scored.sort((x, y) => y.score - x.score).map(x => x.a).slice(0, 12);
  }

  renderAITerminalView(query = '') {
    const container = document.getElementById('terminalPageContainer');
    if (!container) return;

    if (!this.state.liveTelemetry?.updatedAt && !this.state.liveTelemetryLoading) {
      this.loadLiveDashboardTelemetry(false);
    }

    if (query) this.state.aiTerminalQuery = query;
    const cleanQuery = (this.state.aiTerminalQuery || '').trim();
    const rawMarkets = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    const allArticles = this.getAllArticles();
    const quantSlugs = new Set([
      'stocks-and-equities', 'crypto-and-digital-assets', 'macro-and-banking',
      'indian-markets', 'policy-and-ratecuts', 'ai-and-frontier-tech',
      'energy-and-commodities', 'private-equity-and-vc', 'commercial-real-estate',
      'banking-and-fintech', 'global-trade'
    ]);
    const quantArticles = allArticles.filter(a => quantSlugs.has(a.categorySlug));
    const isGlobalSearch = (this.state.currentRoute || '').startsWith('search');
    const terminalArticles = isGlobalSearch ? allArticles : (quantArticles.length > 0 ? quantArticles : allArticles);

    const matchedAsset = this.findMatchingAssetForQuery(cleanQuery, rawMarkets);
    const matchingArticles = this.findMatchingArticlesForQuery(cleanQuery, terminalArticles);

    const promptChips = [
      "Why is BTC moving today?",
      "NVDA & Semiconductor Capex",
      "RBI MPC & Fed Rate Path",
      "NIFTY 50 & Dalal Street Flows",
      "Spot Gold vs US Dollar (DXY)",
      "Stocks & Crypto Fear & Greed"
    ];

    container.innerHTML = `
      <div class="ai-terminal-hero">
        <div class="ai-terminal-badge">
          <span>TRINITY9 MARKET DESK &bull; LIVE DATA &amp; ARCHIVE</span>
        </div>
        <h1 class="ai-terminal-title">Trinity Market Search &amp; Insights</h1>
        <p class="ai-terminal-subtitle">
          Natural-language quantitative synthesis, live multi-asset telemetry, and verified journal research archive. Ask macro questions or search across verified dispatches and asset tickers.
        </p>

        <!-- Omni Input Command Box -->
        <form id="aiTerminalForm" class="ai-terminal-input-wrap" onsubmit="event.preventDefault(); window.trinityApp.submitAITerminalQuery();">
          <span class="ai-terminal-input-icon">${this.uiIcon('pulse', 15)}</span>
          <input 
            type="text" 
            id="aiTerminalInput" 
            class="ai-terminal-input" 
            placeholder="Ask a macro query, quantitative question, or search by ticker, topic, executive (e.g. 'Why is BTC diverging?', NVDA capex, Pokemon cards, RBI rate cut)..." 
            value="${this.escapeHtml(cleanQuery)}"
            autocomplete="off"
            autofocus
          >
          <button type="submit" class="ai-terminal-submit-btn">Run Analysis &rarr;</button>
        </form>

        <!-- Quick Prompt Suggestion Chips -->
        <div class="ai-terminal-chips-row">
          <span class="ai-chips-label">Quick Inquiries:</span>
          ${promptChips.map(chip => `
            <button type="button" class="ai-prompt-chip" onclick="window.trinityApp.setAITerminalQuery('${chip.replace(/'/g, "\\'")}')">
              ${chip}
            </button>
          `).join('')}
        </div>
      </div>

      <!-- Dynamic Content Body -->
      <div id="aiTerminalBody" class="ai-terminal-content-body">
        ${cleanQuery
        ? this.renderAITerminalResultsHtml(cleanQuery, matchedAsset, matchingArticles)
        : this.renderAITerminalInitialStateHtml(rawMarkets, terminalArticles)}
      </div>
    `;

    // Setup input listeners for instant search or submission
    const input = document.getElementById('aiTerminalInput');
    if (input) {
      input.focus();
      let debounceTimer = null;
      input.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          this.state.aiTerminalQuery = e.target.value;
          this.updateAITerminalResults(e.target.value);
        }, 320);
      });
    }

    // Trigger AI synthesis generation if query active
    if (cleanQuery) {
      this.generateAITerminalSynthesis(cleanQuery, matchedAsset);
    }
  }

  renderAITerminalResultsHtml(query, matchedAsset, matchingArticles) {
    const evidence = this.getSyntheticFactDataInterpretation(query, matchedAsset);

    return `
      <!-- 1. LIVE ASSET TELEMETRY CARD (IF TICKER MATCHED) -->
      ${matchedAsset ? `
        <div class="ai-live-asset-card">
          <div class="ai-asset-left">
            <div class="screener-asset-icon" style="width: 44px; height: 44px; font-size: 0.95rem;">${matchedAsset.symbol.slice(0, 3)}</div>
            <div>
              <div class="ai-asset-sym">${matchedAsset.symbol}</div>
              <div class="ai-asset-name">${matchedAsset.name || matchedAsset.symbol} &bull; <span style="color: var(--text-secondary);">${matchedAsset.category}</span></div>
            </div>
          </div>
          <div class="ai-asset-center">
            <div class="ai-asset-price">${matchedAsset.value}</div>
            ${this.renderTrendBadge(matchedAsset.change, matchedAsset.positive)}
          </div>
          <div class="ai-asset-actions">
            <button class="btn-ai-asset-action explain" onclick="window.trinityApp.openExplainMove('${matchedAsset.symbol}')">
              <span>${this.uiIcon('pulse', 13)}</span>
              <span>Explain This Move</span>
            </button>
            <a href="#/charts" class="btn-ai-asset-action chart" onclick="event.preventDefault(); window.trinityApp.selectAssetAndGoToCharts('${matchedAsset.symbol}');">
              <span>${this.uiIcon('stocks', 13)}</span>
              <span>Open Pro Candlestick &rarr;</span>
            </a>
          </div>
        </div>
      ` : ''}

      <!-- 2. AI QUANTITATIVE SYNTHESIS PANEL -->
      <div class="ai-synthesis-card">
        <div class="ai-synthesis-head">
          <div class="ai-synthesis-title-wrap">
            <span>TRINITY9 MARKET DESK ANALYSIS</span>
          </div>
          <div class="ai-synthesis-status-badge">
            <span style="width: 6px; height: 6px; border-radius: 50%; background: var(--brand-accent); display: inline-block;"></span>
            <span>LIVE DATA &bull; INFORMATIONAL</span>
          </div>
        </div>
        <div class="ai-synthesis-body" id="aiSynthesisContent">
          <div style="color: var(--text-muted); font-size: 0.88rem; display: flex; align-items: center; gap: 0.5rem; padding: 1rem 0;">
            <span style="display: inline-block; width: 14px; height: 14px; border: 2px solid var(--text-primary); border-top-color: transparent; border-radius: 50%; animation: spin 0.8s linear infinite;"></span>
            <span>Synthesizing real-time telemetry, institutional order flow, and verified journal dispatches...</span>
          </div>
        </div>
      </div>

      <!-- 3. THREE-LAYER INSTITUTIONAL EVIDENCE (FACT vs DATA vs INTERPRETATION) -->
      <div class="ai-evidence-section">
        <div class="ai-section-title">
          <span>FACT, DATA &amp; MARKET CONTEXT</span>
        </div>
        <div class="ai-evidence-grid">
          <div class="evidence-block fact-block">
            <div class="evidence-block-head">
              <span class="evidence-badge fact">FACT</span>
              <span class="evidence-head-title">Verified Filings &amp; Events</span>
            </div>
            <div class="evidence-block-body">${evidence.fact}</div>
          </div>

          <div class="evidence-block data-block">
            <div class="evidence-block-head">
              <span class="evidence-badge data">DATA</span>
              <span class="evidence-head-title">Telemetry &amp; Capital Flows</span>
            </div>
            <div class="evidence-block-body">${evidence.data}</div>
          </div>

          <div class="evidence-block interpretation-block">
            <div class="evidence-block-head">
              <span class="evidence-badge interpretation">INTERPRETATION</span>
              <span class="evidence-head-title">Desk Valuation Thesis</span>
            </div>
            <div class="evidence-block-body">${evidence.interpretation}</div>
          </div>
        </div>
      </div>

      <!-- 4. VERIFIED SUPPORTING DISPATCHES (SEARCH ARCHIVE RESULTS) -->
      <div class="ai-archive-section">
        <div class="ai-section-title" style="justify-content: space-between;">
          <div style="display: flex; align-items: center; gap: 0.45rem;">
            <span>SUPPORTING TRINITY9 DISPATCHES (${matchingArticles.length} MATCHES)</span>
          </div>
          <span style="font-family: var(--font-mono); font-size: 0.7rem; color: var(--text-muted);">Archive Query: "${this.escapeHtml(query)}"</span>
        </div>

        ${matchingArticles.length === 0 ? `
          <div style="background: var(--bg-card); border: 1px dashed var(--border-subtle); border-radius: 8px; padding: 2.5rem; text-align: center; color: var(--text-muted);">
            <p style="margin: 0 0 0.5rem; font-size: 0.95rem;">No exact editorial stories matched "${this.escapeHtml(query)}".</p>
            <p style="margin: 0; font-size: 0.82rem; color: var(--text-secondary);">Try broader queries like "Bitcoin", "Private Equity", "Rate cuts", "Semiconductors", or click one of the suggested prompts above.</p>
          </div>
        ` : `
          <div class="ai-archive-grid">
            ${matchingArticles.map(story => `
              <article class="story-card" style="border: 1px solid var(--border-subtle); border-radius: 6px; overflow: hidden; background: var(--bg-card);">
                <a href="#/article/${story.slug || story.id}" class="story-media" style="aspect-ratio: 16/9; display: block; overflow: hidden;">
                  <img src="${story.image}" alt="${this.escapeHtml(story.title)}" loading="lazy" style="width: 100%; height: 100%; object-fit: cover;">
                </a>
                <div class="story-content" style="padding: 1rem 1.15rem;">
                  <div class="story-meta" style="font-size: 0.72rem; color: var(--text-muted); margin-bottom: 0.4rem;">
                    <span style="color: var(--brand-accent); font-weight: 700;">${story.category}</span> &bull; <span>${story.readTime || '4 min'}</span>
                  </div>
                  <h3 class="story-title" style="font-size: 1rem; line-height: 1.35; margin: 0 0 0.45rem;">
                    <a href="#/article/${story.slug || story.id}" style="color: var(--text-primary); text-decoration: none;">${story.title}</a>
                  </h3>
                  <p class="story-excerpt" style="font-size: 0.8rem; line-height: 1.45; color: var(--text-secondary); margin: 0;">${story.subtitle || ''}</p>
                </div>
              </article>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  renderAITerminalInitialStateHtml(rawMarkets, allArticles) {
    const featuredDispatches = allArticles.slice(0, 6);
    const topMovers = rawMarkets.slice(0, 6);

    return `
      <!-- Curated Intelligence Starters -->
      <div style="margin-bottom: 1.25rem;">
        <div class="ai-section-title">
          <span>${this.uiIcon('pulse', 14)}</span>
          <span>CURATED INSTITUTIONAL INTELLIGENCE TOPICS</span>
        </div>
        <div class="ai-starter-grid">
          <div class="ai-starter-card" onclick="window.trinityApp.setAITerminalQuery('NVDA and Sovereign AI Infrastructure Supercycle')">
            <div class="ai-starter-card-top">
              <div class="ai-starter-tag">AI &bull; Infrastructure</div>
              <h3 class="ai-starter-headline">The $100B Sovereign Compute Boom &amp; High-Density Grid Monopolies</h3>
            </div>
            <div class="ai-starter-action">Analyze Setup &amp; View Dispatches &rarr;</div>
          </div>

          <div class="ai-starter-card" onclick="window.trinityApp.setAITerminalQuery('Federal Reserve FOMC and RBI MPC Rate Cut Probability')">
            <div class="ai-starter-card-top">
              <div class="ai-starter-tag">Macro &bull; Rate Cuts</div>
              <h3 class="ai-starter-headline">Global Monetary Easing: RBI 68% Cut Probability &amp; 10Y Yield Trajectory</h3>
            </div>
            <div class="ai-starter-action">Analyze Setup &amp; View Dispatches &rarr;</div>
          </div>

          <div class="ai-starter-card" onclick="window.trinityApp.setAITerminalQuery('Spot Gold vs US Dollar (DXY)')">
            <div class="ai-starter-card-top">
              <div class="ai-starter-tag">Commodities &bull; Hard Assets</div>
              <h3 class="ai-starter-headline">Spot Gold vs US Dollar (DXY) &amp; Global Capital Rotation</h3>
            </div>
            <div class="ai-starter-action">Analyze Live Gold &amp; FX Telemetry &rarr;</div>
          </div>
        </div>
      </div>

      <!-- Live Telemetry Radar -->
      <div style="margin-bottom: 2.25rem;">
        <div class="ai-section-title">
          <span>ACTIVE TELEMETRY FEEDS (CLICK TO QUERY)</span>
        </div>
        <div style="display: flex; gap: 0.75rem; flex-wrap: wrap;">
          ${topMovers.map(m => `
            <button 
              type="button" 
              onclick="window.trinityApp.setAITerminalQuery('${m.symbol}')"
              style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 6px; padding: 0.65rem 0.95rem; display: flex; align-items: center; gap: 0.65rem; cursor: pointer; transition: all var(--transition-fast);"
              onmouseover="this.style.borderColor='var(--border-strong)'"
              onmouseout="this.style.borderColor='var(--border-subtle)'"
            >
              <span style="font-family: var(--font-mono); font-weight: 800; font-size: 0.85rem; color: var(--text-primary);">${m.symbol}</span>
              <span style="font-family: var(--font-mono); font-size: 0.82rem; color: var(--text-secondary);">${m.value}</span>
              ${this.renderTrendBadge(m.change, m.positive)}
            </button>
          `).join('')}
        </div>
      </div>

      <!-- Latest Journal Archive Dispatches -->
      <div class="ai-archive-section">
        <div class="ai-section-title">
          <span>${this.uiIcon('doc', 14)}</span>
          <span>RECENT EXECUTIVE DISPATCHES FROM TODAY'S EDITION</span>
        </div>
        <div class="ai-archive-grid">
          ${featuredDispatches.map(story => `
            <article class="story-card" style="border: 1px solid var(--border-subtle); border-radius: 6px; overflow: hidden; background: var(--bg-card);">
              <a href="#/article/${story.slug || story.id}" class="story-media" style="aspect-ratio: 16/9; display: block; overflow: hidden;">
                <img src="${story.image}" alt="${this.escapeHtml(story.title)}" loading="lazy" style="width: 100%; height: 100%; object-fit: cover;">
              </a>
              <div class="story-content" style="padding: 1rem 1.15rem;">
                <div class="story-meta" style="font-size: 0.72rem; color: var(--text-muted); margin-bottom: 0.4rem;">
                  <span style="color: var(--brand-accent); font-weight: 700;">${story.category}</span> &bull; <span>${story.readTime || '4 min'}</span>
                </div>
                <h3 class="story-title" style="font-size: 1rem; line-height: 1.35; margin: 0 0 0.45rem;">
                  <a href="#/article/${story.slug || story.id}" style="color: var(--text-primary); text-decoration: none;">${story.title}</a>
                </h3>
                <p class="story-excerpt" style="font-size: 0.8rem; line-height: 1.45; color: var(--text-secondary); margin: 0;">${story.subtitle || ''}</p>
              </div>
            </article>
          `).join('')}
        </div>
      </div>
    `;
  }

  async generateAITerminalSynthesis(query, matchedAsset) {
    const el = document.getElementById('aiSynthesisContent');
    if (!el) return;

    // Use AI Copilot service if available, else synthetic institutional response
    try {
      const rawMarkets = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
      let responseText = '';

      if (this.aiCopilotService && this.aiCopilotService.getApiKey()) {
        responseText = await this.aiCopilotService.ask(query, rawMarkets);
      } else {
        responseText = this.generateSyntheticQuantitativeResponse(query, matchedAsset, rawMarkets);
      }

      // Convert simple markdown headings and bullets to HTML
      const formattedHtml = this.formatMarkdownToHtml(responseText);
      el.innerHTML = formattedHtml;
    } catch (err) {
      console.warn('Synthesis error:', err);
      el.innerHTML = this.formatMarkdownToHtml(this.generateSyntheticQuantitativeResponse(query, matchedAsset, []));
    }
  }

  generateSyntheticQuantitativeResponse(query, matchedAsset, rawMarkets) {
    const q = (query || '').toLowerCase();
    const lt = this.state.liveTelemetry || {};
    const macro = lt.macro || {};
    const nse = lt.nseFlows || {};
    const cBanks = lt.centralBanks || [];
    const etfs = lt.etfs || [];
    const matchedArticles = this.findMatchingArticlesForQuery(query, this.getAllArticles()).slice(0, 3);
    const headlinesList = matchedArticles.length > 0
      ? matchedArticles.map(a => `- **${a.category}** (${a.date || 'Recent'}): ${a.title}`).join('\n')
      : `- No exact headline matched "${query}" — telemetry below reflects live verified TRINITY9 market feeds.`;

    // Live Crypto / BTC analysis using real live-telemetry.json + CoinGecko/Yahoo data
    if (/\b(btc|bitcoin|crypto|eth|ethereum|sol|solana)\b/i.test(q) || (matchedAsset && matchedAsset.category === 'Crypto')) {
      const m = matchedAsset || rawMarkets.find(x => x.symbol === 'BTC');
      const ibit = etfs.find(e => e.ticker === 'IBIT');
      const fbtc = etfs.find(e => e.ticker === 'FBTC');
      const cg = lt.cryptoGlobal || {};
      const cfg = lt.cryptoFearGreed;
      const oiKpi = (lt.kpis || []).find(k => k.id === 'derivatives-oi');

      return `### TRINITY9 Live Crypto Desk: ${m ? `${m.name || m.symbol} (${m.symbol})` : 'Bitcoin & Digital Assets'}

**Live Spot & Global Market Telemetry**:
- **Live Price & 24h Change**: **${m?.value || (lt._meta?.btcPrice ? '$' + Math.round(lt._meta.btcPrice).toLocaleString('en-US') : '--')}** (${m?.change || '--'} 24h${m?.low24h && m.low24h !== '--' ? ` • Range: ${m.low24h} – ${m.high24h}` : ''})
- **Total Crypto Market Cap**: **${cg.totalMarketCap || '--'}** (${cg.marketCapChange24h != null ? `${cg.marketCapChange24h >= 0 ? '+' : ''}${cg.marketCapChange24h}%` : '--'} 24h) &bull; **24h Volume**: **${cg.totalVolume24h || '--'}** &bull; **BTC Dominance**: **${cg.btcDominance || '--'}**
- **Crypto Fear & Greed Index**: **${cfg ? `${cfg.score} / 100 (${cfg.rating})` : '--'}** &bull; **Derivatives Open Interest**: **${oiKpi?.value || '--'}**
- **Spot ETF Session Flows**: ${ibit ? `IBIT **${ibit.priceFormatted}** (${ibit.changeFormatted}, Est. Flow **${ibit.dollarFlowProxyFormatted}**)` : 'IBIT --'} &bull; ${fbtc ? `FBTC **${fbtc.priceFormatted}** (${fbtc.changeFormatted}, Est. Flow **${fbtc.dollarFlowProxyFormatted}**)` : 'FBTC --'}
- **Macro Backdrop**: US Dollar Index (DXY) at **${macro.dxy?.price ?? '--'}** (${macro.dxy ? `${macro.dxy.chgPct >= 0 ? '+' : ''}${macro.dxy.chgPct}%` : '--'}) &bull; US 10Y Yield: **${macro.us10y != null ? macro.us10y.toFixed(2) + '%' : '--'}**

**Related TRINITY9 Dispatches**:
${headlinesList}

*Live public feed synthesis — informational only, not financial or investment advice.*`;
    }

    // Live Fed / RBI / Rate Cut analysis from FRED, RBI & BoE feeds
    if (/\b(rbi|fed|fomc|mpc|rate|rates|yield|bond|ecb|boe|inflation|cpi)\b/i.test(q) && cBanks.length > 0) {
      const bankBullets = cBanks.map(cb =>
        `- **${cb.centralBank}**: **${cb.currentRate}** (${cb.policyStance}) &bull; ${cb.inflationRate} &bull; ${cb.growthOutlook}`
      ).join('\n');

      return `### TRINITY9 Central Bank & Rates Monitor

**Live Official Policy & Yield Telemetry**:
${bankBullets}
- **Sovereign Yields**: US 10Y **${macro.us10y != null ? macro.us10y.toFixed(2) + '%' : '--'}** &bull; US 3M **${macro.us3m != null ? macro.us3m.toFixed(2) + '%' : '--'}** &bull; India 10Y **${macro.india10y != null ? macro.india10y.toFixed(2) + '%' : '--'}** (Spread: **${macro.spreadBps != null ? '+' + macro.spreadBps + ' bps' : '--'}**)
- **FX & Safe Havens**: USD/INR **₹${macro.usdInr ?? '--'}** &bull; Gold **$${macro.gold?.price?.toLocaleString() ?? '--'}** &bull; Brent **$${macro.brent?.price?.toFixed(2) ?? '--'}** &bull; WTI **$${macro.oil?.price?.toFixed(2) ?? '--'}**

**Related TRINITY9 Dispatches**:
${headlinesList}

*Sourced from Federal Reserve FRED, RBI, ECB, BoE & World Bank — informational only.*`;
    }

    // Live India / NIFTY / FII-DII or Gold / DXY macro analysis
    if (/\b(nifty|sensex|dalal|india|fii|dii)\b/i.test(q)) {
      const niftyIdx = (lt.worldIndices || []).find(i => i.symbol === '^NSEI');
      const sensexIdx = (lt.worldIndices || []).find(i => i.symbol === '^BSESN');
      const inda = etfs.find(e => e.ticker === 'INDA');
      const bees = etfs.find(e => e.ticker === 'NIFTYBEES');
      return `### TRINITY9 India Markets & Institutional Flow Pulse

**Live Benchmark & NSE Flow Telemetry**:
- **NIFTY 50**: **${niftyIdx?.priceFormatted || '--'}** (${niftyIdx?.changeFormatted || '--'}) &bull; **BSE SENSEX**: **${sensexIdx?.priceFormatted || '--'}** (${sensexIdx?.changeFormatted || '--'})
- **Dalal St Cash Flows (${nse.asOfDate || 'Latest'})**: DII Net **${nse.diiNetFormatted || '--'}** &bull; FII/FPI Net **${nse.fiiNetFormatted || '--'}**
- **India ETFs & Currency**: ${bees ? `NIFTYBEES **${bees.priceFormatted}** (${bees.changeFormatted})` : ''} &bull; ${inda ? `MSCI India INDA **${inda.priceFormatted}** (${inda.changeFormatted})` : ''} &bull; **USD/INR**: **₹${macro.usdInr ?? '--'}**

**Related TRINITY9 Dispatches**:
${headlinesList}

*Sourced from NSE India & Yahoo Finance — informational only, not investment advice.*`;
    }

    if (/\b(gold|xau|dollar|dxy|oil|fear|greed)\b/i.test(q) && !matchedAsset?.symbol?.includes('BTC')) {
      const sfg = lt.stockFearGreed;
      const cfg = lt.cryptoFearGreed;
      const topFlow = (lt.moneyFlows || [])[0];
      const lagFlow = (lt.moneyFlows || []).slice(-1)[0];
      return `### TRINITY9 Macro, Gold & Sentiment Telemetry

**Live Cross-Asset Snapshot**:
- **Spot Gold (GC=F)**: **$${macro.gold?.price?.toLocaleString() ?? '--'}/oz** (${macro.gold ? `${macro.gold.chgPct >= 0 ? '+' : ''}${macro.gold.chgPct}%` : '--'}) &bull; **US Dollar Index (DXY)**: **${macro.dxy?.price ?? '--'}** (${macro.dxy ? `${macro.dxy.chgPct >= 0 ? '+' : ''}${macro.dxy.chgPct}%` : '--'})
- **Crude Oil**: Brent **$${macro.brent?.price?.toFixed(2) ?? '--'}/bbl** (${macro.brent ? `${macro.brent.chgPct >= 0 ? '+' : ''}${macro.brent.chgPct}%` : '--'}) &bull; WTI **$${macro.oil?.price?.toFixed(2) ?? '--'}/bbl** (${macro.oil ? `${macro.oil.chgPct >= 0 ? '+' : ''}${macro.oil.chgPct}%` : '--'}) &bull; **VIX**: **${macro.vix?.formatted || '--'}**
- **Fear & Greed Gauges**: Stocks **${sfg ? `${sfg.score}/100 (${sfg.rating})` : '--'}** &bull; Crypto **${cfg ? `${cfg.score}/100 (${cfg.rating})` : '--'}**
${topFlow ? `- **Capital Flow Leaders**: Top Inflow **${topFlow.bucket} (${topFlow.changeFormatted})** | Biggest Outflow **${lagFlow?.bucket} (${lagFlow?.changeFormatted})**` : ''}

**Related TRINITY9 Dispatches**:
${headlinesList}

*Live public feed synthesis — informational only, not financial advice.*`;
    }

    if (matchedAsset) {
      const m = matchedAsset;
      const trendLabel = m.positive ? 'positive momentum' : 'pullback / consolidation';
      return `### TRINITY9 Live Asset Brief: ${m.name || m.symbol} (${m.symbol})

**Live Quote Telemetry (${m.dataSource || 'Market Feed'})**:
- **Current Price & 24h Move**: **${m.value}** (**${m.change || '0.00%'}** over 24h${m.change7d ? `, **${m.change7d}** over 7d` : ''}), showing ${trendLabel}.
- **24h Range & Liquidity**: Low **${m.low24h || '--'}** / High **${m.high24h || '--'}** &bull; 24h Volume: **${m.volume || '--'}** &bull; Market Cap: **${m.marketCap || '--'}**.
${m.ath && m.ath !== '--' ? `- **All-Time High**: **${m.ath}** (${m.circulating || m.category}).` : ''}

**Related TRINITY9 Dispatches**:
${headlinesList}

*Informational market summary only — not investment or financial advice.*`;
    }

    return `### TRINITY9 Research & Archive Brief: "${query}"

**Matching Dispatches (${matchedArticles.length} found)**:
${headlinesList}

${lt.flowNarrative ? `**Today's Global Market Context**: ${lt.flowNarrative}\n` : ''}
*Informational summary from live TRINITY9 archive & market feeds — not financial or legal advice.*`;
  }

  getSyntheticFactDataInterpretation(query, matchedAsset) {
    const lt = this.state.liveTelemetry || {};
    const matchedArticles = this.findMatchingArticlesForQuery(query, this.getAllArticles());

    if (matchedAsset) {
      return {
        fact: `${matchedAsset.name || matchedAsset.symbol} (${matchedAsset.symbol}) is trading at ${matchedAsset.value} (${matchedAsset.change || '0.00%'} 24h) via ${matchedAsset.dataSource || 'live feed'}.`,
        data: `24h Range: ${matchedAsset.low24h || '--'} – ${matchedAsset.high24h || '--'} | Volume: ${matchedAsset.volume || '--'} | Market Cap: ${matchedAsset.marketCap || '--'}.`,
        interpretation: matchedArticles.length > 0
          ? `${matchedArticles.length} matching TRINITY9 news dispatch(es) found for "${query}". Click Open Pro Candlestick or Explain This Move above for live chart & driver context.`
          : `Live quote telemetry loaded from public market feed. Informational data only — not financial advice.`
      };
    }

    return {
      fact: `Searched TRINITY9's live archive for "${query}" (${matchedArticles.length} matching dispatch${matchedArticles.length === 1 ? '' : 'es'}).`,
      data: matchedArticles[0]
        ? `Top match (${matchedArticles[0].category}): "${matchedArticles[0].title}"`
        : (lt.flowNarrative || `Live market telemetry synced (${lt.updatedAt ? new Date(lt.updatedAt).toLocaleTimeString() : 'Active'}).`),
      interpretation: `Results reflect live TRINITY9 market feeds and editorial archive without fabricated estimates.`
    };
  }

  formatMarkdownToHtml(md) {
    if (!md) return '';
    return md
      .replace(/^### (.*$)/gim, '<h3 style="font-family: var(--font-serif); font-size: 1.25rem; font-weight: 700; color: var(--text-primary); margin: 0 0 1rem;">$1</h3>')
      .replace(/^#### (.*$)/gim, '<h4 style="font-family: var(--font-mono); font-size: 0.85rem; font-weight: 800; color: var(--text-primary); letter-spacing: 0.04em; margin: 1rem 0 0.5rem; text-transform: uppercase;">$1</h4>')
      .replace(/\*\*(.*?)\*\*/gim, '<strong style="color: var(--text-primary); font-weight: 700;">$1</strong>')
      .replace(/\*(.*?)\*/gim, '<em>$1</em>')
      .replace(/^- (.*$)/gim, '<li style="margin-bottom: 0.35rem; line-height: 1.5;">$1</li>')
      .replace(/\n\n/gim, '</p><p style="margin: 0 0 0.85rem; line-height: 1.6;">')
      .replace(/(<li>.*<\/li>)/gims, '<ul style="padding-left: 1.25rem; margin: 0 0 1rem; color: var(--text-secondary);">$1</ul>');
  }

  /* ==================== PAGE VIEW 14: Dedicated The Block-Style Data Dashboard ==================== */

  /* ==================== PAGE VIEW 14: Dedicated The Block-Style Data Dashboard ==================== */
  startTelemetryAutoRefresh() {
    if (this.telemetryInterval) return;
    this.telemetryInterval = setInterval(() => {
      const viewEl = document.getElementById('viewData');
      if (viewEl && !viewEl.classList.contains('hidden')) {
        this.loadLiveDashboardTelemetry(false);
      } else {
        this.stopTelemetryAutoRefresh();
      }
    }, 300000);
  }

  stopTelemetryAutoRefresh() {
    if (this.telemetryInterval) {
      clearInterval(this.telemetryInterval);
      this.telemetryInterval = null;
    }
  }

  async loadLiveDashboardTelemetry(force = false) {
    if (this.state.liveTelemetryLoading) return;
    this.state.liveTelemetryLoading = true;
    this._lastPulseFetchAttemptAt = Date.now();
    try {
      let data = null;
      if (this.marketService?.fetchFromTrinityTelemetry) {
        data = await this.marketService.fetchFromTrinityTelemetry(force);
      }
      if (!data || data.error) {
        try {
          const res = await fetch(`/api/telemetry${force ? '?force=1' : ''}`, force ? { cache: 'no-store' } : undefined);
          if (res.ok) data = await res.json();
        } catch { }
      }

      if (!data || data.error) {
        try {
          const staticRes = await fetch('data/live-telemetry.json');
          if (staticRes.ok) data = await staticRes.json();
        } catch { }
      }

      if (data && !data.error) {
        this.state.liveTelemetry = data;
        this.marketService?.applyTelemetryData?.(data);
      }
    } catch (err) {
      console.warn('[TRINITY TELEMETRY]', err);
    } finally {
      this.state.liveTelemetryLoading = false;
      const viewEl = document.getElementById('viewData');
      if (viewEl && !viewEl.classList.contains('hidden')) {
        this.renderDataDashboardView(true);
      }
      const wealthEl = document.getElementById('viewWealth');
      if (wealthEl && !wealthEl.classList.contains('hidden')) {
        this.renderWealthView(true);
      }
      const termEl = document.getElementById('viewTerminal');
      if (termEl && !termEl.classList.contains('hidden') && this.state.aiTerminalQuery) {
        this.updateAITerminalResults(this.state.aiTerminalQuery);
      }
      const briefEl = document.getElementById('viewBriefing');
      if (briefEl && !briefEl.classList.contains('hidden')) {
        this.renderBriefingView(true);
      }
      this.renderRailMarketsPulse();
      this.renderMarketSnapshot();
      this.renderMacroRadar();
    }
  }

  mapAssetToResearchSymbol(asset) {
    const raw = String(asset?.symbol || 'BTC-USD').trim().toUpperCase();
    if (raw === 'SENSEX' || raw === 'BSESN') return '^BSESN';
    if (raw === 'NIFTY50' || raw === 'NIFTY') return '^NSEI';
    if (raw === 'GOLD') return 'GC=F';
    if (raw === 'BRENT') return 'BZ=F';
    if (raw === 'WTI' || raw === 'CL=F') return 'CL=F';
    if (asset?.category === 'Crypto' && !raw.includes('-')) {
      return `${raw}-USD`;
    }
    if (asset?.category === 'India' && !raw.startsWith('^') && !raw.endsWith('.NS') && !raw.endsWith('.BO')) {
      return `${raw}.NS`;
    }
    return raw;
  }

  selectMarketsChartSymbol(symbol) {
    if (!symbol) return;
    this.state.terminalActiveSymbol = symbol;
    this.renderMarketsView();
    const studio = document.getElementById('proChartStudioBox');
    if (studio && typeof studio.scrollIntoView === 'function') {
      studio.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  renderQuantView(initialSymbol = '') {
    const container = document.getElementById('quantPageContainer');
    if (!container) return;
    renderQuantLabView(container, this.state, {
      initialSymbol,
      showToast: (msg) => this.showToast?.(msg)
    });
  }

  renderWealthView(skipFetch = false) {
    const container = document.getElementById('wealthPageContainer');
    if (!container) return;
    const data = this.state.liveTelemetry;
    const isStale = !data?.updatedAt || !data?.wealthBenchmarks?.history || (Date.now() - new Date(data.updatedAt).getTime() > 300_000);
    if (!skipFetch && (!data || isStale)) {
      this.loadLiveDashboardTelemetry(false);
    }
    renderWealthAndMorningView(container, data || {}, {
      showToast: (msg) => this.showToast?.(msg)
    });
  }

  renderDataDashboardView(skipFetch = false) {
    const container = document.getElementById('dataPageContainer');
    if (!container) return;

    this.startTelemetryAutoRefresh();
    const data = this.state.liveTelemetry;
    const missingDataTables = !data?.defiFlows || !Array.isArray(data?.etfs) || !data.etfs.length || !Array.isArray(data?.moneyFlows) || !data.moneyFlows.length;
    const isStale = !data?.updatedAt || missingDataTables || (Date.now() - new Date(data.updatedAt).getTime() > 300_000);
    if (!skipFetch && (!data || isStale)) {
      this.loadLiveDashboardTelemetry(false);
    }

    const etfs = data?.etfs || [];
    const macro = data?.macro || {};
    const nse = data?.nseFlows || {};
    const centralBanks = data?.centralBanks || [];
    const stockFG = data?.stockFearGreed || null;
    const cryptoFG = data?.cryptoFearGreed || null;
    const worldEq = data?.worldEquities || {};
    const cryptoGlob = data?.cryptoGlobal || {};
    const worldIndices = data?.worldIndices || [];
    const moneyFlows = data?.moneyFlows || [];
    const flowNarrative = data?.flowNarrative || '';
    const m2Kpi = (data?.kpis || []).find(k => k.id === 'liquidity-index');
    const syncedAt = data?.updatedAt
      ? new Date(data.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : 'Syncing...';

    const fgColor = (score) => {
      if (score == null) return '#64748b';
      if (score <= 25) return 'var(--mkt-down)';
      if (score <= 45) return '#d97706';
      if (score <= 55) return '#ca8a04';
      return 'var(--mkt-up)';
    };

    const maxAbsFlow = moneyFlows.length ? Math.max(...moneyFlows.map(f => Math.abs(f.changePct || 0)), 1) : 1;

    const loadingStateHtml = !data ? `
      <div style="padding: 2rem; text-align: center; font-family: var(--font-mono); font-size: 0.85rem; color: var(--text-muted); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--bg-card); margin-bottom: 2rem;">
        Syncing live global equity, crypto, sentiment &amp; money flow telemetry...
      </div>
    ` : '';

    container.innerHTML = `
      <div class="section-head data-view-head">
        <div>
          <div class="header-edition-tag">WORLD MARKETS &bull; LIVE FLOWS</div>
          <h1 class="section-title">World Money Flow &amp; Market Pulse</h1>
          <p class="section-subtitle">Where money is moving across global stocks, crypto, gold &amp; India today.</p>
        </div>
        <div class="data-head-status-row">
          <span class="data-live-pill">
            <span class="data-live-dot"></span>
            <span>LIVE &middot; ${syncedAt}</span>
          </span>
          <button type="button" class="data-refresh-btn" onclick="window.trinityApp.loadLiveDashboardTelemetry(true)">
            ${this.state.liveTelemetryLoading ? 'Syncing&hellip;' : '&#8635; Refresh'}
          </button>
        </div>
      </div>

      ${loadingStateHtml}

      <!-- 1. Top World Pulse Strip: Full Market Caps + Dual Fear & Greed + Liquidity -->
      <div class="market-pulse-barometer" style="margin-bottom: 2rem;">
        <div class="market-pulse-grid">
          <div class="pulse-kpi-card">
            <div class="pulse-kpi-top">
              <span class="pulse-kpi-label">Global Stocks Cap</span>
              ${worldEq.globalIndexChgPct != null ? this.renderTrendBadge(`${worldEq.globalIndexChgPct >= 0 ? '+' : ''}${worldEq.globalIndexChgPct}%`, worldEq.globalIndexChgPct >= 0) : ''}
            </div>
            <div class="pulse-kpi-value">${worldEq.globalCapFormatted || '--'}</div>
            <div class="pulse-kpi-subtext">US ${worldEq.usCapFormatted || '--'} · India ${worldEq.indiaCapFormatted || '--'}</div>
          </div>

          <div class="pulse-kpi-card">
            <div class="pulse-kpi-top">
              <span class="pulse-kpi-label">Stocks Fear &amp; Greed</span>
              ${stockFG ? this.renderTrendBadge(stockFG.deltaFormatted, stockFG.delta >= 0) : ''}
            </div>
            <div class="pulse-kpi-value" style="color: ${fgColor(stockFG?.score)};">${stockFG ? `${stockFG.score} / 100` : '--'}</div>
            <div style="height: 5px; width: 100%; background: var(--bg-tertiary); border-radius: 99px; overflow: hidden; margin: 0.35rem 0;">
              <div style="height: 100%; width: ${stockFG?.score || 0}%; background: ${fgColor(stockFG?.score)};"></div>
            </div>
            <div class="pulse-kpi-subtext">${stockFG ? `${stockFG.rating} · US Equities Mood` : 'Loading...'}</div>
          </div>

          <div class="pulse-kpi-card">
            <div class="pulse-kpi-top">
              <span class="pulse-kpi-label">${this.uiIcon('crypto', 13)} Crypto Full Cap</span>
              ${cryptoGlob.marketCapChange24h != null ? this.renderTrendBadge(`${cryptoGlob.marketCapChange24h >= 0 ? '+' : ''}${cryptoGlob.marketCapChange24h}%`, cryptoGlob.marketCapChange24h >= 0) : ''}
            </div>
            <div class="pulse-kpi-value">${cryptoGlob.totalMarketCap || '--'}</div>
            <div class="pulse-kpi-subtext">24h Vol ${cryptoGlob.totalVolume24h || '--'} · BTC ${cryptoGlob.btcDominance || '--'}</div>
          </div>

          <div class="pulse-kpi-card">
            <div class="pulse-kpi-top">
              <span class="pulse-kpi-label">Crypto Fear &amp; Greed</span>
              ${cryptoFG ? this.renderTrendBadge(cryptoFG.deltaFormatted, cryptoFG.delta >= 0) : ''}
            </div>
            <div class="pulse-kpi-value" style="color: ${fgColor(cryptoFG?.score)};">${cryptoFG ? `${cryptoFG.score} / 100` : '--'}</div>
            <div style="height: 5px; width: 100%; background: var(--bg-tertiary); border-radius: 99px; overflow: hidden; margin: 0.35rem 0;">
              <div style="height: 100%; width: ${cryptoFG?.score || 0}%; background: ${fgColor(cryptoFG?.score)};"></div>
            </div>
            <div class="pulse-kpi-subtext">${cryptoFG ? `${cryptoFG.rating} · Digital Assets Mood` : 'Loading...'}</div>
          </div>

          <div class="pulse-kpi-card">
            <div class="pulse-kpi-top">
              <span class="pulse-kpi-label">${this.uiIcon('globe', 13)} US M2 &amp; Dollar</span>
              ${m2Kpi?.change ? this.renderTrendBadge(m2Kpi.change, m2Kpi.positive) : ''}
            </div>
            <div class="pulse-kpi-value">${m2Kpi?.value || '--'}</div>
            <div class="pulse-kpi-subtext">DXY ${macro.dxy ? `${macro.dxy.price} (${macro.dxy.chgPct >= 0 ? '+' : ''}${macro.dxy.chgPct}%)` : '--'} · Gold ${macro.gold ? `$${macro.gold.price.toLocaleString()}` : '--'}</div>
          </div>
        </div>
      </div>

      <!-- 2. Plain-English Global Money Story + Where World Money Is Flowing -->
      <div class="dl-panel">
        <div class="dl-panel-head">
          <div>
            <div class="dl-panel-kicker">CROSS-ASSET ROTATION &bull; 24H</div>
            <h2 class="dl-panel-title">Where Is The World's Money Flowing Right Now?</h2>
            <p class="dl-panel-sub">
              ${flowNarrative || 'Tracking live capital rotation across global equities, emerging markets, bonds, gold, and digital assets.'}
            </p>
          </div>
          <span class="dl-panel-tag">SORTED BY 24H ROTATION</span>
        </div>

        <div class="money-flows-grid">
          ${moneyFlows.map(flow => {
      const barWidth = Math.max(8, Math.round((Math.abs(flow.changePct || 0) / maxAbsFlow) * 100));
      const color = flow.positive ? 'var(--mkt-up)' : 'var(--mkt-down)';
      return `
              <div class="dl-tile" style="padding: 0.95rem 1rem; display: flex; flex-direction: column; gap: 0.5rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;">
                  <span style="font-weight: 700; font-size: 0.88rem; color: var(--text-primary);">${flow.icon ? this.uiIcon(flow.icon, 14) + ' ' : ''}${flow.bucket}</span>
                  <span style="font-family: var(--font-mono); font-size: 0.72rem; font-weight: 700; padding: 0.15rem 0.45rem; border-radius: 4px; color: ${color}; background: ${flow.positive ? 'var(--mkt-up-soft)' : 'var(--mkt-down-soft)'};">
                    ${flow.direction} · ${flow.changeFormatted}
                  </span>
                </div>
                <div style="height: 6px; width: 100%; background: var(--bg-card); border-radius: 99px; overflow: hidden;">
                  <div style="height: 100%; width: ${barWidth}%; background: ${color}; border-radius: 99px;"></div>
                </div>
                <div style="display: flex; justify-content: space-between; font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted);">
                  <span>${flow.proxy}</span>
                  <span>24h Vol: ${flow.volumeFormatted}</span>
                </div>
                <div style="font-size: 0.74rem; color: var(--text-secondary);">${flow.note}</div>
              </div>
            `;
    }).join('')}
        </div>
      </div>

      <!-- 3. Full World Stock Indices Scorecard -->
      <div class="dl-panel">
        <div class="dl-panel-head">
          <div>
            <div class="dl-panel-kicker">GLOBAL BENCHMARKS &bull; LIVE</div>
            <h3 class="dl-panel-title">Full World Equity Index Pulse</h3>
            <p class="dl-panel-sub">Live benchmark performance across Global, US, India, Europe &amp; Asia-Pacific markets</p>
          </div>
          <span class="dl-panel-tag">GLOBAL BENCHMARKS</span>
        </div>
        <div class="world-indices-grid">
          ${worldIndices.map(idx => {
      const symMap = { '^BSESN': 'SENSEX', '^NSEI': 'NIFTY50', '^GSPC': 'SP500', '^IXIC': 'NASDAQ' };
      const targetSym = symMap[idx.symbol];
      const cardInner = `
              <div style="display: flex; justify-content: space-between; align-items: center; font-family: var(--font-mono); font-size: 0.7rem; color: var(--text-muted); margin-bottom: 0.3rem;">
                <span>${idx.region.toUpperCase()}</span>
                <span style="font-weight: 800; color: ${idx.positive ? 'var(--mkt-up)' : 'var(--mkt-down)'};">${idx.changeFormatted}</span>
              </div>
              <div style="font-weight: 700; font-size: 0.85rem; color: var(--text-primary); margin-bottom: 0.2rem;">${idx.name}</div>
              <div style="font-family: var(--font-mono); font-size: 0.98rem; font-weight: 800; color: var(--text-primary);">${idx.priceFormatted}</div>
              ${idx.dayLowFormatted && idx.dayHighFormatted ? `<div style="font-family: var(--font-mono); font-size: 0.66rem; color: var(--text-muted); margin-top: 0.28rem;">Range: ${idx.dayLowFormatted} – ${idx.dayHighFormatted}</div>` : ''}
            `;
      return targetSym
        ? `<a href="#/ticker/${targetSym}" class="world-index-card" title="Open ${idx.name} telemetry">${cardInner}</a>`
        : `<div class="world-index-card">${cardInner}</div>`;
    }).join('')}
        </div>
      </div>

      <div class="data-dashboard-grid" style="display: grid; grid-template-columns: 2fr 1fr; gap: 1.25rem; margin-bottom: 1.75rem;">
        <!-- 4. ETF Flows Table -->
        <div class="etf-flows-card dl-panel" style="min-width: 0; max-width: 100%; margin-bottom: 0;">
          <div class="dl-panel-head">
            <div>
              <div class="dl-panel-kicker">EXCHANGE VOLUME &bull; ETF DESK</div>
              <h3 class="dl-panel-title">Global &amp; Dalal Street ETF Flows &amp; Volume</h3>
              <p class="dl-panel-sub">Live Exchange Quotes, 24h Dollar Turnover &amp; Signed Dollar Flow Impulse</p>
            </div>
            <span class="dl-panel-tag">TRINITY TELEMETRY DESK</span>
          </div>

          <div class="data-table-responsive" style="overflow-x: auto;">
            <table style="width: 100%; border-collapse: collapse; font-family: var(--font-sans); font-size: 0.85rem;">
              <thead>
                <tr style="border-bottom: 1px solid var(--border-subtle); text-align: left; color: var(--text-muted); font-size: 0.75rem; font-family: var(--font-mono);">
                  <th style="padding: 0.6rem 0.5rem;">TICKER</th>
                  <th style="padding: 0.6rem 0.5rem;">FUND NAME</th>
                  <th style="padding: 0.6rem 0.5rem; text-align: right;">PRICE</th>
                  <th style="padding: 0.6rem 0.5rem; text-align: right;">24H CHG</th>
                  <th style="padding: 0.6rem 0.5rem; text-align: right;">24H TURNOVER</th>
                  <th style="padding: 0.6rem 0.5rem; text-align: right;">EST. DOLLAR FLOW</th>
                </tr>
              </thead>
              <tbody>
                ${etfs.map(etf => `
                  <tr style="border-bottom: 1px solid var(--border-subtle);">
                    <td style="padding: 0.8rem 0.5rem; font-family: var(--font-mono); font-weight: 700; color: var(--text-primary);">
                      <a href="#/terminal" style="text-decoration: none; color: inherit;">${etf.ticker}</a>
                    </td>
                    <td style="padding: 0.8rem 0.5rem; color: var(--text-secondary); font-weight: 500;">${etf.name}</td>
                    <td style="padding: 0.8rem 0.5rem; text-align: right; font-family: var(--font-mono); font-weight: 700;">${etf.priceFormatted}</td>
                    <td style="padding: 0.8rem 0.5rem; text-align: right; font-family: var(--font-mono); font-weight: 700; color: ${etf.positive ? 'var(--mkt-up)' : 'var(--mkt-down)'};">${etf.changeFormatted}</td>
                    <td style="padding: 0.8rem 0.5rem; text-align: right; font-family: var(--font-mono); font-weight: 700;">${etf.turnoverFormatted}</td>
                    <td style="padding: 0.8rem 0.5rem; text-align: right; font-family: var(--font-mono); font-weight: 800; color: ${etf.positive ? 'var(--mkt-up)' : 'var(--mkt-down)'};">
                      ${etf.dollarFlowProxyFormatted}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- 5. Macro Liquidity, Commodities & Dalal Street Flows -->
        <div class="liquidity-metrics-card dl-panel" style="min-width: 0; max-width: 100%; margin-bottom: 0; display: flex; flex-direction: column; gap: 0.9rem;">
          <div class="dl-panel-head" style="margin-bottom: 0;">
            <div>
              <div class="dl-panel-kicker">MACRO &amp; INSTITUTIONAL</div>
              <h3 class="dl-panel-title">Safe Havens, Commodities &amp; Dalal St</h3>
              <p class="dl-panel-sub">Sovereign Bonds, Gold, Oil &amp; Institutional Cash Flows</p>
            </div>
          </div>

          <div style="display: flex; flex-direction: column; gap: 0.72rem;">
            ${(() => {
              const brentPx = macro.brent?.price;
              const wtiPx = macro.oil?.price;
              const usdInr = macro.usdInr;
              const spread = (Number.isFinite(brentPx) && Number.isFinite(wtiPx)) ? (brentPx - wtiPx) : null;
              const brentInr = (Number.isFinite(brentPx) && Number.isFinite(usdInr)) ? Math.round(brentPx * usdInr) : null;
              return `
                <div class="data-commodity-card" onclick="window.trinityApp.navigate('ticker/BRENT')" role="button" tabindex="0" title="Open live Brent &amp; WTI Crude telemetry">
                  <div style="min-width: 0; flex: 1 1 165px;">
                    <div style="font-size: 0.8rem; font-weight: 700; color: var(--text-primary); display: flex; align-items: center; gap: 0.4rem;">
                      <span>Global Crude Oil</span>
                      <span class="data-comm-tag">LIVE 24/7</span>
                    </div>
                    <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.15rem;">
                      WTI: ${macro.oil ? `$${wtiPx.toFixed(2)} (${macro.oil.chgPct >= 0 ? '+' : ''}${macro.oil.chgPct}%)` : '--'}${spread !== null ? ` &bull; Spread: +$${spread.toFixed(2)}` : ''}${brentInr !== null ? ` &bull; ₹${brentInr.toLocaleString('en-IN')}/bbl` : ''}
                    </div>
                  </div>
                  <div style="text-align: right; font-family: var(--font-mono);">
                    <div style="font-size: 0.92rem; font-weight: 800; color: ${macro.brent?.positive ? 'var(--mkt-up)' : 'var(--mkt-down)'};">
                      ${macro.brent ? `Brent $${brentPx.toFixed(2)} (${macro.brent.chgPct >= 0 ? '+' : ''}${macro.brent.chgPct}%)` : (macro.oil ? `$${wtiPx.toFixed(2)}` : '--')}
                    </div>
                  </div>
                </div>
                <div class="data-commodity-card" onclick="window.trinityApp.navigate('ticker/GOLD')" role="button" tabindex="0" title="Open Gold live chart &amp; converter">
                  <div style="min-width: 0; flex: 1 1 150px;">
                    <div style="font-size: 0.8rem; font-weight: 700; color: var(--text-primary);">Gold Spot (COMEX)</div>
                    <div style="font-size: 0.7rem; color: var(--text-muted);">Safe-Haven Bullion &amp; Central Bank Reserve</div>
                  </div>
                  <div style="font-family: var(--font-mono); font-size: 0.92rem; font-weight: 800; color: ${macro.gold?.positive ? 'var(--mkt-up)' : 'var(--mkt-down)'};">${macro.gold ? `$${macro.gold.price.toLocaleString()} (${macro.gold.chgPct >= 0 ? '+' : ''}${macro.gold.chgPct}%)` : '--'}</div>
                </div>
              `;
            })()}

            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.45rem; padding: 0.7rem; background: var(--bg-tertiary); border-radius: var(--radius-sm);">
              <div style="min-width: 0; flex: 1 1 150px;">
                <div style="font-size: 0.8rem; font-weight: 700; color: var(--text-primary);">India 10Y vs US 10Y Spread</div>
                <div style="font-size: 0.7rem; color: var(--text-muted);">IN10Y (${macro.india10y != null ? macro.india10y.toFixed(2) + '%' : '--'}) - US10Y (${macro.us10y != null ? macro.us10y.toFixed(2) + '%' : '--'})</div>
              </div>
              <div style="font-family: var(--font-mono); font-size: 0.92rem; font-weight: 800; color: var(--text-primary);">${macro.spreadBps != null ? (macro.spreadBps >= 0 ? '+' : '') + macro.spreadBps + ' bps' : '--'}</div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.45rem; padding: 0.7rem; background: var(--bg-tertiary); border-radius: var(--radius-sm);">
              <div style="min-width: 0; flex: 1 1 150px;">
                <div style="font-size: 0.8rem; font-weight: 700; color: var(--text-primary);">FII/FPI Cash Net Flow</div>
                <div style="font-size: 0.7rem; color: var(--text-muted);">Session: ${nse.asOfDate || '--'} · Foreign Institutional</div>
              </div>
              <div style="font-family: var(--font-mono); font-size: 0.92rem; font-weight: 800; color: ${(nse.fiiNetCr || 0) >= 0 ? 'var(--mkt-up)' : 'var(--mkt-down)'};">${nse.fiiNetFormatted || '--'}</div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.45rem; padding: 0.7rem; background: var(--bg-tertiary); border-radius: var(--radius-sm);">
              <div style="min-width: 0; flex: 1 1 150px;">
                <div style="font-size: 0.8rem; font-weight: 700; color: var(--text-primary);">DII Cash Net &amp; USD/INR</div>
                <div style="font-size: 0.7rem; color: var(--text-muted);">FX Spot: ₹${macro.usdInr != null ? macro.usdInr.toFixed(2) : '--'}/USD · ${nse.asOfDate || '--'}</div>
              </div>
              <div style="font-family: var(--font-mono); font-size: 0.92rem; font-weight: 800; color: ${(nse.diiNetCr || 0) >= 0 ? 'var(--mkt-up)' : 'var(--mkt-down)'};">${nse.diiNetFormatted || '--'}</div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.45rem; padding: 0.7rem; background: var(--bg-tertiary); border-radius: var(--radius-sm);">
              <div style="min-width: 0; flex: 1 1 150px;">
                <div style="font-size: 0.8rem; font-weight: 700; color: var(--text-primary);">CBOE Volatility Index (VIX)</div>
                <div style="font-size: 0.7rem; color: var(--text-muted);">Stock Market Fear Gauge (30-Day Implied)</div>
              </div>
              <div style="font-family: var(--font-mono); font-size: 0.92rem; font-weight: 800; color: ${macro.vix?.positive ? 'var(--mkt-up)' : 'var(--mkt-down)'};">${macro.vix?.formatted || '--'}</div>
            </div>
          </div>

          <div style="margin-top: auto; padding-top: 0.75rem; border-top: 1px solid var(--border-subtle);">
            <a href="#/terminal" class="btn-scrape-now" style="width: 100%; text-align: center; justify-content: center;">Open Full Terminal Quotes →</a>
          </div>
        </div>
      </div>

      <!-- 5b. On-Chain Capital, Stablecoin Liquidity & Protocol Revenue (DefiLlama) -->
      ${this.renderDefiFlowsSectionHtml(data?.defiFlows)}

      <!-- 6. Global Central Bank Policy Matrix -->
      <div class="dl-panel macro-radar-section">
        <div class="dl-panel-head">
          <div>
            <div class="dl-panel-kicker">POLICY RATES &bull; SOVEREIGN MATRIX</div>
            <h2 class="dl-panel-title">Global Central Bank Policy Matrix</h2>
            <p class="dl-panel-sub">How Interest Rates Drive World Money Flow — Official Policy Rates, Inflation &amp; Real GDP</p>
          </div>
          <span class="dl-panel-tag">G4 CENTRAL BANKS</span>
        </div>
        <div class="rate-cut-cards-grid">
          ${centralBanks.map(cb => {
      const barPct = Number.isFinite(cb.barPct) ? cb.barPct : 50;
      return `
              <div class="rate-cut-card">
                <div class="rate-cut-header">
                  <div>
                    <div class="cb-name">${cb.centralBank}</div>
                    <span class="cb-stance-pill">${cb.policyStance}</span>
                  </div>
                  <div class="cb-rate-huge">${cb.currentRate}</div>
                </div>

                <div class="cb-prob-bar-wrap">
                  <div class="cb-prob-label">
                    <span>${cb.metricLabel || 'Policy Metric'}</span>
                    <span style="font-weight: 800; color: var(--text-primary);">${cb.metricValue || '--'}</span>
                  </div>
                  <div class="cb-prob-bar-bg">
                    <div class="cb-prob-bar-fill" style="width: ${barPct}%;"></div>
                  </div>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; font-family: var(--font-mono); font-size: 0.72rem; padding: 0.4rem 0; border-top: 1px solid var(--border-subtle);">
                  <div><span style="color: var(--text-muted);">Inflation:</span> <span style="font-weight: 700; color: var(--text-primary);">${cb.inflationRate}</span></div>
                  <div><span style="color: var(--text-muted);">Real GDP:</span> <span style="font-weight: 700; color: var(--text-primary);">${cb.growthOutlook}</span></div>
                </div>

                <p class="cb-context">${cb.context}</p>
              </div>
            `;
    }).join('')}
        </div>
      </div>
    `;
    this.bindDefiChartInteractions(container);
  }

  bindDefiChartInteractions(rootEl) {
    if (!rootEl) return;
    const wraps = rootEl.querySelectorAll('.defi-chart-wrap');
    wraps.forEach((wrap) => {
      const svg = wrap.querySelector('.defi-area-svg');
      const tooltip = wrap.querySelector('.defi-chart-tooltip');
      const readoutEl = wrap.querySelector('.defi-readout-val');
      const xLine = wrap.querySelector('.defi-xhair-line');
      const halo = wrap.querySelector('.defi-xhair-halo');
      const dot = wrap.querySelector('.defi-xhair-dot');
      if (!svg || !tooltip || !xLine || !halo || !dot) return;

      let pts = [];
      try { pts = JSON.parse(svg.dataset.points || '[]'); } catch { return; }
      if (!pts.length) return;
      const viewW = Number(svg.dataset.viewW || 620);
      const padL = Number(svg.dataset.padL || 8);
      const plotW = Number(svg.dataset.plotW || 604);
      const firstVal = Number(pts[0].val || 0);
      let pinnedIdx = null;

      const renderPoint = (idx, isPinned) => {
        const pt = pts[Math.max(0, Math.min(pts.length - 1, idx))];
        if (!pt) return;
        const prevPt = idx > 0 ? pts[idx - 1] : null;
        const diffStart = pt.val - firstVal;
        const diffDay = prevPt ? (pt.val - prevPt.val) : 0;
        const pos = diffStart >= 0;
        const deltaStr = `${pos ? '+' : ''}$${diffStart.toFixed(2)}B vs 30D start`;
        const dayStr = prevPt ? ` (${diffDay >= 0 ? '+' : ''}$${diffDay.toFixed(2)}B 1d)` : '';

        xLine.setAttribute('x1', pt.x);
        xLine.setAttribute('x2', pt.x);
        xLine.style.opacity = '1';
        halo.setAttribute('cx', pt.x);
        halo.setAttribute('cy', pt.y);
        halo.style.opacity = '1';
        dot.setAttribute('cx', pt.x);
        dot.setAttribute('cy', pt.y);
        dot.style.opacity = '1';

        const pctX = Math.max(14, Math.min(86, (pt.x / viewW) * 100));
        tooltip.style.left = `${pctX}%`;
        tooltip.classList.remove('hidden');
        tooltip.innerHTML = `
          <div class="defi-tt-date">${this.escapeHtml(pt.label)}${isPinned ? ' · PINNED' : ''}</div>
          <div class="defi-tt-price">$${pt.val.toFixed(2)}B</div>
          <div class="defi-tt-delta" style="color:${pos ? '#10b981' : '#ef4444'};">${deltaStr}${dayStr}</div>
        `;
        if (readoutEl) {
          readoutEl.innerHTML = `<span style="color:var(--text-muted);font-weight:500;">${isPinned ? 'Pinned' : 'Point'}:</span> ${this.escapeHtml(pt.label)} &middot; <strong style="color:var(--text-primary);">$${pt.val.toFixed(2)}B</strong>`;
        }
      };

      const idxFromEvent = (ev) => {
        const rect = svg.getBoundingClientRect();
        if (!rect.width) return pts.length - 1;
        const clientX = ev.touches?.[0]?.clientX ?? ev.clientX;
        const svgX = ((clientX - rect.left) / rect.width) * viewW;
        const ratio = Math.max(0, Math.min(1, (svgX - padL) / plotW));
        return Math.round(ratio * (pts.length - 1));
      };

      svg.addEventListener('click', (ev) => {
        const idx = idxFromEvent(ev);
        pinnedIdx = (pinnedIdx === idx) ? null : idx;
        if (pinnedIdx != null) {
          renderPoint(pinnedIdx, true);
        } else {
          renderPoint(pts.length - 1, false);
        }
      });

      svg.addEventListener('pointermove', (ev) => {
        if (ev.pointerType === 'mouse' && pinnedIdx != null) return;
        renderPoint(idxFromEvent(ev), false);
      });

      svg.addEventListener('touchstart', (ev) => {
        const idx = idxFromEvent(ev);
        pinnedIdx = idx;
        renderPoint(idx, true);
      }, { passive: true });

      svg.addEventListener('pointerleave', () => {
        if (pinnedIdx != null) {
          renderPoint(pinnedIdx, true);
        } else {
          xLine.style.opacity = '0';
          halo.style.opacity = '0';
          dot.style.opacity = '0';
          tooltip.classList.add('hidden');
          const last = pts[pts.length - 1];
          if (readoutEl && last) {
            readoutEl.innerHTML = `<span style="color:var(--text-muted);font-weight:500;">Latest:</span> ${this.escapeHtml(last.label)} &middot; <strong>$${last.val.toFixed(2)}B</strong>`;
          }
        }
      });
    });
  }

  renderDefiFlowsSectionHtml(defi) {
    if (!defi) {
      return `
        <section class="defi-flows-section">
          <div class="defi-empty-note">Syncing on-chain stablecoin liquidity, chain TVL &amp; protocol revenue from DefiLlama&hellip;</div>
        </section>
      `;
    }

    const hist = Array.isArray(defi.history30d) ? defi.history30d : [];
    const chains = Array.isArray(defi.topChains) ? defi.topChains : [];
    const stables = Array.isArray(defi.topStablecoins) ? defi.topStablecoins : [];
    const fees = Array.isArray(defi.topFeeProtocols) ? defi.topFeeProtocols : [];

    // Build interactive 30D Stablecoin Supply SVG Area Chart
    let stableChartSvg = '';
    if (hist.length >= 4) {
      const vals = hist.map(p => Number(p.totalB)).filter(n => Number.isFinite(n));
      const minV = Math.min(...vals);
      const maxV = Math.max(...vals);
      const padV = Math.max(0.5, (maxV - minV) * 0.14);
      const lo = minV - padV;
      const hi = maxV + padV;
      const range = (hi - lo) || 1;
      const w = 620, h = 156;
      const padL = 8, padR = 8, padT = 14, padB = 22;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const coords = hist.map((p, i) => {
        const x = padL + (i / Math.max(1, hist.length - 1)) * plotW;
        const y = padT + plotH - ((p.totalB - lo) / range) * plotH;
        return [x, y];
      });
      const linePath = coords.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt[0].toFixed(1)},${pt[1].toFixed(1)}`).join(' ');
      const areaPath = `${linePath} L ${coords[coords.length - 1][0].toFixed(1)},${padT + plotH} L ${coords[0][0].toFixed(1)},${padT + plotH} Z`;
      const isUp = (defi.stablecoin7dPct ?? 0) >= 0;
      const col = '#2f8af5';
      const firstLbl = this.escapeHtml(hist[0].label || '');
      const midLbl = this.escapeHtml(hist[Math.floor(hist.length / 2)].label || '');
      const lastLbl = this.escapeHtml(hist[hist.length - 1].label || '');
      const lastPt = coords[coords.length - 1];
      const latestVal = Number(hist[hist.length - 1]?.totalB || 0);
      const serializedPts = this.escapeHtml(JSON.stringify(hist.map((p, i) => ({
        label: String(p.label || ''),
        val: Number(Number(p.totalB || 0).toFixed(2)),
        x: Number(coords[i][0].toFixed(1)),
        y: Number(coords[i][1].toFixed(1))
      }))));

      stableChartSvg = `
        <div class="defi-chart-wrap">
          <div class="defi-chart-readout">
            <span class="defi-readout-val"><span style="color:var(--text-muted);font-weight:500;">Latest:</span> ${lastLbl} &middot; <strong>$${latestVal.toFixed(2)}B</strong></span>
            <span class="defi-readout-hint">Click or drag on line for prices</span>
          </div>
          <div class="defi-chart-tooltip hidden"></div>
          <svg viewBox="0 0 ${w} ${h}" class="defi-area-svg" data-points="${serializedPts}" data-view-w="${w}" data-pad-l="${padL}" data-plot-w="${plotW}" role="img" aria-label="30-Day Global Stablecoin Supply Trend">
            <defs>
              <linearGradient id="defiStableAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="${col}" stop-opacity="0.34" />
                <stop offset="100%" stop-color="${col}" stop-opacity="0.02" />
              </linearGradient>
            </defs>
            <line x1="${padL}" y1="${padT}" x2="${w - padR}" y2="${padT}" stroke="currentColor" stroke-opacity="0.08" stroke-dasharray="4 4" />
            <line x1="${padL}" y1="${padT + plotH / 2}" x2="${w - padR}" y2="${padT + plotH / 2}" stroke="currentColor" stroke-opacity="0.08" stroke-dasharray="4 4" />
            <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="currentColor" stroke-opacity="0.14" />
            <path d="${areaPath}" fill="url(#defiStableAreaGrad)" />
            <path d="${linePath}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
            <circle cx="${lastPt[0].toFixed(1)}" cy="${lastPt[1].toFixed(1)}" r="4" fill="${col}" />
            <circle cx="${lastPt[0].toFixed(1)}" cy="${lastPt[1].toFixed(1)}" r="8" fill="${col}" fill-opacity="0.2" />
            <line class="defi-xhair-line" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="#f8fafc" stroke-opacity="0.48" stroke-dasharray="3 3" style="opacity:0;transition:opacity 0.1s;" />
            <circle class="defi-xhair-halo" cx="0" cy="0" r="9" fill="${col}" fill-opacity="0.28" style="opacity:0;" />
            <circle class="defi-xhair-dot" cx="0" cy="0" r="4.5" fill="${col}" stroke="#ffffff" stroke-width="1.5" style="opacity:0;" />
            <text x="${padL + 2}" y="${padT + 10}" class="defi-svg-axis">$${maxV.toFixed(1)}B high</text>
            <text x="${padL + 2}" y="${padT + plotH - 4}" class="defi-svg-axis">$${minV.toFixed(1)}B low</text>
            <text x="${padL}" y="${h - 4}" class="defi-svg-axis">${firstLbl}</text>
            <text x="${w / 2}" y="${h - 4}" text-anchor="middle" class="defi-svg-axis">${midLbl}</text>
            <text x="${w - padR}" y="${h - 4}" text-anchor="end" class="defi-svg-axis">${lastLbl}</text>
          </svg>
        </div>
      `;
    }

    const maxChainTvl = chains.length ? Math.max(...chains.map(c => c.tvl || 0), 1) : 1;
    const is7dPos = (defi.stablecoin7dPct ?? 0) >= 0;
    const chg7dStr = defi.stablecoin7dPct != null
      ? `${is7dPos ? '+' : ''}${defi.stablecoin7dPct}% (7D)`
      : '--';

    return `
      <section class="defi-flows-section" aria-label="On-Chain Capital and Stablecoin Flows">
        <div class="defi-section-head">
          <div>
            <div class="defi-kicker">ON-CHAIN LIQUIDITY &bull; DEFILLAMA LIVE</div>
            <h2 class="section-title" style="margin:0.15rem 0 0;">On-Chain Capital, Stablecoin Supply &amp; Real Protocol Fees</h2>
            <p class="section-subtitle" style="margin:0.25rem 0 0;">Where crypto liquidity is sitting, which blockchains hold real capital, and which protocols earn real fees.</p>
          </div>
          <span class="defi-sync-tag">Auto-updates every 5m &middot; DefiLlama</span>
        </div>

        <div class="defi-kpi-row">
          <div class="defi-kpi-card">
            <div class="defi-kpi-label">Global Stablecoin Supply</div>
            <div class="defi-kpi-val">${this.escapeHtml(defi.stablecoinTotalFormatted || '--')}</div>
            <div class="defi-kpi-sub ${is7dPos ? 'up' : 'down'}">${this.escapeHtml(defi.stablecoin7dDeltaFormatted || '')} ${this.escapeHtml(chg7dStr)}</div>
          </div>
          <div class="defi-kpi-card">
            <div class="defi-kpi-label">Total On-Chain DeFi TVL</div>
            <div class="defi-kpi-val">${this.escapeHtml(defi.totalTvlFormatted || '--')}</div>
            <div class="defi-kpi-sub">${chains[0] ? `#1 ${this.escapeHtml(chains[0].name)} (${chains[0].sharePct}%)` : 'Across tracked chains'}</div>
          </div>
          <div class="defi-kpi-card">
            <div class="defi-kpi-label">24H User &amp; Protocol Fees</div>
            <div class="defi-kpi-val">${this.escapeHtml(defi.fees24hFormatted || '--')}</div>
            <div class="defi-kpi-sub">${fees[0] ? `Leader: ${this.escapeHtml(fees[0].name)} (${this.escapeHtml(fees[0].fees24hFormatted)})` : 'Gross daily user fees'}</div>
          </div>
        </div>

        <div class="defi-two-col">
          <div class="defi-panel-card">
            <div class="defi-panel-head">
              <div>
                <h3>30-Day Stablecoin Liquidity Trend</h3>
                <span>Total circulating USD-pegged supply (&ldquo;crypto dry powder&rdquo;)</span>
              </div>
              <span class="defi-trend-pill ${is7dPos ? 'pos' : 'neg'}">${this.escapeHtml(chg7dStr)}</span>
            </div>
            ${stableChartSvg || '<div class="defi-empty-note">Chart waiting for stablecoin series...</div>'}
            ${stables.length ? `
              <div class="defi-stable-chips">
                ${stables.map(s => `
                  <div class="defi-stable-chip">
                    <div class="defi-stable-top">
                      <strong>${this.escapeHtml(s.symbol)}</strong>
                      <span>${this.escapeHtml(s.circulatingFormatted)}</span>
                    </div>
                    <div class="defi-stable-meta">${s.sharePct}% share${s.change7dPct != null ? ` &middot; <em class="${s.change7dPct >= 0 ? 'up' : 'down'}">${s.change7dPct >= 0 ? '+' : ''}${s.change7dPct}%</em>` : ''}</div>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>

          <div class="defi-panel-card">
            <div class="defi-panel-head">
              <div>
                <h3>Top Blockchains by TVL</h3>
                <span>Proportional share of total on-chain capital</span>
              </div>
              <span class="defi-mono-badge">TOP 8 CHAINS</span>
            </div>
            <div class="defi-chain-bars">
              ${chains.map((c, idx) => {
                const wPct = Math.max(6, Math.round(((c.tvl || 0) / maxChainTvl) * 100));
                return `
                  <div class="defi-chain-row">
                    <div class="defi-chain-top">
                      <span class="defi-chain-name"><span class="defi-rank">${idx + 1}</span> ${this.escapeHtml(c.name)}</span>
                      <span class="defi-chain-val">${this.escapeHtml(c.tvlFormatted)} <em>(${c.sharePct}%)</em></span>
                    </div>
                    <div class="defi-bar-track">
                      <div class="defi-bar-fill" style="width:${wPct}%;"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        ${fees.length ? `
          <div class="defi-panel-card" style="margin-top: 1rem;">
            <div class="defi-panel-head">
              <div>
                <h3>Top User &amp; Protocol Fee Leaders (24H)</h3>
                <span>Total 24h gross fees paid by users rather than token emissions</span>
              </div>
              <span class="defi-mono-badge">24H FEES</span>
            </div>
            <div class="defi-fees-grid">
              ${fees.map((p, idx) => {
                const pos = (p.change1d ?? 0) >= 0;
                return `
                  <div class="defi-fee-item">
                    <div class="defi-fee-left">
                      <span class="defi-rank">${idx + 1}</span>
                      <div>
                        <div class="defi-fee-name">${this.escapeHtml(p.name)}</div>
                        <div class="defi-fee-cat">${this.escapeHtml(p.category)}</div>
                      </div>
                    </div>
                    <div class="defi-fee-right">
                      <div class="defi-fee-val">${this.escapeHtml(p.fees24hFormatted)}</div>
                      ${p.change1d != null ? `<div class="defi-fee-chg ${pos ? 'up' : 'down'}">${pos ? '+' : ''}${p.change1d}%</div>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </section>
    `;
  }

  /* ==================== PAGE VIEW 15: Dedicated Institutional Research Desk ==================== */
  renderResearchView() {
    const container = document.getElementById('researchPageContainer');
    if (!container) return;

    container.innerHTML = `
      <div class="section-head">
        <div>
          <div class="header-edition-tag">TRINITY9 RESEARCH DESK</div>
          <h1 class="section-title">Deep-Dive Research &amp; Market Reports</h1>
          <p class="section-subtitle">Macro Analysis, Valuation Perspectives &amp; Cross-Asset Research Reports</p>
        </div>
        <a href="#/" class="btn-scrape-now">← Back to Cover</a>
      </div>

      <div class="research-reports-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 2rem; margin-top: 2rem; margin-bottom: 3.5rem;">
        ${INSTITUTIONAL_RESEARCH_REPORTS.map(rep => `
          <div class="research-card" style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 1.75rem; display: flex; flex-direction: column; justify-content: space-between; transition: transform 0.2s ease, border-color 0.2s ease;">
            <div>
              <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1rem;">
                <span style="font-family: var(--font-mono); font-size: 0.7rem; font-weight: 700; text-transform: uppercase; background: var(--bg-tertiary); padding: 0.25rem 0.5rem; border-radius: var(--radius-sm); color: var(--text-primary);">${rep.category}</span>
                <span style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted);">${rep.pages} • ${rep.date}</span>
              </div>

              <h2 style="font-family: var(--font-serif); font-size: 1.35rem; line-height: 1.35; margin: 0 0 0.75rem 0; color: var(--text-primary);">
                <a href="${rep.downloadUrl}" style="text-decoration: none; color: inherit;">${rep.title}</a>
              </h2>

              <div style="font-size: 0.78rem; font-family: var(--font-sans); color: var(--text-muted); margin-bottom: 1rem;">
                Authors: <strong style="color: var(--text-primary);">${rep.author}</strong>
              </div>

              <p style="font-size: 0.88rem; line-height: 1.6; color: var(--text-secondary); margin-bottom: 1.25rem;">
                ${rep.summary}
              </p>

              <div style="display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 1.5rem;">
                ${rep.tags.map(t => `<span style="font-family: var(--font-mono); font-size: 0.68rem; padding: 0.15rem 0.4rem; background: var(--bg-secondary); border: 1px solid var(--border-subtle); border-radius: 3px; color: var(--text-secondary);">#${t}</span>`).join('')}
              </div>
            </div>

            <div style="display: flex; gap: 0.75rem; border-top: 1px solid var(--border-subtle); padding-top: 1.25rem;">
              <a href="${rep.downloadUrl}" class="btn-scrape-now" style="flex: 1; text-align: center; justify-content: center; font-size: 0.8rem;">
                Read Full Dispatch ↗
              </a>
              <button class="action-btn" onclick="window.trinityApp.showToast('Citation copied for research report');" title="Cite Report" style="padding: 0 0.6rem; font-size: 0.72rem;">
                Cite
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  /* ==================== PAGE VIEW 13: Dedicated Journal Settings Page ==================== */
  renderSettingsView() {
    const container = document.getElementById('settingsPageContainer');
    if (!container) return;

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h1 class="section-title">Journal Settings & Preferences</h1>
          <p class="section-subtitle">Customize Your Editorial Reading Experience & Financial Telemetry</p>
        </div>
      </div>

      <div class="settings-box" style="margin-top: 2rem;">
        <div class="settings-row">
          <div>
            <div style="font-weight: 700; color: var(--text-primary);">Editorial Theme Mode</div>
            <div style="font-size: 0.8rem; color: var(--text-secondary);">Switch between Dark Slate Terminal and Light Paper Mode</div>
          </div>
          <button class="btn-scrape-now" onclick="window.trinityApp.toggleTheme()">
            <span>${this.state.theme === 'dark' ? 'Switch to White Mode' : 'Switch to Dark Mode'}</span>
          </button>
        </div>

        <div class="settings-row">
          <div>
            <div style="font-weight: 700; color: var(--text-primary);">Audio Narration Speed</div>
            <div style="font-size: 0.8rem; color: var(--text-secondary);">Default reading pace for executive text-to-speech</div>
          </div>
          <span style="font-family: var(--font-mono); font-size: 0.85rem; color: var(--text-primary);">0.95x Optimal</span>
        </div>

        <div class="settings-row">
          <div>
            <div style="font-weight: 700; color: var(--text-primary);">Market Data Streaming</div>
            <div style="font-size: 0.8rem; color: var(--text-secondary);">Real-time financial quote frequency</div>
          </div>
          <span style="font-family: var(--font-mono); font-size: 0.85rem; color: var(--text-primary); display: inline-flex; align-items: center; gap: 0.4rem;">
            <span style="width: 7px; height: 7px; border-radius: 50%; background: var(--brand-accent); display: inline-block;"></span> Continuous Live Stream
          </span>
        </div>

        <div class="settings-row">
          <div>
            <div style="font-weight: 700; color: var(--text-primary);">Saved Portfolio Cache</div>
            <div style="font-size: 0.8rem; color: var(--text-secondary);">${this.state.savedBookmarks.length} bookmarked dispatches in browser storage</div>
          </div>
          <button class="btn-scrape-now" onclick="localStorage.removeItem('trinity_bookmarks'); window.trinityApp.state.savedBookmarks = []; window.trinityApp.updateBookmarkCount(); window.trinityApp.renderSettingsView(); window.trinityApp.showToast('Saved Portfolio Cleared');">
            Clear Cache
          </button>
        </div>

        <!-- Advanced Developer & API Integration (Collapsible) -->
        <details style="margin-top: 1rem; border-top: 1px solid var(--border-subtle); padding-top: 1.25rem;">
          <summary style="font-size: 0.82rem; font-weight: 600; color: var(--text-muted); cursor: pointer; user-select: none; display: flex; align-items: center; gap: 0.4rem;">
            ${this.uiIcon('settings', 13)} Advanced Developer & API Integration
          </summary>
          <div style="margin-top: 1.25rem; display: flex; flex-direction: column; gap: 1.25rem;">
            <div class="settings-row" style="flex-direction: column; align-items: flex-start; gap: 0.75rem; border-bottom: none; padding-bottom: 0;">
              <div>
                <div style="font-weight: 700; color: var(--text-primary);">Google Gemini AI API Key</div>
                <div style="font-size: 0.8rem; color: var(--text-secondary);">Powers real-time "Daily 10" financial article generation</div>
              </div>
              <div style="display: flex; gap: 0.5rem; width: 100%; max-width: 600px; flex-wrap: wrap;">
                <input type="password" id="geminiKeyInput" class="market-search-input" style="flex: 1; min-width: 240px; padding: 0.35rem 0.75rem; font-size: 0.78rem;" placeholder="Enter Gemini API Key..." value="${localStorage.getItem('trinity_gemini_api_key') || ''}">
                <button class="btn-scrape-now" onclick="const val = document.getElementById('geminiKeyInput').value.trim(); if(val){ localStorage.setItem('trinity_gemini_api_key', val); window.trinityApp.forceGeminiRegeneration(); window.trinityApp.showToast('Gemini API Key Saved'); } else { localStorage.removeItem('trinity_gemini_api_key'); window.trinityApp.showToast('Gemini Key Removed'); }">
                  Save Key
                </button>
                <button class="btn-test-key" onclick="window.trinityApp.testGeminiAPI()">
                  Test Connection
                </button>
              </div>
              <div id="geminiTestFeedback" class="api-test-feedback"></div>
            </div>

            <div class="settings-row" style="flex-direction: column; align-items: flex-start; gap: 0.75rem; border-bottom: none; padding-bottom: 0;">
              <div>
                <div style="font-weight: 700; color: var(--text-primary);">Alpha Vantage Market Key</div>
                <div style="font-size: 0.8rem; color: var(--text-secondary);">Powers live equities, REITs, and commodity forex feeds</div>
              </div>
              <div style="display: flex; gap: 0.5rem; width: 100%; max-width: 600px; flex-wrap: wrap;">
                <input type="password" id="avKeyInput" class="market-search-input" style="flex: 1; min-width: 240px; padding: 0.35rem 0.75rem; font-size: 0.78rem;" placeholder="Enter Alpha Vantage Key..." value="${localStorage.getItem('trinity_alpha_vantage_key') || 'O4Y0MFDAF40SYJ4J'}">
                <button class="btn-scrape-now" onclick="const val = document.getElementById('avKeyInput').value.trim(); if(val){ localStorage.setItem('trinity_alpha_vantage_key', val); window.trinityApp.showToast('Alpha Vantage Key Saved'); }">
                  Save Key
                </button>
                <button class="btn-test-key" onclick="window.trinityApp.testAlphaVantageAPI()">
                  Test Connection
                </button>
              </div>
              <div id="avTestFeedback" class="api-test-feedback"></div>
            </div>

            <div class="settings-row" style="flex-direction: column; align-items: flex-start; gap: 0.75rem; border-bottom: none; padding-bottom: 0; border-top: 1px solid var(--border-subtle); padding-top: 1rem;">
              <div>
                <div style="font-weight: 700; color: var(--text-primary);">Google AdSense Monetization</div>
                <div style="font-size: 0.8rem; color: var(--text-secondary);">Configure your AdSense Publisher ID (ca-pub-...) and Ad Unit Slot IDs</div>
              </div>
              <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.6rem; width: 100%; max-width: 720px;">
                <input type="text" id="adsensePubInput" class="market-search-input" style="padding: 0.4rem 0.75rem; font-size: 0.78rem;" placeholder="Publisher ID (ca-pub-xxxxxxxxxxxxxxxx)" value="${localStorage.getItem('trinity_adsense_pub_id') || ''}">
                <input type="text" id="adsenseLeaderboardInput" class="market-search-input" style="padding: 0.4rem 0.75rem; font-size: 0.78rem;" placeholder="Leaderboard Slot ID (728x90)" value="${localStorage.getItem('trinity_adsense_slot_leaderboard') || ''}">
                <input type="text" id="adsenseRailTopInput" class="market-search-input" style="padding: 0.4rem 0.75rem; font-size: 0.78rem;" placeholder="Right Rail Top Slot ID (300x250)" value="${localStorage.getItem('trinity_adsense_slot_rail_top') || ''}">
                <input type="text" id="adsenseRailStickyInput" class="market-search-input" style="padding: 0.4rem 0.75rem; font-size: 0.78rem;" placeholder="Right Rail Sticky Slot ID (300x600)" value="${localStorage.getItem('trinity_adsense_slot_rail_sticky') || ''}">
                <input type="text" id="adsenseInfeedInput" class="market-search-input" style="padding: 0.4rem 0.75rem; font-size: 0.78rem;" placeholder="In-Feed Native Slot ID" value="${localStorage.getItem('trinity_adsense_slot_infeed') || ''}">
                <input type="text" id="adsenseInarticleInput" class="market-search-input" style="padding: 0.4rem 0.75rem; font-size: 0.78rem;" placeholder="In-Article Slot ID" value="${localStorage.getItem('trinity_adsense_slot_inarticle') || ''}">
              </div>
              <button class="btn-scrape-now" onclick="
                const setOrClear = (id, key) => { const v = document.getElementById(id).value.trim(); if(v) localStorage.setItem(key, v); else localStorage.removeItem(key); };
                setOrClear('adsensePubInput', 'trinity_adsense_pub_id');
                setOrClear('adsenseLeaderboardInput', 'trinity_adsense_slot_leaderboard');
                setOrClear('adsenseRailTopInput', 'trinity_adsense_slot_rail_top');
                setOrClear('adsenseRailStickyInput', 'trinity_adsense_slot_rail_sticky');
                setOrClear('adsenseInfeedInput', 'trinity_adsense_slot_infeed');
                setOrClear('adsenseInarticleInput', 'trinity_adsense_slot_inarticle');
                window.trinityApp.showToast('AdSense Monetization Settings Saved');
              ">
                Save AdSense Config
              </button>
            </div>
          </div>
        </details>
      </div>
    `;
  }

  /* ==================== PAGE VIEW 16: 24/7 AI Audio Broadcast Studio (`#/live`) ==================== */
  renderLiveStudioView() {
    const container = document.getElementById('liveStudioContainer');
    if (!container) return;

    const liveMarkets = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    const topArticles = this.state.aiArticles && this.state.aiArticles.length > 0 ? this.state.aiArticles : ARTICLES;
    const leadStory = topArticles[0] || ARTICLES[0];

    container.innerHTML = `
      <div class="studio-header-strip">
        <div class="studio-brand-title">
          <span>TRINITY LIVE</span>
          <span class="live-tv-tag">BROADCAST 24/7</span>
        </div>
        <div style="font-family: var(--font-mono); font-size: 0.8rem; color: #888;">
          AUDIO STREAM • REAL-TIME TELEMETRY • AUTONOMOUS AI ANCHOR
        </div>
        <button class="btn-scrape-now" id="studioStartBroadcastBtn" style="border-color: #ef4444; color: #ef4444; font-weight: 800; cursor: pointer;">
          ${this.uiIcon('mic', 14)} Start AI Voice Anchor
        </button>
      </div>

      <div class="studio-layout-grid">
        <div class="studio-main-stage">
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #222; padding-bottom: 0.75rem;">
            <span style="font-family: var(--font-mono); font-size: 0.75rem; color: #ef4444; text-transform: uppercase; font-weight: 800;">BREAKING DISPATCH</span>
            <span style="font-family: var(--font-mono); font-size: 0.75rem; color: #888;">LIVE ANCHOR NARRATION</span>
          </div>

          <h2 style="font-family: var(--font-display); font-size: 1.8rem; line-height: 1.3; color: #fff;">${leadStory.title}</h2>
          <p style="font-family: var(--font-sans); font-size: 1rem; color: #ccc; line-height: 1.6;">${leadStory.excerpt || leadStory.subtitle}</p>

          <div style="margin-top: 1rem; background: #141414; border: 1px solid #262626; border-radius: 6px; padding: 1.25rem;">
            <div style="font-family: var(--font-mono); font-size: 0.75rem; color: #888; margin-bottom: 0.75rem;">LIVE MARKET TELEMETRY RADAR</div>
            <div id="liveStudioChartCanvasContainer" style="height: 320px; width: 100%;"></div>
          </div>
        </div>

        <aside class="studio-side-wire">
          <div style="font-family: var(--font-mono); font-size: 0.8rem; font-weight: 800; color: #fff; text-transform: uppercase; border-bottom: 1px solid #262626; padding-bottom: 0.5rem;">
            LIVE TELEMETRY RADAR WIRE
          </div>
          <div class="wire-stream-list" style="display: flex; flex-direction: column; gap: 0.85rem;">
            ${topArticles.slice(1, 6).map(a => `
              <div class="wire-stream-item" style="border-bottom: 1px solid #1a1a1a; padding-bottom: 0.75rem;">
                <div style="font-family: var(--font-mono); font-size: 0.68rem; color: #ef4444;">${a.category || 'MACRO'}</div>
                <a href="#/article/${a.slug}" style="font-size: 0.88rem; font-weight: 700; color: #eee; line-height: 1.4; display: block; margin-top: 0.2rem;">${a.title}</a>
              </div>
            `).join('')}
          </div>
        </aside>
      </div>
    `;

    // Mount Chart in studio
    const sp500 = liveMarkets.find(m => m.symbol === 'SPY') || liveMarkets[0];
    setTimeout(() => {
      this.chartService.mount('liveStudioChartCanvasContainer', sp500, '1D');
    }, 50);

    const broadcastBtn = container.querySelector('#studioStartBroadcastBtn');
    if (broadcastBtn) {
      broadcastBtn.addEventListener('click', () => {
        const script = audioService.generateStudioBroadcastScript(liveMarkets, topArticles);
        audioService.speakText(script, 'TRINITY LIVE BROADCAST ANCHOR');
        this.showAudioPlayerBar('TRINITY LIVE BROADCAST ANCHOR');
      });
    }
  }

  /* ==================== PAGE VIEW 17: Macro Economic Calendar (`#/calendar`) ==================== */
  renderCalendarView() {
    const container = document.getElementById('calendarPageContainer');
    if (!container) return;

    const nextEvent = calendarService.getUpcomingEvent();
    const countdown = calendarService.calculateCountdown(nextEvent.date);
    const events = calendarService.getEvents();
    const earnings = calendarService.getEarningsMatrix();

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h1 class="section-title">Macro Economic Calendar & Earnings Matrix</h1>
          <p class="section-subtitle">Central Bank Rate Decisions, CPI Releases, NFP Payrolls & Corporate Earnings Beats</p>
        </div>
      </div>

      <div class="calendar-countdown-hero" style="margin-top: 1.5rem;">
        <div>
          <span style="font-family: var(--font-mono); font-size: 0.75rem; color: #ef4444; font-weight: 800; text-transform: uppercase;">NEXT HIGH-IMPACT CATALYST</span>
          <h2 style="font-family: var(--font-display); font-size: 1.4rem; font-weight: 800; color: var(--text-primary); margin-top: 0.3rem;">${nextEvent.flag} ${nextEvent.title}</h2>
          <p style="font-size: 0.85rem; color: var(--text-secondary); margin-top: 0.2rem;">${nextEvent.description}</p>
        </div>

        <div class="countdown-digits">
          <div class="digit-box">
            <div class="digit-num">${String(countdown.days).padStart(2, '0')}</div>
            <div class="digit-lbl">Days</div>
          </div>
          <div class="digit-box">
            <div class="digit-num">${String(countdown.hours).padStart(2, '0')}</div>
            <div class="digit-lbl">Hours</div>
          </div>
          <div class="digit-box">
            <div class="digit-num">${String(countdown.mins).padStart(2, '0')}</div>
            <div class="digit-lbl">Mins</div>
          </div>
          <div class="digit-box">
            <div class="digit-num">${String(countdown.secs).padStart(2, '0')}</div>
            <div class="digit-lbl">Secs</div>
          </div>
        </div>
      </div>

      <div style="margin-top: 2rem;">
        <h3 style="font-family: var(--font-mono); font-size: 0.9rem; text-transform: uppercase; color: var(--text-primary); margin-bottom: 1rem;">Upcoming Central Bank &amp; Macro Releases</h3>
        <table class="macro-events-table">
          <thead>
            <tr>
              <th>Region</th>
              <th>Event Title</th>
              <th>Category</th>
              <th>Impact</th>
              <th>Forecast</th>
              <th>Previous</th>
            </tr>
          </thead>
          <tbody>
            ${events.map(e => `
              <tr>
                <td style="font-family: var(--font-mono);">${e.flag} ${e.region}</td>
                <td style="font-weight: 700; color: var(--text-primary);">${e.title}</td>
                <td><span style="background: var(--bg-tertiary); padding: 0.2rem 0.5rem; border-radius: 4px; font-family: var(--font-mono); font-size: 0.72rem;">${e.category}</span></td>
                <td><span style="color: #ef4444; font-weight: 800; font-family: var(--font-mono); font-size: 0.75rem;">HIGH</span></td>
                <td style="font-family: var(--font-mono); font-weight: 700; color: var(--text-primary);">${e.forecast}</td>
                <td style="font-family: var(--font-mono); color: var(--text-muted);">${e.previous}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div style="margin-top: 3rem;">
        <h3 style="font-family: var(--font-mono); font-size: 0.9rem; text-transform: uppercase; color: var(--text-primary); margin-bottom: 1rem;">Corporate Earnings Beat/Miss Track Record</h3>
        <table class="macro-events-table">
          <thead>
            <tr>
              <th>Ticker</th>
              <th>Company</th>
              <th>Report Date</th>
              <th>EPS Forecast</th>
              <th>Prior EPS</th>
              <th>Track Record</th>
            </tr>
          </thead>
          <tbody>
            ${earnings.map(em => `
              <tr>
                <td style="font-family: var(--font-mono); font-weight: 900; color: var(--text-primary);">${em.symbol}</td>
                <td style="font-weight: 600;">${em.company}</td>
                <td style="font-family: var(--font-mono);">${em.date}</td>
                <td style="font-family: var(--font-mono); font-weight: 700;">${em.epsForecast}</td>
                <td style="font-family: var(--font-mono); color: var(--text-muted);">${em.epsPrev}</td>
                <td><span style="color: var(--mkt-up); font-weight: 800; font-family: var(--font-mono); font-size: 0.75rem;">${em.trackRecord}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  setupAudioAndCopilot() {
    const copilotBtn = document.getElementById('openCopilotBtn');
    const copilotDrawer = document.getElementById('aiCopilotDrawer');
    const copilotBackdrop = document.getElementById('copilotBackdrop');
    const closeCopilotBtn = document.getElementById('closeCopilotBtn');

    const toggleCopilot = (forceOpen = null) => {
      if (copilotDrawer && copilotBackdrop) {
        const isCurrentlyHidden = copilotDrawer.classList.contains('hidden');
        const shouldBeHidden = forceOpen === true ? false : (forceOpen === false ? true : !isCurrentlyHidden);
        copilotDrawer.classList.toggle('hidden', shouldBeHidden);
        copilotBackdrop.classList.toggle('hidden', shouldBeHidden);
        if (!shouldBeHidden) {
          document.getElementById('copilotInput')?.focus();
        }
      }
    };
    this.toggleCopilot = toggleCopilot;

    copilotBtn?.addEventListener('click', () => toggleCopilot());
    closeCopilotBtn?.addEventListener('click', () => toggleCopilot(false));
    copilotBackdrop?.addEventListener('click', () => toggleCopilot(false));

    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        toggleCopilot();
      }
    });

    const copilotForm = document.getElementById('copilotInputForm');
    const copilotInput = document.getElementById('copilotInput');
    const copilotBody = document.getElementById('copilotChatBody');

    const sendCopilotQuery = async (queryText) => {
      if (!queryText || !queryText.trim()) return;
      const text = queryText.trim();
      if (copilotInput) copilotInput.value = '';

      const userDiv = document.createElement('div');
      userDiv.className = 'copilot-msg user';
      userDiv.innerHTML = `<div class="msg-content">${text}</div>`;
      copilotBody?.appendChild(userDiv);
      copilotBody.scrollTop = copilotBody.scrollHeight;

      const loadingDiv = document.createElement('div');
      loadingDiv.className = 'copilot-msg system';
      loadingDiv.innerHTML = `<div class="copilot-avatar">T9</div><div class="msg-content"><em>Analyzing live market telemetry...</em></div>`;
      copilotBody?.appendChild(loadingDiv);
      copilotBody.scrollTop = copilotBody.scrollHeight;

      try {
        const liveMarkets = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
        const answer = await aiCopilotService.ask(text, liveMarkets, this.state.activeArticle);
        loadingDiv.querySelector('.msg-content').innerHTML = answer.replace(/\n/g, '<br>').replace(/###\s+/g, '<strong>').replace(/\*\*/g, '');
      } catch (err) {
        loadingDiv.querySelector('.msg-content').innerHTML = `<span style="color:#ef4444;">Error: ${err.message}</span>`;
      }
      copilotBody.scrollTop = copilotBody.scrollHeight;
    };

    copilotForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      sendCopilotQuery(copilotInput.value);
    });

    document.getElementById('copilotPromptChips')?.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip-btn');
      if (chip) {
        sendCopilotQuery(chip.dataset.query);
      }
    });

    const audioBar = document.getElementById('globalAudioPlayerBar');
    const playPauseBtn = document.getElementById('audioPlayPauseBtn');
    const stopBtn = document.getElementById('audioStopBtn');
    const closeAudioBtn = document.getElementById('closeAudioBarBtn');
    const speedSelect = document.getElementById('audioSpeedSelect');
    const audioTitleInfo = document.getElementById('audioTitleInfo');

    audioService.onStateChange(({ isPlaying, isPaused, article }) => {
      if (audioBar) {
        audioBar.classList.toggle('hidden', !isPlaying && !isPaused);
      }
      const playIcon = document.getElementById('audioPlayIcon');
      const pauseIcon = document.getElementById('audioPauseIcon');
      if (playIcon && pauseIcon) {
        playIcon.style.display = isPlaying && !isPaused ? 'none' : 'block';
        pauseIcon.style.display = isPlaying && !isPaused ? 'block' : 'none';
      }
      if (article && audioTitleInfo) {
        audioTitleInfo.textContent = `Narrating: ${article.title}`;
      }
    });

    playPauseBtn?.addEventListener('click', () => audioService.togglePlayPause());
    stopBtn?.addEventListener('click', () => audioService.stop());
    closeAudioBtn?.addEventListener('click', () => {
      audioService.stop();
      audioBar?.classList.add('hidden');
    });
    speedSelect?.addEventListener('change', (e) => audioService.setRate(e.target.value));
  }

  showAudioPlayerBar(title) {
    const audioBar = document.getElementById('globalAudioPlayerBar');
    const audioTitleInfo = document.getElementById('audioTitleInfo');
    if (audioBar) audioBar.classList.remove('hidden');
    if (audioTitleInfo && title) audioTitleInfo.textContent = `Narrating: ${title}`;
  }

  /* ==================== Theme & Market Telemetry ==================== */
  applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    this.state.theme = resolved;
    try { localStorage.setItem('trinity_theme', resolved); } catch { }
    document.body.className = `theme-${resolved}`;
    const bgHex = resolved === 'dark' ? '#000000' : '#ffffff';
    document.documentElement.style.backgroundColor = bgHex;
    const themeMeta = document.getElementById('metaThemeColor');
    if (themeMeta) themeMeta.setAttribute('content', bgHex);
    const appleStatusMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (appleStatusMeta) appleStatusMeta.setAttribute('content', resolved === 'dark' ? 'black-translucent' : 'default');

    const topBtn = document.getElementById('themeToggleBtn');
    if (topBtn) {
      topBtn.title = resolved === 'dark' ? 'Switch to White Mode' : 'Switch to Dark Mode';
      topBtn.innerHTML = resolved === 'dark' ? this.uiIcon('sun', 13) : this.uiIcon('moon', 13);
    }

    const themeLabel = document.getElementById('menuThemeLabel');
    const themeIcon = document.getElementById('menuThemeIcon');
    if (themeLabel) {
      themeLabel.textContent = resolved === 'dark' ? 'White Mode' : 'Dark Mode';
    }
    if (themeIcon) {
      themeIcon.innerHTML = resolved === 'dark' ? this.uiIcon('sun', 14) : this.uiIcon('moon', 14);
    }
  }

  toggleTheme() {
    const newTheme = this.state.theme === 'dark' ? 'light' : 'dark';
    this.applyTheme(newTheme);
    this.showToast(`Switched to ${newTheme === 'dark' ? 'Dark Mode' : 'White Mode'}`);
    if (this.chartService) {
      this.chartService.setTheme?.(newTheme);
    }
    if (this.state.currentRoute === 'settings') {
      this.renderSettingsView();
    }
  }

  renderDynamicDate() {
    const dateEl = document.getElementById('currentDynamicDate');
    if (!dateEl) return;
    const now = new Date();
    dateEl.textContent = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });
    this.updateLiveEditionLabels();
  }

  onMarketUpdate(data, meta = {}) {
    this.renderMarketTickerBar(data);
    const timeTag = document.getElementById('marketsTimeTag');
    if (timeTag && this.marketService) {
      timeTag.textContent = `LIVE ${this.marketService.getLastUpdatedTime()}`;
    }

    const route = this.state.currentRoute || '';
    if (!meta.isTick && this.marketService?.latestTelemetry?.updatedAt) {
      const mLt = this.marketService.latestTelemetry;
      const curTs = this.state.liveTelemetry?.updatedAt ? new Date(this.state.liveTelemetry.updatedAt).getTime() : 0;
      const newTs = new Date(mLt.updatedAt).getTime();
      if (!this.state.liveTelemetry || newTs >= curTs) {
        this.state.liveTelemetry = mLt;
      }
      if (!route || route === 'home') {
        this.renderRailMarketsPulse();
        this.renderMarketSnapshot();
      }
    }
    if (route.startsWith('article/') && !meta.isTick && this.state.activeArticle) {
      const host = document.getElementById('articleMarketContextHost');
      if (host) host.innerHTML = this.renderArticleMarketContext(this.state.activeArticle);
    }
    if (route.startsWith('ticker/')) {
      const sym = route.replace('ticker/', '').split('?')[0];
      const updated = data.find(m => m.symbol === sym);
      if (updated && updated.dataSource === 'TRINITY9 Telemetry Live' && this._tickerLiveSyncedFor !== sym) {
        this._tickerLiveSyncedFor = sym;
        this.renderTickerView(sym);
        return;
      }
    }
    if (route === 'terminal' || this.isChartsRoute(route)) {
      const { cryptoItems, stockItems } = this.getChartsTabData(data, this.state.chartsPrimaryTab || 'Crypto');
      const currentCryptoCount = cryptoItems.length;
      const currentStocksCount = stockItems.length;
      if ((this._lastRenderedCryptoCount !== undefined && currentCryptoCount > this._lastRenderedCryptoCount) ||
          (this._lastRenderedStocksCount !== undefined && currentStocksCount > this._lastRenderedStocksCount)) {
        this.renderMarketsView();
        return;
      }
      const primaryTab = this.state.chartsPrimaryTab || 'Crypto';
      if (!meta.isTick) {
        const moversWrap = document.getElementById('moversBannerWrap');
        if (moversWrap) {
          const { tabPool } = this.getChartsTabData(data, primaryTab);
          moversWrap.innerHTML = this.renderMoversBannerHtml(tabPool, primaryTab);
        }
      }
      const activeSym = this.state.terminalActiveSymbol || 'BTC-USD';
      const updatedAsset = data.find(m => m.symbol === activeSym);
      if (updatedAsset) {
        const dispChartPx = this.formatAssetDisplayPrice(updatedAsset, primaryTab);
        const priceEl = document.getElementById('proChartPriceDisplay');
        if (priceEl && priceEl.textContent !== dispChartPx) {
          priceEl.textContent = dispChartPx;
          priceEl.classList.remove('price-flash-up', 'price-flash-down');
          void priceEl.offsetWidth; // trigger reflow
          priceEl.classList.add(updatedAsset.positive ? 'price-flash-up' : 'price-flash-down');
        }
        const badgeWrap = document.getElementById('proChartTrendBadgeWrap');
        if (badgeWrap) {
          badgeWrap.innerHTML = this.renderTrendBadge(updatedAsset.change, updatedAsset.positive, 'pro-chart-badge-style');
        }
      }

      // Update individual row prices & 24h changes (desktop + mobile) in place
      data.forEach(m => {
        const nextPrice = this.formatAssetDisplayPrice(m, primaryTab);
        const cell = document.getElementById(`screener-price-${m.symbol}`);
        if (cell && cell.textContent && cell.textContent.trim() !== nextPrice) {
          cell.textContent = nextPrice;
          cell.classList.remove('price-flash-up', 'price-flash-down');
          void cell.offsetWidth;
          cell.classList.add(m.positive ? 'price-flash-up' : 'price-flash-down');
        }
        const desktop24h = !meta.isTick ? document.getElementById(`screener-24h-${m.symbol}`) : null;
        if (desktop24h) {
          desktop24h.innerHTML = this.renderTrendBadge(m.change, m.positive);
        }
        const mobPrice = document.getElementById(`cmc-price-${m.symbol}`);
        if (mobPrice && mobPrice.textContent && mobPrice.textContent.trim() !== nextPrice) {
          mobPrice.textContent = nextPrice;
          mobPrice.classList.remove('price-flash-up', 'price-flash-down');
          void mobPrice.offsetWidth;
          mobPrice.classList.add(m.positive ? 'price-flash-up' : 'price-flash-down');
        }
        const mobPct = !meta.isTick ? document.getElementById(`cmc-pct-${m.symbol}`) : null;
        if (mobPct) {
          mobPct.className = `cmc-pct ${m.positive ? 'pos' : 'neg'}`;
          mobPct.textContent = `${m.positive ? '▲' : '▼'} ${(m.change || '').replace(/^[+-]/, '')}`;
        }
        if (!meta.isTick && this.chartService && Array.isArray(m.sparkline7d) && m.sparkline7d.length >= 3) {
          const mobSpark = document.getElementById(`cmc-spark-${m.symbol}`);
          if (mobSpark) {
            mobSpark.innerHTML = this.chartService.generateSvgSparkline(m.value, m.symbol, m.positive, 64, 22, m.sparkline7d);
          }
          const deskSpark = document.getElementById(`screener-spark-${m.symbol}`);
          if (deskSpark) {
            deskSpark.innerHTML = this.chartService.generateSvgSparkline(m.value, m.symbol, m.positive, 130, 38, m.sparkline7d);
          }
        }
        const snapCell = document.getElementById(`snapshot-price-${m.symbol}`);
        if (snapCell && snapCell.textContent && snapCell.textContent.trim() !== m.value) {
          snapCell.textContent = m.value;
          snapCell.classList.remove('price-flash-up', 'price-flash-down');
          void snapCell.offsetWidth;
          snapCell.classList.add(m.positive ? 'price-flash-up' : 'price-flash-down');
        }
      });
    }
  }

  async loadLiveGlobalTelemetry() {
    const now = Date.now();
    if (this.state.globalTelemetry && (now - (this.state.globalTelemetry.fetchedAt || 0) < 300000)) {
      return;
    }
    try {
      const [cgRes, fngRes] = await Promise.allSettled([
        fetch('https://api.coingecko.com/api/v3/global').then(r => r.ok ? r.json() : null),
        fetch('https://api.alternative.me/fng/?limit=1').then(r => r.ok ? r.json() : null)
      ]);
      const cg = cgRes.status === 'fulfilled' ? cgRes.value?.data : null;
      const fng = fngRes.status === 'fulfilled' ? fngRes.value?.data?.[0] : null;

      const fmtBig = (n) => {
        if (!n) return '--';
        if (n >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
        if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
        return '$' + n.toLocaleString();
      };

      const chg = cg?.market_cap_change_percentage_24h_usd;
      const fngVal = Number(fng?.value);
      const fngClass = !isNaN(fngVal) ? (fngVal >= 55 ? 'greed' : (fngVal <= 45 ? 'fear' : '')) : '';

      const telemetry = {
        fetchedAt: now,
        totalCap: fmtBig(cg?.total_market_cap?.usd),
        capChgHtml: typeof chg === 'number' ? this.renderTrendBadge(`${Math.abs(chg).toFixed(2)}%`, chg >= 0) : '',
        totalVol: fmtBig(cg?.total_volume?.usd),
        btcDom: cg?.market_cap_percentage?.btc ? cg.market_cap_percentage.btc.toFixed(1) + '%' : '--',
        ethDom: cg?.market_cap_percentage?.eth ? cg.market_cap_percentage.eth.toFixed(1) + '%' : '--',
        fngText: fng ? `${fng.value} • ${fng.value_classification}` : '--',
        fngClass
      };
      this.state.globalTelemetry = telemetry;

      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      setTxt('gtTotalCap', telemetry.totalCap);
      setTxt('gtTotalVol', telemetry.totalVol);
      setTxt('gtBtcDom', telemetry.btcDom);
      setTxt('gtEthDom', telemetry.ethDom);
      const chgEl = document.getElementById('gtCapChg');
      if (chgEl) chgEl.innerHTML = telemetry.capChgHtml;
      const fngEl = document.getElementById('gtFearGreed');
      if (fngEl) {
        fngEl.textContent = telemetry.fngText;
        fngEl.className = `stat-pill-badge ${telemetry.fngClass}`;
      }
    } catch { }
  }

  renderMarketTickerBar(customData = null) {
    const track = document.getElementById('marketsTrack');
    if (!track) return;
    const data = customData || (this.marketService ? this.marketService.getMarkets() : MARKET_DATA);
    const flagshipSet = new Set([
      'BTC-USD', 'ETH-USD', 'SOL-USD', 'NVDA', 'AAPL', 'MSFT',
      'NIFTY50', 'SENSEX', 'GOLD', 'BRENT', 'USD-INR', 'EUR-USD',
      'DXY', 'US10Y', 'SP500', 'NASDAQ'
    ]);
    const tickerItems = data.filter(m => flagshipSet.has(m.symbol)).slice(0, 16);
    const list = tickerItems.length > 0 ? tickerItems : data.slice(0, 16);

    const itemsHtml = list.map(m => {
      return `
        <a href="#/ticker/${m.symbol}" class="market-item" title="View ${m.name || m.symbol} dedicated quote page">
          <span class="market-category-tag">${m.category}</span>
          <span class="market-sym">${m.symbol}</span>
          <span class="market-val">${m.value}</span>
          ${this.renderTrendBadge(m.change, m.positive)}
        </a>
      `;
    }).join('');

    track.innerHTML = itemsHtml + itemsHtml;
  }

  onScraperUpdate(articles, meta = {}) {
    this.invalidateArticlesCache();
    if (!this.state.currentRoute || this.state.currentRoute === 'home' || this.state.currentRoute === '/') {
      this.renderHomeView();
    }
  }

  /**
   * Called by GeminiArticleService when AI articles are ready (partial or full batch).
   * Replaces static ARTICLES with freshly generated content and re-renders UI.
   */
  onGeminiArticlesReady(articles, meta = {}) {
    if (!articles || articles.length === 0) return;
    this.state.aiArticles = articles;
    this.state.aiArticlesLoading = false;
    this._fullEditionLoaded = Boolean(articles.some(a => a && a.content));
    this.invalidateArticlesCache();

    const source = meta.fromCache ? 'cache' : 'Gemini AI';
    console.log(`[TRINITY] ✅ ${articles.length} articles ready from ${source} (partial: ${meta.partial || false})`);

    // Update article count badge
    this.updateArticleCountBadge(articles.length);

    // Re-render current page if on home or briefing silently
    const route = this.state.currentRoute;
    if (!route || route === '/' || route === 'home' || route === '') {
      this.renderHomeView();
    } else if (route === 'briefing') {
      this.renderBriefingView();
    }
  }

  /**
   * Force Gemini to regenerate all 100 articles using latest market prices.
   * Triggered by the "Sync Primary Feeds" button.
   */
  async forceGeminiRegeneration() {
    const btnText = document.getElementById('scrapeNowText');
    const scrapeBtn = document.getElementById('scrapeNowBtn');

    if (btnText) btnText.textContent = 'Generating 100 Dispatches...';
    if (scrapeBtn) scrapeBtn.style.opacity = '0.6';

    this.showGenerationProgress(0, 10, 'Starting full regeneration...');

    const liveData = this.marketService ? this.marketService.getMarkets() : MARKET_DATA;
    await this.geminiService.forceRegenerate(liveData);

    if (btnText) btnText.textContent = 'Sync Primary Feeds';
    if (scrapeBtn) scrapeBtn.style.opacity = '1';
  }

  invalidateArticlesCache() {
    this._articlesDirty = true;
    this._articlesCache = null;
  }

  getAllArticles() {
    if (!this._articlesDirty && Array.isArray(this._articlesCache)) {
      return this._articlesCache;
    }

    const aiArticles = this.state.aiArticles || [];
    if (!this._storedAiInitialized) {
      this._storedAiInitialized = true;
      try {
        this._storedAiSnapshot = aiArticles.length === 0
          ? JSON.parse(localStorage.getItem('trinity_ai_articles_v3') || '[]')
          : [];
      } catch {
        this._storedAiSnapshot = [];
      }
    }
    const storedAi = aiArticles.length === 0 ? (this._storedAiSnapshot || []) : [];
    const scraped = this.scraperService ? this.scraperService.getArticles() : [];

    // Combine loaded edition dispatches, curated ARTICLES fallback, and live scraped wire items
    const combined = [...aiArticles, ...storedAi, ...ARTICLES, ...scraped];
    const excludedSlugs = new Set(['entertainment', 'bollywood', 'hollywood', 'paparazzi', 'viral']);
    const seen = new Set();
    const uniqueArticles = [];
    for (const a of combined) {
      if (!a) continue;
      if (excludedSlugs.has((a.categorySlug || '').toLowerCase().trim())) continue;
      const key = (a.slug || a.id || '').toLowerCase().trim();
      if (key && !seen.has(key)) {
        seen.add(key);
        uniqueArticles.push(a);
      }
    }
    this._articlesCache = uniqueArticles;
    this._articlesDirty = false;
    return uniqueArticles;
  }

  /* ==================== Audio Narration & Tools ==================== */
  toggleAudioNarration() {
    if (this.state.isSpeaking) {
      this.stopAudioNarration();
    } else {
      this.startAudioNarration();
    }
  }

  startAudioNarration() {
    if (!this.state.activeArticle) return;
    if (!('speechSynthesis' in window)) {
      this.showToast('Speech narration not supported.');
      return;
    }

    window.speechSynthesis.cancel();
    const textToRead = `${this.state.activeArticle.title}. By ${this.state.activeArticle.author.name}. ${this.state.activeArticle.subtitle}`;
    this.state.speechUtterance = new SpeechSynthesisUtterance(textToRead);
    this.state.speechUtterance.rate = 0.95;

    this.state.speechUtterance.onend = () => this.stopAudioNarration();
    window.speechSynthesis.speak(this.state.speechUtterance);
    this.state.isSpeaking = true;

    const btn = document.getElementById('standaloneAudioBtn');
    if (btn) btn.style.background = 'var(--text-primary)';
    if (btn) btn.style.color = 'var(--text-inverse)';
    const text = document.getElementById('standaloneAudioText');
    if (text) text.textContent = 'Pause';
    this.showToast('Audio Narration Active');
  }

  stopAudioNarration() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.state.isSpeaking = false;
    const btn = document.getElementById('standaloneAudioBtn');
    if (btn) {
      btn.style.background = '';
      btn.style.color = '';
    }
    const text = document.getElementById('standaloneAudioText');
    if (text) text.textContent = 'Listen';
  }

  adjustFontSize(direction) {
    if (direction === 'inc') {
      this.state.fontSizeLevel = Math.min(2, this.state.fontSizeLevel + 1);
    } else {
      this.state.fontSizeLevel = Math.max(0, this.state.fontSizeLevel - 1);
    }
    this.applyFontScaling();
  }

  applyFontScaling() {
    const prose = document.getElementById('readerProseContent');
    if (!prose) return;
    const sizes = ['1.08rem', '1.24rem', '1.42rem'];
    const lineHeights = ['1.8', '1.85', '1.9'];
    prose.style.fontSize = sizes[this.state.fontSizeLevel];
    prose.style.lineHeight = lineHeights[this.state.fontSizeLevel];
  }

  /* ==================== Bookmarking & Sharing ==================== */
  toggleBookmark(articleId, event) {
    if (event) event.stopPropagation();

    const idx = this.state.savedBookmarks.indexOf(articleId);
    if (idx > -1) {
      this.state.savedBookmarks.splice(idx, 1);
      this.showToast('Dispatch removed from saved list');
    } else {
      this.state.savedBookmarks.push(articleId);
      this.showToast('Dispatch saved to portfolio');
    }

    localStorage.setItem('trinity_bookmarks', JSON.stringify(this.state.savedBookmarks));
    this.updateBookmarkCount();

    if (this.state.currentRoute === 'saved') {
      this.renderSavedView();
    } else if (!this.state.currentRoute || this.state.currentRoute === 'home') {
      this.renderHomeView();
    }
  }

  updateBookmarkCount() {
    const countEl = document.getElementById('bookmarkCountBadge');
    if (countEl) {
      const count = this.state.savedBookmarks.length;
      countEl.textContent = count;
      countEl.style.display = count > 0 ? 'flex' : 'none';
    }
  }

  shareArticle(articleId, event) {
    if (event) event.stopPropagation();
    const allArticles = this.getAllArticles();
    const article = allArticles.find(a => a.id === articleId);
    if (article) {
      const shareUrl = `${window.location.origin}${window.location.pathname}#/article/${article.slug || article.id}`;
      if (navigator.share) {
        navigator.share({
          title: article.title,
          text: article.subtitle,
          url: shareUrl
        }).catch(() => {
          navigator.clipboard?.writeText(shareUrl);
          this.showToast(`URL Copied: ${shareUrl}`);
        });
      } else {
        navigator.clipboard?.writeText(shareUrl);
        this.showToast(`URL Copied: ${shareUrl}`);
      }
    }
  }

  copyCitation(articleId) {
    const allArticles = this.getAllArticles();
    const article = allArticles.find(a => a.id === articleId) || this.state.activeArticle;
    if (!article) return;

    const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const citation = `${article.author?.name || 'TRINITY9 Editorial Desk'}. "${article.title}." TRINITY9, ${article.date || today}, ${window.location.href}.`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(citation).then(() => {
        this.showToast('Bibliographic citation copied to clipboard');
      }).catch(() => {
        this.showToast('Citation ready');
      });
    }
  }

  exportArticlePDF() {
    window.print();
  }

  async testGeminiAPI() {
    const input = document.getElementById('geminiKeyInput');
    const feedback = document.getElementById('geminiTestFeedback');
    const key = (input ? input.value.trim() : '') || localStorage.getItem('trinity_gemini_api_key');

    if (!key) {
      if (feedback) {
        feedback.className = 'api-test-feedback error';
        feedback.textContent = '❌ Please enter a Gemini API Key before testing.';
      }
      return;
    }

    if (feedback) {
      feedback.className = 'api-test-feedback';
      feedback.style.display = 'block';
      feedback.style.background = 'var(--bg-tertiary)';
      feedback.style.color = 'var(--text-secondary)';
      feedback.textContent = '🔄 Testing Gemini connection...';
    }

    const startTime = Date.now();
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Respond with the word "OK" only.' }] }]
        })
      });

      const elapsed = Date.now() - startTime;
      if (res.ok) {
        if (feedback) {
          feedback.className = 'api-test-feedback success';
          feedback.textContent = `✅ Gemini Connection Successful (${elapsed}ms latency). Ready for Daily 10 generation.`;
        }
      } else {
        const errorData = await res.json().catch(() => ({}));
        if (feedback) {
          feedback.className = 'api-test-feedback error';
          feedback.textContent = `❌ Gemini Error (${res.status}): ${errorData?.error?.message || 'Invalid API Key or quota exhausted'}`;
        }
      }
    } catch (err) {
      if (feedback) {
        feedback.className = 'api-test-feedback error';
        feedback.textContent = `❌ Network Connection Error: ${err.message}`;
      }
    }
  }

  async testAlphaVantageAPI() {
    const input = document.getElementById('avKeyInput');
    const feedback = document.getElementById('avTestFeedback');
    const key = (input ? input.value.trim() : '') || localStorage.getItem('trinity_alpha_vantage_key') || 'O4Y0MFDAF40SYJ4J';

    if (!key) {
      if (feedback) {
        feedback.className = 'api-test-feedback error';
        feedback.textContent = '❌ Please enter an Alpha Vantage API Key before testing.';
      }
      return;
    }

    if (feedback) {
      feedback.className = 'api-test-feedback';
      feedback.style.display = 'block';
      feedback.style.background = 'var(--bg-tertiary)';
      feedback.style.color = 'var(--text-secondary)';
      feedback.textContent = '🔄 Testing Alpha Vantage telemetry connection...';
    }

    const startTime = Date.now();
    try {
      const res = await fetch(`https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=NVDA&apikey=${key}`);
      const elapsed = Date.now() - startTime;

      if (res.ok) {
        const data = await res.json();
        if (data['Global Quote'] && data['Global Quote']['05. price']) {
          if (feedback) {
            feedback.className = 'api-test-feedback success';
            feedback.textContent = `✅ Alpha Vantage Active (${elapsed}ms). NVDA Quote: $${parseFloat(data['Global Quote']['05. price']).toFixed(2)}`;
          }
        } else if (data['Note'] || data['Information']) {
          if (feedback) {
            feedback.className = 'api-test-feedback error';
            feedback.textContent = `⚠️ Rate Limited: ${data['Note'] || data['Information']}`;
          }
        } else {
          if (feedback) {
            feedback.className = 'api-test-feedback error';
            feedback.textContent = `❌ Alpha Vantage returned unexpected payload. Verify key validity.`;
          }
        }
      } else {
        if (feedback) {
          feedback.className = 'api-test-feedback error';
          feedback.textContent = `❌ HTTP ${res.status} from Alpha Vantage`;
        }
      }
    } catch (err) {
      if (feedback) {
        feedback.className = 'api-test-feedback error';
        feedback.textContent = `❌ Network Error: ${err.message}`;
      }
    }
  }

  showToast(text) {
    const toast = document.getElementById('toastMsg');
    const toastText = document.getElementById('toastText');
    if (!toast || !toastText) return;

    toastText.textContent = text;
    toast.classList.add('show');
    clearTimeout(this.toastTimeout);
    this.toastTimeout = setTimeout(() => {
      toast.classList.remove('show');
    }, 3200);
  }

  /* ==================== Event Listeners ==================== */
  setupEventListeners() {
    // Theme Toggle (in Header and in Hamburger Menu)
    const handleThemeToggle = () => {
      this.toggleTheme();
    };
    document.getElementById('themeToggleBtn')?.addEventListener('click', handleThemeToggle);
    document.getElementById('menuThemeToggleBtn')?.addEventListener('click', handleThemeToggle);

    // AI Copilot Launch Button in Hamburger Menu
    document.getElementById('menuCopilotBtn')?.addEventListener('click', () => {
      // Close mobile sidebar
      const sidebar = document.getElementById('mainSidebar');
      const overlay = document.getElementById('sidebarOverlay');
      if (sidebar) sidebar.classList.remove('sidebar-open');
      if (overlay) overlay.classList.add('hidden');

      const copilotDrawer = document.getElementById('aiCopilotDrawer');
      const copilotBackdrop = document.getElementById('copilotBackdrop');
      if (copilotDrawer && copilotBackdrop) {
        copilotDrawer.classList.remove('hidden');
        copilotBackdrop.classList.remove('hidden');
        document.getElementById('copilotInput')?.focus();
      }
    });

    // Sync Handler (Background automated)
    const handleSyncFeeds = async () => {
      // Close mobile sidebar
      const sidebar = document.getElementById('mainSidebar');
      const overlay = document.getElementById('sidebarOverlay');
      if (sidebar) sidebar.classList.remove('sidebar-open');
      if (overlay) overlay.classList.add('hidden');

      await this.forceGeminiRegeneration();
      if (this.scraperService) {
        this.scraperService.scrapeAllChannels(true);
      }
    };
    document.getElementById('scrapeNowBtn')?.addEventListener('click', handleSyncFeeds);
    document.getElementById('menuSyncBtn')?.addEventListener('click', handleSyncFeeds);

    // Terminal Refresh
    document.getElementById('refreshTerminalBtn')?.addEventListener('click', async () => {
      if (this.marketService) {
        await this.marketService.fetchLivePrices();
        this.renderTerminalView();
      }
    });

    // Terminal Category Tabs
    document.querySelectorAll('#terminalCategoryTabs .market-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#terminalCategoryTabs .market-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.state.terminalCategory = btn.dataset.marketCat;
        this.renderTerminalView();
      });
    });

    // Terminal Search Input
    document.getElementById('terminalSearchInput')?.addEventListener('input', (e) => {
      this.state.terminalSearchQuery = e.target.value;
      this.renderTerminalView();
    });

    // Standalone Search Input
    document.getElementById('searchPageInput')?.addEventListener('input', (e) => {
      this.renderSearchView(e.target.value);
    });

    // Dedicated Header Nav Menu Click Delegator
    const categoryNavMenu = document.getElementById('categoryNavMenu');
    if (categoryNavMenu) {
      categoryNavMenu.addEventListener('click', (e) => {
        const link = e.target.closest('a');
        if (!link) return;
        const href = link.getAttribute('href') || '';
        if (href.startsWith('#/')) {
          e.preventDefault();
          const route = href.replace(/^#\/?/, '');
          this.navigate(route);
        }
      });
    }

    // Global Hash Link Click Delegator
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (!link) return;
      const href = link.getAttribute('href') || '';
      if (href.startsWith('#/')) {
        e.preventDefault();
        const route = href.replace(/^#\/?/, '');
        this.navigate(route);
      }
    });

    // Global Keybindings (⌘K -> Search Page)
    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        this.navigate('search');
      }
    });

    // Explain This Move Drawer Listeners
    document.getElementById('explainMoveBackdrop')?.addEventListener('click', () => this.closeExplainMove());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeExplainMove();
      }
    });

    // Setup Audio and AI Copilot Listeners
    this.setupAudioAndCopilot();
  }

  /* ==================== Signature Feature: Explain This Move Drawer ==================== */
  openExplainMove(symbol) {
    if (!this.explainMoveService) {
      this.explainMoveService = new ExplainMoveService(this.marketService);
    }
    const data = this.explainMoveService.explainMove(symbol, this.getAllArticles());
    this.renderExplainMoveDrawer(data);
  }

  closeExplainMove() {
    const drawer = document.getElementById('explainMoveDrawer');
    const backdrop = document.getElementById('explainMoveBackdrop');
    if (drawer) drawer.classList.add('hidden');
    if (backdrop) backdrop.classList.add('hidden');
  }

  switchExplainTab(tabId) {
    const drawer = document.getElementById('explainMoveDrawer');
    if (!drawer) return;
    const tabs = drawer.querySelectorAll('.explain-tab-btn');
    const panels = drawer.querySelectorAll('.explain-tab-panel');
    tabs.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
    panels.forEach(p => {
      p.classList.toggle('active', p.id === `tab-panel-${tabId}`);
    });
  }

  renderExplainMoveDrawer(d) {
    const drawer = document.getElementById('explainMoveDrawer');
    const backdrop = document.getElementById('explainMoveBackdrop');
    if (!drawer || !backdrop) return;

    drawer.innerHTML = `
      <!-- Fixed Modal Header -->
      <div class="explain-modal-header">
        <div class="explain-modal-header-top">
          <div class="explain-drawer-badge">
            <span>${this.uiIcon('pulse', 13)}</span>
            <span>TRINITY SIGNATURE INTELLIGENCE &bull; MARKET DYNAMICS</span>
          </div>
          <button class="explain-close-btn" onclick="window.trinityApp.closeExplainMove()" title="Close (Esc)">&times;</button>
        </div>

        <div class="explain-asset-bar">
          <div class="explain-asset-left">
            <div class="screener-asset-icon" style="width: 36px; height: 36px; font-size: 0.82rem;">${d.symbol.slice(0, 3)}</div>
            <div>
              <div class="explain-asset-sym">${d.symbol}</div>
              <div class="explain-asset-name">${d.name} &bull; <span class="explain-cat-badge">${d.category}</span></div>
            </div>
          </div>
          <div class="explain-asset-right">
            <div class="explain-asset-price">${d.value}</div>
            ${this.renderTrendBadge(d.change, d.positive)}
          </div>
        </div>

        <!-- Executive Summary Thesis Banner -->
        <div class="explain-thesis-box">
          <div class="explain-thesis-label">EXECUTIVE SUMMARY / MARKET THESIS</div>
          <p class="explain-thesis-text">${d.leadThesis}</p>
        </div>

        <!-- Segmented Tab Navigation -->
        <div class="explain-tabs-nav" role="tablist">
          <button class="explain-tab-btn active" data-tab="drivers" onclick="window.trinityApp.switchExplainTab('drivers')">
            Key Drivers <span class="tab-count-pill">${d.drivers ? d.drivers.length : 3}</span>
          </button>
          <button class="explain-tab-btn" data-tab="ripple" onclick="window.trinityApp.switchExplainTab('ripple')">
            Cross-Asset Ripple <span class="tab-count-pill">${d.crossAssetImpact ? d.crossAssetImpact.length : 3}</span>
          </button>
          <button class="explain-tab-btn" data-tab="evidence" onclick="window.trinityApp.switchExplainTab('evidence')">
            Evidence &amp; Sources
          </button>
          <button class="explain-tab-btn" data-tab="catalysts" onclick="window.trinityApp.switchExplainTab('catalysts')">
            Catalysts to Watch
          </button>
        </div>
      </div>

      <!-- Scrollable Tab Body Panels -->
      <div class="explain-modal-body">
        <!-- TAB 1: DRIVERS -->
        <div class="explain-tab-panel active" id="tab-panel-drivers">
          <div class="explain-panel-intro">Primary macro and micro drivers contributing to today's price action:</div>
          <div class="explain-drivers-list">
            ${d.drivers.map((drv, idx) => `
              <div class="explain-driver-card">
                <div class="driver-card-top">
                  <div class="driver-title-wrap">
                    <span class="driver-index-pill">#${idx + 1}</span>
                    <span class="driver-title">${drv.title}</span>
                  </div>
                  <div class="driver-badges-wrap">
                    <span class="driver-weight-badge">${drv.weight}</span>
                    <span class="driver-bias-badge ${drv.bias.toLowerCase()}">${drv.bias}</span>
                  </div>
                </div>
                <div class="driver-summary">${drv.summary}</div>
                <div class="driver-metric-row">
                  <span class="metric-dot">●</span>
                  <span class="metric-label">Telemetry Metric:</span>
                  <strong class="metric-val">${drv.metric}</strong>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- TAB 2: CROSS-ASSET RIPPLE -->
        <div class="explain-tab-panel" id="tab-panel-ripple">
          <div class="explain-panel-intro">Directional transmission and correlation impacts across correlated global markets:</div>
          <div class="explain-cross-asset-list">
            ${d.crossAssetImpact.map(c => `
              <div class="cross-asset-card">
                <div class="cross-asset-header">
                  <a href="#/ticker/${c.symbol}" class="cross-asset-link-pill" onclick="window.trinityApp.closeExplainMove()">
                    <span>${c.symbol}</span>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                  </a>
                  <span class="cross-asset-corr-badge">${c.correlation}</span>
                </div>
                <div class="cross-asset-desc">${c.impact}</div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- TAB 3: EVIDENCE LAYER -->
        <div class="explain-tab-panel" id="tab-panel-evidence">
          <div class="explain-panel-intro">Institutional verification framework distinguishing verified filings from telemetry and quantitative models:</div>
          <div class="explain-evidence-grid">
            <div class="evidence-block fact-block">
              <div class="evidence-block-head">
                <span class="evidence-badge fact">FACT</span>
                <span class="evidence-head-title">Regulatory &amp; Verified Filings</span>
              </div>
              <div class="evidence-block-body">${d.evidenceLayer.fact}</div>
            </div>

            <div class="evidence-block data-block">
              <div class="evidence-block-head">
                <span class="evidence-badge data">DATA</span>
                <span class="evidence-head-title">Order Book &amp; Telemetry Depth</span>
              </div>
              <div class="evidence-block-body">${d.evidenceLayer.data}</div>
            </div>

            <div class="evidence-block interpretation-block">
              <div class="evidence-block-head">
                <span class="evidence-badge interpretation">INTERPRETATION</span>
                <span class="evidence-head-title">Quantitative Desk Evaluation</span>
              </div>
              <div class="evidence-block-body">${d.evidenceLayer.interpretation}</div>
            </div>
          </div>

          ${d.evidenceLayer.citations && d.evidenceLayer.citations.length > 0 ? `
            <div class="explain-citations-section">
              <div class="citations-heading">SUPPORTING EDITORIAL DISPATCHES</div>
              <div class="citations-grid">
                ${d.evidenceLayer.citations.map(art => `
                  <a href="#/article/${art.slug || art.id}" class="citation-article-pill" onclick="window.trinityApp.closeExplainMove()">
                    <span class="citation-icon">${this.uiIcon('doc', 13)}</span>
                    <span class="citation-title">${art.title}</span>
                    <span class="citation-arrow">&rarr;</span>
                  </a>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        <!-- TAB 4: CATALYSTS -->
        <div class="explain-tab-panel" id="tab-panel-catalysts">
          <div class="explain-panel-intro">Forward-looking inflection points, macroeconomic prints, and trigger thresholds:</div>
          <div class="explain-catalysts-container">
            ${d.whatToWatch.map((w, idx) => `
              <div class="catalyst-card">
                <div class="catalyst-num">0${idx + 1}</div>
                <div class="catalyst-text">${w}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Fixed Modal Footer -->
      <div class="explain-modal-footer">
        <div class="explain-footer-meta">
          <span class="pulse-indicator"></span>
          <span>Telemetry Verified: <strong>${d.generatedAt || 'Real-Time'}</strong></span>
        </div>
        <div class="explain-footer-actions">
          <button class="btn-cancel-modal" onclick="window.trinityApp.closeExplainMove()">Dismiss</button>
          <a href="#/ticker/${d.symbol}" class="btn-primary-action" onclick="window.trinityApp.closeExplainMove()">
            <span>Open Full ${d.symbol} Terminal Quote</span>
            <span>&rarr;</span>
          </a>
        </div>
      </div>
    `;

    drawer.classList.remove('hidden');
    backdrop.classList.remove('hidden');
  }
}

// Instantiate immediately & export globally
const trinityApp = new TrinityMarketsApp();
if (typeof window !== 'undefined') {
  window.trinityApp = trinityApp;
}
export default trinityApp;
