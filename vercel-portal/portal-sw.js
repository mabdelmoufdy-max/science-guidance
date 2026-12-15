/* v488: صفحة البوابة فقط من الجهاز أولًا، والتحقق من الهوية والبيانات داخل التطبيق. */
var CACHE = 'tp-shell-v490';
var SHELL = ['/logo-v488.webp', '/index.html', '/portal.webmanifest', '/portal-icon-192.png', '/portal-icon-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all(SHELL.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('tp-shell-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request; if (req.method !== 'GET') return;
  var url = new URL(req.url); if (url.origin !== self.location.origin) return;
  if (url.pathname === '/index.html') {
    var fresh = fetch(req, { cache: 'no-cache' }).then(async function (r) {
      if (r.ok && (r.headers.get('content-type') || '').includes('text/html')) {
        var copy = r.clone();
        try { await (await caches.open(CACHE)).put('/index.html', copy); } catch (_) {}
      }
      return r;
    });
    e.waitUntil(fresh.catch(function () {}));
    e.respondWith(caches.open(CACHE).then(function (c) { return c.match('/index.html'); })
      .catch(function () { return null; }).then(function (hit) { return hit || fresh; }));
    return;
  }
  if (SHELL.indexOf(url.pathname) >= 0) {
    e.respondWith(caches.open(CACHE).then(function (c) { return c.match(url.pathname).then(function (hit) { return hit || fetch(req).then(function (r) { if (r.ok) c.put(url.pathname, r.clone()); return r; }); }); }));
  }
});
