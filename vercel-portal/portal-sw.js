/* v482: عامل خدمة البوابة — يحفظ صفحة البوابة وأيقوناتها على الهاتف حتى تفتح بلا اتصال.
   الصفحة: الشبكة أولًا (4 ثوانٍ) ثم النسخة المحفوظة. طلبات البيانات (Supabase) لا تمر من هنا؛ تحفظها الصفحة نفسها. */
var CACHE = 'tp-shell-v482c';
var SHELL = ['/index.html', '/portal.webmanifest', '/portal-icon-192.png', '/portal-icon-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all(SHELL.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('tp-shell-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request; if (req.method !== 'GET') return;
  var url = new URL(req.url); if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate' || url.pathname === '/index.html') {
    e.respondWith(new Promise(function (resolve) {
      var done = false, fromCache = function () { return caches.open(CACHE).then(function (c) { return c.match('/index.html'); }); };
      var timer = setTimeout(function () { fromCache().then(function (r) { if (r && !done) { done = true; resolve(r); } }); }, 4000);
      fetch(req).then(function (r) {
        if (r && r.ok) { var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put('/index.html', cp); }); }
        if (!done) { done = true; clearTimeout(timer); resolve(r); }
      }).catch(function () {
        fromCache().then(function (r) { if (!done) { done = true; clearTimeout(timer); resolve(r || Response.error()); } });
      });
    }));
    return;
  }
  if (SHELL.indexOf(url.pathname) >= 0) {
    e.respondWith(caches.open(CACHE).then(function (c) { return c.match(url.pathname).then(function (hit) { return hit || fetch(req).then(function (r) { if (r.ok) c.put(url.pathname, r.clone()); return r; }); }); }));
  }
});
