/**
 * TRINITY9 — Self-Healing Service Worker
 * Clears legacy stale caches (e.g., trinity9-v19) and lets the browser/CDN
 * handle network fetches directly so CSS/JS never break due to cache mismatches.
 */

const CACHE_NAME = 'trinity9-v28-clean';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return Promise.resolve();
        })
      )
    ).then(() => self.clients.claim())
  );
});

// Do not intercept fetch requests — prevents ERR_FAILED or stale CSS/HTML mismatches.
self.addEventListener('fetch', () => {
  return;
});
