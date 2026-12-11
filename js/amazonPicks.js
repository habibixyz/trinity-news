/**
 * TRINITY9 — Curated Amazon Associates Contextual Picks (Tag: trinitynine-21)
 * Clean, non-intrusive product recommendations matched strictly to relevant editorial topics.
 */

export const AMAZON_DISCLOSURE = 'As an Amazon Associate, TRINITY9 earns from qualifying purchases at no extra cost to you.';

export const AMAZON_PICKS = [
  // Finance & Investing Books
  {
    id: 'psychology-of-money',
    title: 'The Psychology of Money',
    subtitle: 'Morgan Housel on wealth behavior & compounding',
    cta: 'View on Amazon',
    badge: 'RECOMMENDED READING',
    url: 'https://link.amazon/B0h6ef3tp',
    icon: 'book',
    group: 'finance-book'
  },
  {
    id: 'lets-talk-money',
    title: "Let's Talk Money",
    subtitle: "Monika Halan's practical guide for Indian savers & investors",
    cta: 'View on Amazon',
    badge: 'RECOMMENDED READING',
    url: 'https://link.amazon/B0jcfT0bp',
    icon: 'book',
    group: 'finance-book'
  },
  {
    id: 'coffee-can-investing',
    title: 'Coffee Can Investing',
    subtitle: 'Saurabh Mukherjea on long-term Indian bluechips',
    cta: 'View on Amazon',
    badge: 'RECOMMENDED READING',
    url: 'https://link.amazon/B03p125NR',
    icon: 'book',
    group: 'finance-book'
  },
  {
    id: 'intelligent-investor',
    title: 'The Intelligent Investor',
    subtitle: 'Benjamin Graham’s timeless value investing classic',
    cta: 'View on Amazon',
    badge: 'RECOMMENDED READING',
    url: 'https://link.amazon/B01IlloJa',
    icon: 'book',
    group: 'finance-book'
  },

  // Apple, Laptops, Monitors & Workstation Tech
  {
    id: 'macbook-air-m5',
    title: 'Apple MacBook Air 13" (M5)',
    subtitle: '16GB RAM, 512GB SSD & built-in Apple Intelligence',
    cta: 'Check on Amazon',
    badge: 'FEATURED HARDWARE',
    url: 'https://link.amazon/B0g6DNRCI',
    icon: 'laptop',
    group: 'apple-laptop'
  },
  {
    id: 'macbook-neo-a18',
    title: 'Apple MacBook Neo 13" (A18 Pro)',
    subtitle: 'Lightweight 13" Apple AI laptop with 256GB SSD',
    cta: 'Check on Amazon',
    badge: 'FEATURED HARDWARE',
    url: 'https://link.amazon/B0evKkRTE',
    icon: 'laptop',
    group: 'apple-laptop'
  },
  {
    id: 'ipad-air-m4',
    title: 'Apple iPad Air 11" (M4)',
    subtitle: 'Liquid Retina display, Wi-Fi 7 & all-day battery',
    cta: 'Check on Amazon',
    badge: 'FEATURED HARDWARE',
    url: 'https://link.amazon/B0iT1bIcW',
    icon: 'tablet',
    group: 'apple-tablet'
  },
  {
    id: 'rtx-3050-gpu',
    title: 'MSI GeForce RTX 3050 6GB GPU',
    subtitle: 'Dual-fan NVIDIA graphics card for PC & local AI tasks',
    cta: 'Check on Amazon',
    badge: 'COMPUTE HARDWARE',
    url: 'https://link.amazon/B0agf4FpL',
    icon: 'gpu',
    group: 'gpu'
  },
  {
    id: 'mx-master-3s',
    title: 'Logitech MX Master 3S Mouse',
    subtitle: 'Quiet wireless mouse built for multi-screen productivity',
    cta: 'Check on Amazon',
    badge: 'DESK SETUP PICK',
    url: 'https://link.amazon/B0aoJpI5P',
    icon: 'mouse',
    group: 'workstation'
  },
  {
    id: 'sandisk-ssd',
    title: 'SanDisk Extreme Portable SSD',
    subtitle: 'Rugged high-speed external NVMe storage backup',
    cta: 'Check on Amazon',
    badge: 'STORAGE PICK',
    url: 'https://link.amazon/B06DI6i16',
    icon: 'ssd',
    group: 'storage'
  },
  {
    id: 'lg-ultrafine-4k',
    title: 'LG UltraFine 4K Monitor',
    subtitle: 'Sharp IPS color display for multi-chart & research desks',
    cta: 'Check on Amazon',
    badge: 'WORKSTATION DISPLAY',
    url: 'https://link.amazon/B07f93mpW',
    icon: 'monitor',
    group: 'monitor'
  },
  {
    id: 'dell-27-4k',
    title: 'Dell 27" 4K IPS Monitor',
    subtitle: 'Crisp UHD clarity for spreadsheets, code & market screens',
    cta: 'Check on Amazon',
    badge: 'WORKSTATION DISPLAY',
    url: 'https://link.amazon/B02aj9ngM',
    icon: 'monitor',
    group: 'monitor'
  },

  // Auto & Road Essentials
  {
    id: 'qubo-dashcam',
    title: 'Qubo Car Dashcam Pro (4K)',
    subtitle: 'Dual-channel wide-angle road recorder for Indian highways',
    cta: 'View on Amazon',
    badge: 'AUTO ESSENTIAL',
    url: 'https://link.amazon/B03h59Oo5',
    icon: 'dashcam',
    group: 'auto-gear'
  },
  {
    id: 'qubo-inflator',
    title: 'Qubo Digital Tyre Inflator',
    subtitle: 'Compact auto shut-off portable air compressor for cars',
    cta: 'View on Amazon',
    badge: 'AUTO ESSENTIAL',
    url: 'https://link.amazon/B082SdED1',
    icon: 'inflator',
    group: 'auto-gear'
  },
  {
    id: 'michelin-inflator',
    title: 'Michelin Digital Tyre Inflator',
    subtitle: 'Precision programmable tyre pump for SUVs & highway drives',
    cta: 'View on Amazon',
    badge: 'AUTO ESSENTIAL',
    url: 'https://link.amazon/B09z8ZsjJ',
    icon: 'inflator',
    group: 'auto-gear'
  }
];

const SENSITIVE_BLOCK_RE = /\b(killed|dead|death|deaths|dies|died|fatal|raped|murder|suicide|bomb|terror|massacre|tragedy|disaster|accident|ambulance|mourns|scam|scams|fraud|racket|rackets|arrested|scandal|scandals|espionage|pleads guilty)\b/i;

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stableIndex(key, len) {
  let h = 0;
  const s = String(key || '0');
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % Math.max(1, len);
}

function getPickById(id) {
  return AMAZON_PICKS.find(p => p.id === id) || null;
}

function getIconSvg(type) {
  const stroke = '#10b981';
  switch (type) {
    case 'book':
      return `<svg width="36" height="36" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="9" y="8" width="30" height="32" rx="4" fill="#111827" stroke="${stroke}" stroke-width="2"/><path d="M16 8V40" stroke="#34d399" stroke-width="1.8"/><line x1="21" y1="18" x2="33" y2="18" stroke="#6ee7b7" stroke-width="2" stroke-linecap="round"/><line x1="21" y1="24" x2="31" y2="24" stroke="#34d399" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'laptop':
      return `<svg width="36" height="36" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="10" y="11" width="28" height="20" rx="3" fill="#111827" stroke="${stroke}" stroke-width="2"/><path d="M6 34H42L39 38H9L6 34Z" fill="#1f2937" stroke="#34d399" stroke-width="1.6"/></svg>`;
    case 'tablet':
      return `<svg width="36" height="36" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="12" y="7" width="24" height="34" rx="4" fill="#111827" stroke="${stroke}" stroke-width="2"/><circle cx="24" cy="36" r="1.8" fill="#34d399"/></svg>`;
    case 'monitor':
      return `<svg width="36" height="36" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="7" y="9" width="34" height="23" rx="3" fill="#111827" stroke="${stroke}" stroke-width="2"/><path d="M18 39H30M24 32V39" stroke="#34d399" stroke-width="2" stroke-linecap="round"/><path d="M14 25L20 19L25 23L34 15" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'gpu':
      return `<svg width="36" height="36" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="6" y="13" width="36" height="22" rx="4" fill="#111827" stroke="${stroke}" stroke-width="2"/><circle cx="17" cy="24" r="6" stroke="#34d399" stroke-width="2"/><circle cx="31" cy="24" r="6" stroke="#34d399" stroke-width="2"/></svg>`;
    case 'ssd':
      return `<svg width="36" height="36" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="14" y="8" width="20" height="32" rx="5" fill="#111827" stroke="${stroke}" stroke-width="2"/><circle cx="24" cy="16" r="3" fill="#34d399"/><line x1="19" y1="30" x2="29" y2="30" stroke="#6ee7b7" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'mouse':
      return `<svg width="36" height="36" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="15" y="8" width="18" height="32" rx="9" fill="#111827" stroke="${stroke}" stroke-width="2"/><line x1="24" y1="14" x2="24" y2="21" stroke="#34d399" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    case 'dashcam':
    case 'inflator':
    default:
      return `<svg width="36" height="36" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="7" y="15" width="34" height="19" rx="4" fill="#111827" stroke="${stroke}" stroke-width="2"/><circle cx="16" cy="34" r="4" fill="#050507" stroke="#34d399" stroke-width="2"/><circle cx="32" cy="34" r="4" fill="#050507" stroke="#34d399" stroke-width="2"/></svg>`;
  }
}

/**
 * Matches ONLY strictly relevant stories so recommendations blend cleanly into editorial flow.
 * Returns null if the article is sensitive, breaking tragedy, or has no authentic product fit.
 */
export function matchAmazonPick(article) {
  if (!article) return null;
  const slug = (article.categorySlug || '').toLowerCase();
  const key = article.slug || article.id || article.title || '0';
  const bodySnippet = String(article.content || '').replace(/<[^>]+>/g, ' ').slice(0, 600);
  const fullText = `${article.title || ''} ${article.subtitle || ''} ${bodySnippet}`;
  const headlineText = `${article.title || ''} ${article.subtitle || ''}`;

  if (SENSITIVE_BLOCK_RE.test(headlineText)) return null;

  // 1. Auto & Mobility desk -> Dashcam & Digital Tyre Inflators
  if (slug === 'auto' || /\b(suv|ev|electric vehicle|kia|mazda|mercedes|hyundai|maruti|tata motors|car insurance|highway|expressway|dashcam|tyre|tire)\b/i.test(headlineText)) {
    if (/\b(tire|tyre|inflator|suv)\b/i.test(fullText)) {
      const inflators = [getPickById('michelin-inflator'), getPickById('qubo-inflator')].filter(Boolean);
      return inflators[stableIndex(key, inflators.length)];
    }
    const autoPool = [getPickById('qubo-dashcam'), getPickById('qubo-inflator'), getPickById('michelin-inflator')].filter(Boolean);
    return autoPool[stableIndex(key, autoPool.length)];
  }

  // 2. Specific Apple Hardware, MacBook, iPad, Workstation Tech & GPU
  if (/\b(ipad|tablet)\b/i.test(headlineText)) {
    return getPickById('ipad-air-m4');
  }
  if (/\b(macbook|apple intelligence|apple laptop|apple silicon|m4|m5|iphone|apple hardware)\b/i.test(headlineText)) {
    const macs = [getPickById('macbook-air-m5'), getPickById('macbook-neo-a18'), getPickById('ipad-air-m4')].filter(Boolean);
    return macs[stableIndex(key, macs.length)];
  }
  if (/\b(gpu|gpus|rtx|geforce|graphics card|pc gaming|gaming pc|ai hardware|ai chip|chips|semiconductor|desktop|workstation)\b/i.test(headlineText) && !/\b(stock|shares|wall street|earnings|sec|10-q|stock price)\b/i.test(headlineText)) {
    return getPickById('rtx-3050-gpu');
  }
  if (/\b(cloud storage|backup|ssd|hard drive|portable drive|creator|video editing)\b/i.test(headlineText)) {
    return getPickById('sandisk-ssd');
  }
  if (/\b(monitor|display|remote work|workstation|developer|coding|software|productivity|email app|workspace|desk|charting)\b/i.test(headlineText) && (slug === 'ai-and-frontier-tech' || slug === 'education-and-careers')) {
    const deskGear = [getPickById('mx-master-3s'), getPickById('lg-ultrafine-4k'), getPickById('dell-27-4k')].filter(Boolean);
    return deskGear[stableIndex(key, deskGear.length)];
  }

  // 3. Personal Finance, Mutual Funds, Pay Commission, Debt, Investing Psychology & Buffett
  if (/\b(warren buffett|berkshire|value investing|intelligent investor)\b/i.test(fullText)) {
    return getPickById('intelligent-investor');
  }
  if (/\b(mutual fund|amfi|sip|8th pay commission|basic pay|pension|crorepati|indian investor|retail investor|nifty|sensex)\b/i.test(headlineText) && /\b(sip|mutual fund|savings|pay commission|millionaire|household wealth|retire|debt|compounding)\b/i.test(fullText)) {
    const indiaBooks = [getPickById('lets-talk-money'), getPickById('coffee-can-investing')].filter(Boolean);
    return indiaBooks[stableIndex(key, indiaBooks.length)];
  }
  if (/\b(debt|millionaire|personal finance|household wealth|saving money|savings|retirement|financial freedom|ira|mortgage payoff|mba|graduate|career|portfolio staple)\b/i.test(headlineText)) {
    const books = [getPickById('psychology-of-money'), getPickById('lets-talk-money'), getPickById('intelligent-investor')].filter(Boolean);
    return books[stableIndex(key, books.length)];
  }

  return null;
}

export function renderAmazonPartnerCard(item) {
  if (!item) return '';
  return `
    <aside class="partner-tool-card amazon-pick-card" aria-label="Recommended on Amazon">
      <div class="partner-tool-top">
        <span class="partner-badge">${esc(item.badge || 'RECOMMENDED PICK')} &bull; AMAZON.IN</span>
        <a href="/disclaimer.html" class="partner-disclosure-link">Affiliate Disclosure</a>
      </div>
      <div class="partner-tool-body">
        <div class="partner-tool-thumb" aria-hidden="true">${getIconSvg(item.icon)}</div>
        <div class="partner-tool-copy">
          <div class="partner-tool-title">${esc(item.title)}</div>
          <p class="partner-tool-desc">${esc(item.subtitle)}. ${AMAZON_DISCLOSURE}</p>
        </div>
        <a href="${esc(item.url)}" target="_blank" rel="sponsored noopener noreferrer" class="partner-cta-btn">
          ${esc(item.cta || 'View on Amazon')} &rarr;
        </a>
      </div>
    </aside>
  `;
}

export function renderWealthBooksShelf() {
  const books = AMAZON_PICKS.filter(p => p.group === 'finance-book');
  if (!books.length) return '';
  return `
    <section class="wealth-panel amazon-books-shelf" aria-label="Recommended Wealth & Investing Books" style="margin-top:1.5rem;">
      <div class="wealth-panel-header" style="margin-bottom:0.85rem;">
        <div>
          <h2 class="wealth-panel-title">Essential Wealth &amp; Investing Books</h2>
          <p class="wealth-panel-sub">${AMAZON_DISCLOSURE}</p>
        </div>
        <span class="partner-badge">CURATED READING &bull; AMAZON.IN</span>
      </div>
      <div class="amazon-shelf-grid">
        ${books.map(b => `
          <a href="${esc(b.url)}" target="_blank" rel="sponsored noopener noreferrer" class="amazon-shelf-card">
            <div class="amazon-shelf-icon" aria-hidden="true">${getIconSvg(b.icon)}</div>
            <div class="amazon-shelf-copy">
              <div class="amazon-shelf-title">${esc(b.title)}</div>
              <div class="amazon-shelf-sub">${esc(b.subtitle)}</div>
              <span class="amazon-shelf-cta">View on Amazon &rarr;</span>
            </div>
          </a>
        `).join('')}
      </div>
    </section>
  `;
}
