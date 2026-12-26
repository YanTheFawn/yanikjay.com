// Keeps the whole app on the device so it opens without a connection.
// Change VERSION with every release; the new copy takes over the next time the app opens.
const VERSION = 'kanji-7';
const FILES = [
  './', 'style.css', 'manifest.webmanifest',
  'app.mjs', 'deck.mjs', 'sound.mjs', 'stage.mjs', 'story.mjs', 'strokes.mjs',
  'data/audio.mjs', 'data/kanji.mjs', 'data/signs.mjs', 'data/strokes-data.mjs', 'vendor/ts-fsrs.mjs',
  'fonts/instrument-sans.woff2', 'fonts/instrument-serif.woff2', 'fonts/klee-one.woff2',
  'signs/em11-close.jpg', 'signs/em11.jpg', 'signs/exit3-close.jpg', 'signs/exit3.jpg', 'signs/kabukicho-1-close.jpg', 'signs/kabukicho-2-close.jpg', 'signs/kabukicho-3-close.jpg', 'signs/kabukicho-4-close.jpg', 'signs/kabukicho-5-close.jpg', 'signs/kabukicho-6-close.jpg', 'signs/kabukicho-7-close.jpg', 'signs/kabukicho-8-close.jpg', 'signs/kabukicho.jpg', 'signs/nrt7-close.jpg', 'signs/nrt7.jpg', 'signs/rd3-close.jpg', 'signs/rd3.jpg', 'signs/sjs2-close.jpg', 'signs/sjs2.jpg', 'signs/south1-close.jpg', 'signs/south1.jpg', 'signs/tyo3-close.jpg', 'signs/tyo3.jpg', 'signs/tyo6-close.jpg', 'signs/tyo6.jpg',
  'icon-180.png', 'icon-192.png', 'icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES.map((file) => new Request(file, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((name) => /^kanji-\d/.test(name) && name !== VERSION).map((name) => caches.delete(name)))).then(() => self.clients.claim()));
});
// The newest copy when online, the saved one when not.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  // Voice clips are named by their content and never change. sound.mjs fills their cache.
  if (event.request.url.endsWith('.mp3')) {
    event.respondWith(caches.match(event.request).then((saved) => saved ?? fetch(event.request)));
    return;
  }
  event.respondWith(fetch(event.request).then((response) => {
    if (response.ok) { const copy = response.clone(); event.waitUntil(caches.open(VERSION).then((cache) => cache.put(event.request, copy))); }
    return response;
  }).catch(() => caches.match(event.request, {ignoreSearch: true}).then((saved) => saved ?? Response.error())));
});
