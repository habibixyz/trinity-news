/**
 * TRINITY NEWS — Google AdSense & Monetization Service
 * Supports live Google AdSense units (Leaderboard, Right Rail 300x250 / 300x600,
 * In-Feed Native, and In-Article) with a clean preview mode when unconfigured.
 */

import { CONFIG } from './config.js';

class AdService {
  constructor() {
    this.scriptInjected = false;
  }

  getConfig() {
    const ls = (k, fallback = '') => {
      try {
        return (localStorage.getItem(k) || '').trim() || fallback;
      } catch {
        return fallback;
      }
    };
    const defaults = CONFIG.ADSENSE || {};
    return {
      pubId: ls('trinity_adsense_pub_id', defaults.PUB_ID || ''),
      slots: {
        leaderboard: ls('trinity_adsense_slot_leaderboard', defaults.SLOT_LEADERBOARD || ''),
        railTop: ls('trinity_adsense_slot_rail_top', defaults.SLOT_RAIL_TOP || ''),
        railSticky: ls('trinity_adsense_slot_rail_sticky', defaults.SLOT_RAIL_STICKY || ''),
        infeed: ls('trinity_adsense_slot_infeed', defaults.SLOT_INFEED || ''),
        inarticle: ls('trinity_adsense_slot_inarticle', defaults.SLOT_INARTICLE || '')
      }
    };
  }

  isConfigured() {
    const { pubId } = this.getConfig();
    return Boolean(pubId && /^ca-pub-\d{10,20}$/i.test(pubId));
  }

  ensureAdSenseScript() {
    if (this.scriptInjected || typeof document === 'undefined') return;
    const { pubId } = this.getConfig();
    if (!pubId || !/^ca-pub-\d{10,20}$/i.test(pubId)) return;

    const existing = document.querySelector('script[data-trinity-adsense="true"]');
    if (existing) {
      this.scriptInjected = true;
      return;
    }

    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.trinityAdsense = 'true';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(pubId)}`;
    document.head.appendChild(script);
    this.scriptInjected = true;
  }

  /**
   * Returns HTML string for an ad slot (useful inside template literals like in-feed / in-article)
   */
  getSlotHtml(slotType) {
    const cfg = this.getConfig();
    const slotId = cfg.slots[slotType] || '';
    const live = this.isConfigured() && slotId;

    const metaMap = {
      leaderboard: { label: 'Advertisement • 728×90 Leaderboard', cls: 'leaderboard', format: 'horizontal' },
      railTop: { label: 'Advertisement • 300×250 Display', cls: 'rect-300x250', format: 'rectangle' },
      railSticky: { label: 'Advertisement • 300×600 Sticky Rail', cls: 'sky-300x600', format: 'vertical' },
      infeed: { label: 'Sponsored • In-Feed Native Ad', cls: 'infeed', format: 'fluid' },
      inarticle: { label: 'Advertisement • In-Article Unit', cls: 'infeed', format: 'fluid' }
    };
    const meta = metaMap[slotType] || metaMap.railTop;

    if (live) {
      this.ensureAdSenseScript();
      const layoutAttr = slotType === 'inarticle' ? 'data-ad-layout="in-article"' : '';
      return `
        <div class="ad-label-badge">Advertisement</div>
        <ins class="adsbygoogle"
             style="display:block;width:100%;"
             data-ad-client="${cfg.pubId}"
             data-ad-slot="${slotId}"
             data-ad-format="${meta.format}"
             ${layoutAttr}
             data-full-width-responsive="true"></ins>
      `;
    }

    return `
      <div class="ad-label-badge">Advertisement</div>
      <div class="ad-placeholder-box ${meta.cls}">
        <span style="font-weight: 700; color: var(--text-secondary);">${meta.label}</span>
        <span style="font-size: 0.65rem;">Google AdSense Ready Slot (${slotType})</span>
        <a href="#/settings" class="ad-placeholder-link">Configure AdSense Publisher ID &rarr;</a>
      </div>
    `;
  }

  /**
   * Renders an ad slot into a DOM element by ID or element reference, and activates adsbygoogle if live.
   */
  renderInto(target, slotType) {
    const el = typeof target === 'string' ? document.getElementById(target) : target;
    if (!el) return;
    el.innerHTML = this.getSlotHtml(slotType);
    this.pushAds();
  }

  pushAds() {
    if (!this.isConfigured() || typeof window === 'undefined') return;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // AdSense script still loading or blocked by adblocker
    }
  }
}

export const adService = new AdService();
