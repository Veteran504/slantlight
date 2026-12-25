// Written by tools/stamp.js. Keeps the whole game on the device, so it opens without a connection.
const VERSION = 'slantlight-0c67ad33f79f';
// Asked for by version, so that a server in the middle of an update can't hand out an old file as a new one.
const FILES = ["./","css/style.css","font/LICENSE.txt","font/ysabeau.woff2","icon-192.png","icon-512.png","icon-round.png","icon.svg","index.html","js/app.js","js/codec.js","js/daily.js","js/dates.js","js/early.js","js/flowers.js","js/game.js","js/generator.js","js/lessons.js","js/maker.js","js/practice.js","js/puzzles.js","js/record.js","js/rules.js","js/solver.js","js/themes.js","js/view.js","manifest.webmanifest"];
addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f + '?' + VERSION, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('slantlight-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
