/* =========================================================
   Service worker dell'app Filamenti
   CONFIGURAZIONE: cambia VERSION quando aggiorni i file dell'app,
   così il telefono scarica subito la versione nuova.
   - Tiene in cache SOLO la "shell" (pagina, stile, script, icone).
   - I dati (filamenti.json, catalogo.json) passano da api.github.com
     e non vengono mai toccati qui: l'app li legge sempre freschi e
     usa la sua copia salvata solo se sei offline.
   ========================================================= */
const VERSION = "filamenti-v1.0.0";
const SHELL = [
  "./", "index.html", "style.css", "app.js", "manifest.json",
  "icons/default-180.png", "icons/dark-180.png", "icons/default-192.png", "icons/favicon-32.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;       // GitHub API e altri siti: mai in cache
  if (!url.pathname.includes("/admin/")) return;                                       // dati del sito (filamenti.json): sempre dalla rete
  if (url.pathname.endsWith(".json") && !url.pathname.endsWith("manifest.json")) return; // catalogo.json ecc.: dalla rete
  // Shell: risposta subito dalla cache, aggiornamento in sottofondo (stale-while-revalidate)
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; }).catch(() => cached);
    return cached || net;
  }));
});
