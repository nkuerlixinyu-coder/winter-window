/* 让网页可以“添加到主屏幕”，并且看过的照片没网也能打开。
   文字、代码每次都先从网上取最新的（改了 content.js 马上生效），断网时才用存着的那份；
   照片、字体不会变，看过一次就存下来。实况视频不缓存（太大）。 */
const SHELL = 'xmas-shell-v4', MEDIA = 'xmas-media-v1';
const CORE = ['./', 'index.html', 'css/main.css', 'css/fonts.css', 'js/content.js', 'data/memories.js', 'js/core.js', 'js/audio.js',
  'js/glass.js', 'js/sky.js', 'js/snow.js', 'js/tree.js', 'js/globe.js', 'js/viewer.js', 'js/sparkler.js', 'js/letter.js',
  'js/advent.js', 'js/gate.js', 'js/main.js', 'js/extras.js', 'manifest.webmanifest', 'assets/icons/icon-192.png',
  'js/story.js', 'js/xmas.js', 'js/flake.js', 'js/cracker.js', 'assets/img/dot.png', 'assets/img/dot@2x.png'];
// earlier names of these caches (before they had the xmas- prefix)
const OLD = ['shell-v1', 'shell-v2', 'media-v1'];

self.addEventListener('install', (e) => {
  // if the new copy cannot be made complete, this version does not take over (the old one keeps working)
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // only this site's own old caches; anything else on the same address is left alone
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && k !== MEDIA && (k.indexOf('xmas-') === 0 || OLD.includes(k))).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || r.headers.has('range')) return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  if (/\.(mov|mp4|m4v|webm)$/i.test(u.pathname)) return;
  const immutable = /\/assets\/(media|fonts|img|icons)\//.test(u.pathname);
  if (immutable) {
    e.respondWith(caches.open(MEDIA).then((c) => c.match(r).then((hit) => hit || fetch(r).then((res) => {
      if (res.ok && res.status === 200) e.waitUntil(c.put(r, res.clone()));
      return res;
    }))));
    return;
  }
  // network first: always the newest words; the saved copy only when offline.
  // only a page load falls back to the page itself — a missing script must not get HTML instead
  e.respondWith(fetch(r).then((res) => {
    if (res.ok && res.status === 200) { const copy = res.clone(); e.waitUntil(caches.open(SHELL).then((c) => c.put(r, copy))); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then((hit) => hit || (r.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
