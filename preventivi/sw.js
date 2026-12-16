/* ZRNSTUDIO · Gestionale — funziona anche offline */
const CACHE = "zrn-gestionale-v9";
const SHELL = ["./", "index.html", "style.css?v=9", "app.js?v=9", "pdf.js?v=9", "fiscale.js?v=9", "manifest.json", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "../fonts.css"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  // Rete prima (aggiornamenti subito), cache se offline
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
