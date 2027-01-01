/* Offline shell: cache-first for the app files. DRAFT. */
const CACHE = 'fd-shell-0.1.12-draft-b3';
const SHELL = ['./', 'index.html', 'app.css', 'core.js', 'soil-library.js', 'lookup-batch2.js', 'lookup-fault120.js', 'lookup-code-era.js', 'lookup-hottub.js', 'lookup-ui.js', 'compare-model.js', 'compare-ui.js', 'ring-placement.js', 'db.js', 'zip.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'docs/Pool_Shock_Site_Field_Testing_Guide.pdf', 'docs/pool-heatmap.html'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(url => fetch(new Request(url, { cache: 'reload' })).then(res => {
    if (!res.ok) throw new Error('shell fetch failed');
    return c.put(url, res);
  })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    const path = new URL(req.url).pathname;
    if (/\.pdf$/i.test(path) || /pool-heatmap\.html$/i.test(path)) {
      e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
      return;
    }
    e.respondWith(caches.match('index.html').then(r => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
    return res;
  })));
});
