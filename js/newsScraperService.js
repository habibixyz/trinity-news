/**
 * TRINITY MARKETS - Real-Time Financial Intelligence Ingestion Engine
 * Curates live market dispatches from CNBC, MarketWatch, TechCrunch Enterprise & CoinDesk.
 */

export const NEWS_CHANNELS = [
  {
    id: 'all',
    name: 'All Desks',
    tag: 'FINANCIAL WIRE',
    color: '#000000',
    badgeClass: 'badge-all'
  },
  {
    id: 'cnbc',
    name: 'CNBC Markets',
    tag: 'CNBC',
    color: '#000000',
    feedUrl: 'https://www.cnbc.com/id/10000664/device/rss/rss.html',
    avatar: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=120&auto=format&fit=crop&q=80',
    badgeClass: 'badge-cnbc',
    defaultCategory: 'Stocks & Equities'
  },
  {
    id: 'livemint',
    name: 'LiveMint Markets (India)',
    tag: 'DALAL ST',
    color: '#000000',
    feedUrl: 'https://www.livemint.com/rss/markets',
    avatar: 'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=120&auto=format&fit=crop&q=80',
    badgeClass: 'badge-marketwatch',
    defaultCategory: 'India'
  },
  {
    id: 'marketwatch',
    name: 'MarketWatch Top Stories',
    tag: 'MARKETWATCH',
    color: '#000000',
    feedUrl: 'https://feeds.content.dowjones.io/public/rss/mw_topstories',
    avatar: 'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=120&auto=format&fit=crop&q=80',
    badgeClass: 'badge-marketwatch',
    defaultCategory: 'Macro & Banking'
  },
  {
    id: 'techcrunch-vc',
    name: 'TechCrunch Venture & M&A',
    tag: 'VENTURE & VC',
    color: '#000000',
    feedUrl: 'https://techcrunch.com/category/venture/feed/',
    avatar: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=120&auto=format&fit=crop&q=80',
    badgeClass: 'badge-techcrunch',
    defaultCategory: 'Private Equity & VC'
  },
  {
    id: 'decrypt',
    name: 'Decrypt Crypto & Web3',
    tag: 'DECRYPT',
    color: '#000000',
    feedUrl: 'https://decrypt.co/feed',
    avatar: 'https://images.unsplash.com/photo-1621416894569-0f39ed31d247?w=120&auto=format&fit=crop&q=80',
    badgeClass: 'badge-coindesk',
    defaultCategory: 'Crypto & Digital Assets'
  },
  {
    id: 'cointelegraph',
    name: 'Cointelegraph',
    tag: 'COINTELEGRAPH',
    color: '#000000',
    feedUrl: 'https://cointelegraph.com/rss',
    avatar: 'https://images.unsplash.com/photo-1518546305927-5a555bb7020d?w=120&auto=format&fit=crop&q=80',
    badgeClass: 'badge-coindesk',
    defaultCategory: 'Crypto & Digital Assets'
  },
  {
    id: 'techcrunch-startups',
    name: 'TechCrunch Startups',
    tag: 'TECHCRUNCH',
    color: '#000000',
    feedUrl: 'https://techcrunch.com/category/startups/feed/',
    avatar: 'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=120&auto=format&fit=crop&q=80',
    badgeClass: 'badge-techcrunch',
    defaultCategory: 'Private Equity & VC'
  }
];

export class NewsScraperService {
  constructor(onUpdateCallback) {
    this.channels = NEWS_CHANNELS;
    this.articles = [];
    this.onUpdate = onUpdateCallback;
    this.isScraping = false;
    this.autoStream = true;
    this.streamInterval = null;
    this.lastScrapedTime = null;
    this.corsProxies = [
      url => `/api/wire?url=${encodeURIComponent(url)}`,
      url => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
      url => `https://corsproxy.io/?url=${encodeURIComponent(url)}`
    ];
  }

  start() {
    this.scrapeAllChannels(true);

    // Refresh live wire at most every 10 minutes (pauses when tab is hidden)
    if (this.autoStream) {
      if (this.streamInterval) clearInterval(this.streamInterval);
      this.streamInterval = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        this.scrapeAllChannels(true);
      }, 600_000);
      if (!this._visHandler && typeof document !== 'undefined') {
        this._visHandler = () => {
          if (!document.hidden && this.autoStream) {
            const age = this.lastScrapedTime ? (Date.now() - this.lastScrapedTime.getTime()) : Infinity;
            if (age >= 300_000) this.scrapeAllChannels(true);
          }
        };
        document.addEventListener('visibilitychange', this._visHandler);
      }
    }
  }

  stop() {
    if (this.streamInterval) {
      clearInterval(this.streamInterval);
      this.streamInterval = null;
    }
  }

  toggleAutoStream() {
    this.autoStream = !this.autoStream;
    if (this.autoStream) {
      this.start();
    } else {
      this.stop();
    }
    return this.autoStream;
  }

  async scrapeAllChannels(isBackground = false) {
    if (this.isScraping) return;
    if (isBackground && this.lastScrapedTime && (Date.now() - this.lastScrapedTime.getTime()) < 300_000) {
      return;
    }
    this.isScraping = true;

    if (this.onUpdate) {
      this.onUpdate(this.articles, { isScraping: true, isBackground });
    }

    const channelPromises = this.channels
      .filter(ch => ch.feedUrl)
      .map(ch => this.scrapeChannelWithFallback(ch));

    const results = await Promise.allSettled(channelPromises);
    const newArticles = [];

    results.forEach((res, idx) => {
      if (res.status === 'fulfilled' && Array.isArray(res.value)) {
        newArticles.push(...res.value);
      }
    });

    if (newArticles.length > 0) {
      // Deduplicate by title similarity
      const unique = [];
      const seenTitles = new Set();

      newArticles.forEach(item => {
        const cleanTitle = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
        if (!seenTitles.has(cleanTitle)) {
          seenTitles.add(cleanTitle);
          unique.push(item);
        }
      });

      // Sort by publication timestamp descending
      unique.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      this.articles = unique.slice(0, 50); // Increased from 10 to 50 for richer wire
      this.lastScrapedTime = new Date();
    }

    this.isScraping = false;
    if (this.onUpdate) {
      this.onUpdate(this.articles, {
        isScraping: false,
        isBackground,
        lastScraped: this.lastScrapedTime,
        newItemsCount: newArticles.length
      });
    }

    return this.articles;
  }

  async scrapeChannelWithFallback(channel) {
    for (const proxyGen of this.corsProxies) {
      try {
        const targetUrl = proxyGen(channel.feedUrl);
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6500);

        const res = await fetch(targetUrl, {
          signal: controller.signal,
          headers: { 'Accept': 'application/rss+xml, application/xml, text/xml; q=0.9, */*; q=0.8' }
        });
        clearTimeout(timeoutId);

        if (!res.ok) continue;
        const xmlText = await res.text();
        const parsed = this.parseRssXml(xmlText, channel);
        if (parsed && parsed.length > 0) {
          return parsed;
        }
      } catch (err) {
        // try next proxy
      }
    }
    return [];
  }

  parseRssXml(xmlString, channel) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlString, 'text/xml');
      const items = Array.from(doc.querySelectorAll('item, entry')).slice(0, 5); // 5 items per channel

      return items.map((itemNode, idx) => {
        const title = this.getNodeText(itemNode, ['title']) || 'Financial Market Update';
        const link = this.getNodeAttrOrText(itemNode, 'link') || '#';
        const rawDesc = this.getNodeText(itemNode, ['description', 'summary', 'content']) || '';
        const cleanDesc = this.stripHtml(rawDesc).slice(0, 220);
        const pubDateStr = this.getNodeText(itemNode, ['pubDate', 'published', 'dc\\:date', 'date']);
        const pubDate = pubDateStr ? new Date(pubDateStr) : new Date();

        const category = this.inferFinancialCategory(title, cleanDesc, channel.defaultCategory);
        const image = this.extractImage(category, title, idx);

        return {
          id: `live-${channel.id}-${Date.now()}-${idx}`,
          title: this.cleanEntities(title),
          subtitle: cleanDesc ? `${this.cleanEntities(cleanDesc)}...` : 'Real-time financial intelligence feed dispatch.',
          category: category,
          region: 'Institutional Wire',
          author: {
            name: 'TRINITY Editorial Desk',
            role: `${channel.name} Wire Correspondent`,
            avatar: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=150&auto=format&fit=crop&q=80'
          },
          date: this.formatTimeAgo(pubDate),
          timestamp: pubDate.getTime(),
          readTime: '3 min read',
          image: image,
          url: link,
          source: channel.name,
          channelId: channel.id,
          channelTag: channel.tag,
          badgeClass: channel.badgeClass,
          isLiveScraped: true,
          takeaways: [
            "Verified real-time institutional financial intelligence stream.",
            "Cross-market liquidity and pricing impact monitored continuously."
          ],
          content: `
            <div style="padding: 0.75rem 1rem; border-left: 3px solid var(--text-primary); background: var(--bg-surface); margin-bottom: 1.5rem; font-family: var(--font-mono); font-size: 0.75rem; letter-spacing: 0.05em; color: var(--text-secondary); text-transform: uppercase;">
              ⚡ Live Wire Dispatch · Ingested via ${channel.name} Financial Wire
            </div>
            <p class="lead-para">${this.cleanEntities(cleanDesc || title)}</p>
            <p>This market dispatch was ingested in real time as breaking telemetry from the <strong>${channel.name}</strong> news wire. As part of our TRINITY Executive curation protocol, our analysts continuously monitor primary liquidity rails, corporate filings, and global regulatory mandates.</p>
            <div class="scraped-source-callout">
              <span class="source-icon">📊</span>
              <div>
                <strong>Primary Financial Source:</strong> ${channel.name}<br>
                <a href="${link}" target="_blank" rel="noopener noreferrer" class="scraped-external-link">Read the primary regulatory / wire filing on ${channel.name} ↗</a>
              </div>
            </div>
          `
        };
      });
    } catch (e) {
      return [];
    }
  }

  inferFinancialCategory(title, desc, fallbackCat = 'Stocks & Equities') {
    const text = `${title} ${desc}`.toLowerCase();
    if (text.includes('real estate') || text.includes('property') || text.includes('reit') || text.includes('housing') || text.includes('mortgage') || text.includes('commercial')) {
      return 'Commercial Real Estate';
    }
    if (text.includes('crypto') || text.includes('bitcoin') || text.includes('ethereum') || text.includes('blockchain') || text.includes('token') || text.includes('solana') || text.includes('btc') || text.includes('eth')) {
      return 'Crypto & Digital Assets';
    }
    if (text.includes('venture') || text.includes('private equity') || text.includes('startup') || text.includes('funding') || text.includes('series') || text.includes('m&a') || text.includes('acquisition') || text.includes('deal')) {
      return 'Private Equity & VC';
    }
    if (text.includes('fed') || text.includes('treasury') || text.includes('inflation') || text.includes('central bank') || text.includes('rate') || text.includes('yield') || text.includes('dollar') || text.includes('debt') || text.includes('macro')) {
      return 'Macro & Banking';
    }
    return fallbackCat;
  }

  getNodeText(parent, tagNames) {
    for (const tag of tagNames) {
      const el = parent.querySelector(tag);
      if (el && el.textContent) return el.textContent.trim();
    }
    return '';
  }

  getNodeAttrOrText(parent, tagName) {
    const el = parent.querySelector(tagName);
    if (!el) return '';
    return el.getAttribute('href') || el.textContent.trim() || '';
  }

  extractImage(category, title, idx) {
    // Use copyright-safe editorial photography aligned with category & headline
    const text = `${title || ''}`.toLowerCase();
    if (/\b(bitcoin|ethereum|crypto|solana|blockchain|token|btc|eth|stablecoin|defi)\b/.test(text) || category === 'Crypto & Digital Assets') {
      const pool = [
        'https://images.unsplash.com/photo-1621416894569-0f39ed31d247?w=800&auto=format&fit=crop&q=80',
        'https://images.unsplash.com/photo-1518546305927-5a555bb7020d?w=800&auto=format&fit=crop&q=80',
        'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=800&auto=format&fit=crop&q=80',
        'https://cdn.stocksnap.io/img-thumbs/960w/BCEODSCQHF.jpg',
        'https://live.staticflickr.com/4520/37723569205_d8aaef512f_b.jpg',
        'https://live.staticflickr.com/4578/37893852474_f78ae54a12_b.jpg',
        'https://live.staticflickr.com/977/41713888251_a1faa3b85e_b.jpg',
        'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvaXM3OTAyLWltYWdlLWt3eXM4bm1rLmpwZw.jpg'
      ];
      return pool[idx % pool.length];
    }
    if (/\b(ai|artificial intelligence|nvidia|chip|semiconductor|openai|anthropic|cloud|robot|data center)\b/.test(text) || category === 'AI & Frontier Tech') {
      const pool = [
        'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&auto=format&fit=crop&q=80',
        'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=800&auto=format&fit=crop&q=80',
        'https://cdn.stocksnap.io/img-thumbs/960w/PUWNNLCU1C.jpg',
        'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL3B4NzE4NTktaW1hZ2Uta3d2djc0czIuanBn.jpg',
        'https://cdn.stocksnap.io/img-thumbs/960w/WUBMLJRYEK.jpg',
        'https://live.staticflickr.com/65535/55501146373_053b565cb9_b.jpg'
      ];
      return pool[idx % pool.length];
    }
    if (category === 'Commercial Real Estate') {
      return 'https://live.staticflickr.com/2944/15388333746_25b28c2b3d_b.jpg';
    }
    if (category === 'Private Equity & VC') {
      const pePool = [
        'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=800&auto=format&fit=crop&q=80',
        'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=800&auto=format&fit=crop&q=80',
        'https://cdn.stocksnap.io/img-thumbs/960w/I6XJM4PDE1.jpg'
      ];
      return pePool[idx % pePool.length];
    }
    if (category === 'Macro & Banking') {
      const macroPool = [
        'https://images.unsplash.com/photo-1501167786227-4cba60f6d58f?w=800&auto=format&fit=crop&q=80',
        'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?w=800&auto=format&fit=crop&q=80',
        'https://live.staticflickr.com/65535/49179572796_49dec043dc_b.jpg',
        'https://live.staticflickr.com/4722/26224196568_bde2f2ee10_b.jpg',
        'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA5L2xvYzIwMjE3NTYwNTMtaW1hZ2UuanBn.jpg'
      ];
      return macroPool[idx % macroPool.length];
    }

    const defaults = [
      'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800&auto=format&fit=crop&q=80',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbnMxODE5LWltYWdlLWt3dnduMWU2LmpwZw.jpg',
      'https://live.staticflickr.com/44/132198746_a2f53e2ee1_b.jpg',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHg3Njc0NzEtaW1hZ2Uta3d5b2toOGIuanBn.jpg'
    ];
    return defaults[idx % defaults.length];
  }

  stripHtml(html) {
    return html.replace(/<[^>]*>?/gm, '').replace(/\s+/g, ' ').trim();
  }

  cleanEntities(text) {
    return text
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/&#8217;/g, "'")
      .replace(/&#8216;/g, "'")
      .replace(/&#8220;/g, '"')
      .replace(/&#8221;/g, '"')
      .replace(/&#8212;/g, '—')
      .replace(/&#8211;/g, '–');
  }

  formatTimeAgo(date) {
    const seconds = Math.floor((new Date() - date) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  getArticles() {
    return this.articles;
  }
}
