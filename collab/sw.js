/* Service worker dell'app Collaboratori: tiene in cache solo la "shell" per aprirla anche offline.
   I dati (collaboratori.json, loghi) passano da api.github.com e non vengono mai messi in cache qui.
   Cambia VERSION quando aggiorni i file dell'app. */
const VERSION = "collab-v2.2.0";
const SHELL = ["./", "index.html", "base.css", "style.css", "app.js", "manifest.json", "icons/icon-180.png", "icons/icon-192.png", "icons/favicon-32.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.includes("/collab/")) return;
  e.respondWith(caches.open(VERSION).then((cache) =>
    fetch(e.request.url, { cache: "no-cache" })
      .then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; })
      .catch(() => cache.match(e.request, { ignoreSearch: true }))
  ));
});
