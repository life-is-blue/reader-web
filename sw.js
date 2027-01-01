/**
 * Reader Lightweight Service Worker (v2.2 — Multi-Origin & Subpath Safe)
 * - Cache-first for immutable hashed static assets (.js, .css, .woff2, .svg)
 * - Cache-first for opened article JSONs
 * - Network-first for HTML navigation
 */

const SHELL_CACHE = 'reader-shell-v3';
const ARTICLE_CACHE = 'reader-articles-v3';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(['./', './manifest.webmanifest', './icon.svg'])).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== ARTICLE_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.includes('/api/private/') || url.pathname.includes('/api/admin/')) {
    return;
  }

  if (/\.(?:js|css|woff2|svg|png|webp|ico)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) =>
        hit ||
        fetch(req).then((resp) => {
          if (resp.ok) {
            const copy = resp.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return resp;
        })
      )
    );
    return;
  }

  if (url.pathname.includes('/api/articles/')) {
    event.respondWith(
      caches.open(ARTICLE_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const resp = await fetch(req);
        if (resp.ok) cache.put(req, resp.clone()).catch(() => {});
        return resp;
      })
    );
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp.ok) {
            const copy = resp.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./')))
    );
  }
});
