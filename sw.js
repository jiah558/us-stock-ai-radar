/* Service worker: app shell cache-first, data network-first (so new daily JSON shows up immediately, old ones work offline). */
const VERSION = 'radar-v10-index-history';
const SHELL = ['./', 'index.html', 'panorama/', 'panorama/panorama.css', 'panorama/panorama.js', 'assets/app.css', 'assets/app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'icons/favicon.svg', 'icons/favicon.ico', 'icons/icon-maskable-512.png',
  'assets/fonts/MaShanZheng-Regular-wordmark.woff2', 'assets/fonts/ZCOOLKuaiLe-Regular-wordmark.woff2', 'assets/fonts/ZCOOLXiaoWei-Regular-wordmark.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/data/')) {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); return r; }).catch(() => caches.match(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
