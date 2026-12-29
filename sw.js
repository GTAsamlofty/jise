/* Offline cache for Jise. Same-origin files only; nothing else is fetched. */
const CACHE = "jise-v10";
const FILES = [
  "./", "index.html", "app.css", "app.js", "manifest.webmanifest",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => (k.startsWith("deliverables-") || k.startsWith("jise-")) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Serve from the cache straight away, refresh the cached copy in the background.
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const hit = await cache.match(req, { ignoreSearch: true }) ||
        (req.mode === "navigate" ? await cache.match("index.html") : undefined);
      const fresh = fetch(req).then(res => {
        if (res.ok && res.type === "basic") cache.put(req, res.clone());
        return res;
      }).catch(() => hit);
      if (hit) { e.waitUntil(fresh); return hit; }
      return fresh;
    })
  );
});
