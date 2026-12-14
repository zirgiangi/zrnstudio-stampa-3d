/* =========================================================
   ZRNSTUDIO · App Filamenti (/admin/)
   Web app installabile che legge e scrive filamenti.json e
   admin/catalogo.json direttamente sul repository GitHub.
   Nessun framework, nessuna build: si carica così com'è.
   ========================================================= */
"use strict";

/* =========================================================
   CONFIGURAZIONE
   ========================================================= */
const CONFIG = {
  owner: "zirgiangi",
  repo: "zrnstudio-stampa-3d",
  branch: "main",
  fileFilamenti: "filamenti.json",
  fileCatalogo: "admin/catalogo.json",
  fileChangelog: "admin/catalogo-changelog.json",
  workflow: "aggiorna-catalogo.yml",
  siteUrl: "https://zirgiangi.github.io/zrnstudio-stampa-3d/",
  version: "1.0.19",
  maxSpools: 10,
  defaultWeightG: 1000,
  undoSeconds: 6,
};

/* Etichette degli stati (identiche al sito) */
const STOCK_LABELS = { good: "Buona scorta", low: "In esaurimento", full: "Quasi pieno", half: "Circa 500 g", sealed: "Sigillata" };
const STOCK_STATES = Object.keys(STOCK_LABELS);

/* Finiture: codice salvato nel catalogo → nome mostrato (nell'ordine dei gruppi) */
const FINISHES = [
  ["glossy", "Lucido"], ["matte", "Opaco (Matte)"], ["silk", "Silk / Seta"], ["metal", "Metallizzato"],
  ["sparkle", "Glitter / Sparkle"], ["marble", "Marmo"], ["wood", "Legno"], ["cf", "Carbonio (CF)"],
  ["transparent", "Trasparente"], ["translucent", "Traslucido"], ["glow", "Fosforescente (Glow)"],
  ["dual", "Bicolore / Tricolore"], ["gradient", "Multicolore / Gradient"], ["galaxy", "Galaxy"],
  ["color-change", "Termocromico / cambia colore"],
];
const FINISH_LABEL = Object.fromEntries(FINISHES);

/* Varianti dell'icona dell'app (file in icons/) */
const ICONS = [
  ["default", "Predefinita"], ["dark", "Scura"], ["clear-light", "Trasparente chiara"],
  ["clear-dark", "Trasparente scura"], ["tinted-light", "Tinta chiara"], ["tinted-dark", "Tinta scura"],
];

/* =========================================================
   PICCOLI AIUTI
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o));
const nowIso = () => new Date().toISOString();
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const slug = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const normKey = (s) => String(s || "").toUpperCase().replace(/[-_/]/g, " ").replace(/\s+/g, " ").trim();
const uid = () => "f-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmtDate = (iso) => { if (!iso) return "mai"; const d = new Date(iso); return isNaN(d) ? "—" : d.toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" }); };
const fmtDateTime = (iso) => { const d = new Date(iso); return isNaN(d) ? "—" : d.toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
const ago = (iso) => {
  const s = (Date.now() - new Date(iso)) / 1000; if (!(s >= 0)) return "";
  if (s < 60) return "adesso"; if (s < 3600) return Math.round(s / 60) + " min fa";
  if (s < 86400) return Math.round(s / 3600) + " h fa"; return fmtDate(iso);
};
const ICON = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  chev: '<svg class="a-cell__chev" viewBox="0 0 9 15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m1.5 1.5 6 6-6 6"/></svg>',
  back: '<svg viewBox="0 0 12 21" width="12" height="21" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:12px;height:21px"><path d="M10 2 2 10.5 10 19"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
  ext: '<svg class="a-cell__chev" viewBox="0 0 14 14" style="width:13px;height:13px" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 2h7v7M12 2 3 11"/></svg>',
};

/* Memoria del telefono (localStorage), protetta: Safari privato può dare errori */
const store = {
  get(k, d = null) { try { const v = localStorage.getItem("zrn." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("zrn." + k, JSON.stringify(v)); } catch { /* spazio pieno o privato */ } },
  del(k) { try { localStorage.removeItem("zrn." + k); } catch { /* niente */ } },
};
const repoCfg = () => ({ owner: store.get("owner", CONFIG.owner), repo: store.get("repo", CONFIG.repo), branch: store.get("branch", CONFIG.branch) });

/* Feedback aptico: su iPhone (Safari 18+) cliccare un interruttore nascosto produce un "tic" */
function haptic() {
  try { if (navigator.vibrate) navigator.vibrate(8); } catch { /* niente */ }
  try { const h = $("#haptic"); if (h) h.click(); } catch { /* niente */ }
}

/* =========================================================
   COLORI E ICONA BOBINA
   ========================================================= */
function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})/i.exec(hex || ""); if (!m) return null;
  const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255];
}
function luminance(hex) { // luminanza relativa 0–1 (WCAG)
  const rgb = hexToRgb(hex); if (!rgb) return 0.5;
  const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const isLight = (hex) => luminance(hex) > 0.72;
/* Stesso controllo del sito per il bordo delle barre in dark mode */
const isDarkSite = (hex) => { const rgb = hexToRgb(hex); if (!rgb) return false; return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] < 60; };

/* HTML dell'icona bobina: color = hex o "clear"; finish opzionale; hexes per bicolore/gradient */
function spoolHTML({ color, light, finish, hexes, label, cls = "" }) {
  const clear = color === "clear" || finish === "transparent" || finish === "translucent" && !hexToRgb(color);
  let c = "spool" + (cls ? " " + cls : ""), style = "";
  if (clear && (color === "clear" || finish === "transparent")) c += " spool--clear";
  else {
    style = "--c:" + esc(color || "#c7c7cc") + ";";
    if (light || isLight(color)) c += " spool--light";
    if (finish === "translucent") c += " spool--clear";
    else if ((finish === "dual" || finish === "gradient") && hexes && hexes.length > 1) {
      const g = finish === "dual"
        ? hexes.map((h, i) => `${h} ${(i * 100) / hexes.length}% ${((i + 1) * 100) / hexes.length}%`).join(",")
        : hexes.concat(hexes[0]).join(",");
      c += " spool--multi"; style += "--g:" + esc(g) + ";";
    } else if (finish === "gradient") { c += " spool--multi"; style += "--g:" + esc([color, "#ff6b6b", "#ffd93d", "#6bcB77", "#4d96ff", color].join(",")) + ";"; }
    else if (finish === "color-change") { c += " spool--change"; if (hexes && hexes[1]) style += "--c2:" + esc(hexes[1]) + ";"; }
    else if (["silk", "metal", "sparkle", "marble", "wood", "cf", "glow", "galaxy", "matte"].includes(finish)) c += " spool--" + finish;
  }
  return `<span class="${c}" style="${style}" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}></span>`;
}

/* Stato calcolato dalla percentuale (come concordato) */
function stateFor(pct, sealed) {
  if (sealed) return "sealed";
  if (pct <= 20) return "low";
  if (pct <= 44) return "good";
  if (pct <= 60) return "half";
  return "full";
}

/* =========================================================
   CARD DEL SITO (stesso HTML di index.html, per l'anteprima)
   ========================================================= */
const STOCK_DEFAULT_PCT = { low: 10, good: 40, half: 50, full: 85, sealed: 100 };
function siteCardHTML(m) {
  const clear = m.color === "clear";
  const spoolClass = clear ? "spool spool--clear" : "spool" + (m.light ? " spool--light" : "");
  const colorVar = clear ? "" : "--c:" + esc(m.color) + ";";
  const fillMod = clear ? " stock__fill--clear" : m.light ? " stock__fill--light" : isDarkSite(m.color) ? " stock__fill--dark" : "";
  const multi = m.stock.length > 1;
  const stocks = m.stock.map((st, i) => {
    const s = st.s; const label = st.label || STOCK_LABELS[s];
    let pct = st.pct != null ? st.pct : STOCK_DEFAULT_PCT[s];
    pct = Math.max(0, Math.min(100, Math.round(pct)));
    const who = multi ? "Bobina " + (i + 1) + ": " : "";
    return '<div class="stock"><div class="stock__top" aria-hidden="true"><span class="stock__pct">~' + pct + '%</span><span class="stock__pct-label">' +
      (multi ? "bobina " + (i + 1) : "rimasto") + '</span></div><div class="stock__bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct +
      '" aria-label="' + esc(who + label + ", circa " + pct + "% rimasto") + '"><div class="stock__fill' + fillMod + '" style="' + colorVar + "--w:" + Math.max(pct, 3) +
      '%"></div></div><span class="badge badge--' + esc(s) + '">' + esc(label) + "</span></div>";
  }).join("");
  return '<li class="card mat is-visible" data-type="' + esc(m.type) + '"><span class="' + spoolClass + '" style="' + colorVar + '" role="img" aria-label="Colore bobina: ' + esc(m.name) + '"></span>' +
    '<h3 class="mat__name">' + (m.name.includes(" - ")
      ? '<span class="mat__type">' + esc(m.name.split(" - ")[0]) + ' -</span> <span class="mat__color">' + esc(m.name.split(" - ").slice(1).join(" - ")) + "</span>"
      : esc(m.name)) + '</h3><span class="mat__brand">' + esc(m.brand) + "</span>" + (m.note ? '<span class="mat__note">' + esc(m.note) + "</span>" : "") +
    '<div class="stocks">' + stocks + "</div></li>";
}

/* =========================================================
   STATO DELL'APP
   ========================================================= */
const state = {
  token: store.get("token", ""),
  filamenti: store.get("cache.filamenti", []),
  sha: null,
  catalog: store.get("cache.catalogo", null),
  changelog: store.get("cache.changelog", null),
  tab: "home",
  filter: "Tutti",
  query: "",
  selecting: false,
  selected: new Set(),
  queue: store.get("queue", []),
  online: navigator.onLine,
  lastCommit: null,
};

/* =========================================================
   GITHUB API
   ========================================================= */
class GhError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra || {}; } }

async function gh(path, opts = {}) {
  const { owner, repo } = repoCfg();
  const url = "https://api.github.com" + path.replace("{repo}", `repos/${owner}/${repo}`);
  let res;
  try {
    res = await fetch(url, {
      method: opts.method || "GET", cache: "no-store",
      headers: { Authorization: "Bearer " + state.token, Accept: opts.accept || "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(opts.body ? { "Content-Type": "application/json" } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) { throw new GhError(0, "offline"); }
  if (res.status === 204) return null;
  const txt = await res.text();
  if (!res.ok) {
    let msg = txt; try { msg = JSON.parse(txt).message || txt; } catch { /* testo */ }
    throw new GhError(res.status, msg, { rateLeft: res.headers.get("x-ratelimit-remaining"), needs: res.headers.get("x-accepted-github-permissions") });
  }
  if (opts.accept && opts.accept.includes("raw")) return txt;
  try { return JSON.parse(txt); } catch { return txt; }
}
/* Spiegazione degli errori in italiano */
function errText(e) {
  if (!(e instanceof GhError)) return (e && e.message) || "Qualcosa è andato storto.";
  if (e.status === 0) return "Sei offline: tengo la modifica e riprovo appena torna la rete.";
  if (e.status === 401) return "Il token non è valido o è scaduto: aggiornalo in Impostazioni.";
  if (e.status === 403 && e.extra.rateLeft === "0") return "GitHub dice che ho fatto troppe richieste: riprovo tra qualche minuto.";
  if (e.status === 403) return "Il token non ha il permesso di scrivere (serve Contents: Read and write).";
  if (e.status === 404) return "Non trovo il repository o il file: controlla repository, branch e accesso del token.";
  if (e.status === 409 || e.status === 422) return "Il file è cambiato nel frattempo: riprovo con la versione nuova.";
  if (e.status >= 500) return "GitHub non risponde bene in questo momento: riprovo più tardi.";
  return "Errore GitHub " + e.status + ": " + e.message;
}
const isRetryable = (e) => e instanceof GhError && (e.status === 0 || e.status >= 500 || (e.status === 403 && e.extra.rateLeft === "0"));

/* Base64 ⇄ testo UTF-8 (a pezzi, per file grandi) */
function b64encode(str) {
  const bytes = new TextEncoder().encode(str); let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64decode(b64) {
  const bin = atob(b64.replace(/\s/g, "")); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
/* Legge un file JSON del repo: { sha, json }. Per i file oltre 1 MB usa la versione "raw". */
async function readFile(path, ref) {
  const { branch } = repoCfg();
  const q = `?ref=${encodeURIComponent(ref || branch)}&_=${Date.now()}`;
  const meta = await gh(`/{repo}/contents/${path}${q}`);
  let text = meta.content && meta.encoding === "base64" ? b64decode(meta.content) : null;
  if (text == null || text === "") text = await gh(`/{repo}/contents/${path}${q}`, { accept: "application/vnd.github.raw+json" });
  return { sha: meta.sha, json: JSON.parse(text) };
}
async function writeFile(path, obj, message, sha) {
  const { branch } = repoCfg();
  const body = { message, content: b64encode(JSON.stringify(obj, null, 2) + "\n"), branch };
  if (sha) body.sha = sha;
  const r = await gh(`/{repo}/contents/${path}`, { method: "PUT", body });
  return { sha: r.content.sha, commit: r.commit };
}
const listFrom = (doc) => (Array.isArray(doc) ? doc : (doc && (doc.filamenti || doc.materials)) || []);

/* =========================================================
   MODIFICHE AI FILAMENTI (operazioni, annulla, coda offline)
   ========================================================= */
/* Applica un'operazione a una lista e restituisce la lista nuova */
function applyOp(list, op) {
  let L = clone(list);
  const at = (id) => L.findIndex((x) => x.id === id);
  switch (op.kind) {
    case "add": { const i = at(op.item.id); if (i >= 0) L[i] = op.item; else L.splice(op.index == null ? L.length : Math.min(op.index, L.length), 0, op.item); break; }
    case "update": { const i = at(op.item.id); if (i >= 0) L[i] = op.item; else L.push(op.item); break; }
    case "delete": L = L.filter((x) => !op.ids.includes(x.id)); break;
    case "restore": op.items.slice().sort((a, b) => a.index - b.index).forEach(({ item, index }) => { if (at(item.id) < 0) L.splice(Math.min(index, L.length), 0, item); }); break;
    case "reorder": { const pos = new Map(op.ids.map((id, i) => [id, i])); L.sort((a, b) => (pos.has(a.id) ? pos.get(a.id) : 1e9) - (pos.has(b.id) ? pos.get(b.id) : 1e9)); break; }
    case "replace": L = clone(op.list); break;
    default: throw new Error("Operazione sconosciuta");
  }
  return L;
}
/* Operazione inversa, per "Annulla" */
function inverseOp(op, before) {
  const msg = "Filamenti: annullata modifica — " + op.message.replace(/^Filamenti:\s*/, "");
  switch (op.kind) {
    case "add": return { kind: "delete", ids: [op.item.id], message: msg };
    case "update": { const prev = before.find((x) => x.id === op.item.id); return prev ? { kind: "update", item: prev, message: msg } : null; }
    case "delete": return { kind: "restore", items: before.map((item, index) => ({ item, index })).filter((x) => op.ids.includes(x.item.id)), message: msg };
    case "reorder": return { kind: "reorder", ids: before.map((x) => x.id), message: msg };
    case "replace": return { kind: "replace", list: before, message: msg };
    default: return null;
  }
}
/* Controlli prima di salvare */
function validate(list) {
  const seen = new Map();
  list.forEach((f, i) => {
    const where = `“${f.name || "filamento " + (i + 1)}”`;
    if (!f.id) f.id = uid();
    ["type", "name", "brand", "color"].forEach((k) => { if (!f[k] || typeof f[k] !== "string") throw new Error(`Manca il campo ${k} in ${where}.`); });
    if (!Array.isArray(f.stock) || !f.stock.length) throw new Error(`${where} non ha nessuna bobina.`);
    f.stock.forEach((s) => {
      if (!STOCK_STATES.includes(s.s)) throw new Error(`Stato non valido in ${where}.`);
      if (typeof s.pct !== "number" || s.pct < 0 || s.pct > 100) throw new Error(`La rimanenza di ${where} deve essere tra 0 e 100.`);
    });
    const key = f.brand.trim().toLowerCase() + "|" + f.name.trim().toLowerCase();
    if (seen.has(key)) throw new Error(`${where} di ${f.brand} c'è due volte.`);
    seen.set(key, true);
  });
  JSON.parse(JSON.stringify(list)); // deve restare JSON valido
}

let saving = Promise.resolve();
/* Esegue una modifica: subito sullo schermo, poi su GitHub (in fila, una per volta) */
function doOp(op, { undo = true, toastText } = {}) {
  const before = clone(state.filamenti);
  let next;
  try { next = applyOp(before, op); validate(next); } catch (e) { alertBox("Non posso salvare", e.message); return false; }
  state.filamenti = next; store.set("cache.filamenti", next); renderHome();
  op.qid = uid(); op.at = nowIso();
  state.queue.push(op); store.set("queue", state.queue);
  const inv = undo ? inverseOp(op, before) : null;
  if (inv) toast(toastText || "Fatto.", { action: "Annulla", onAction: () => doOp(inv, { undo: false, toastText: "Annullato." }) });
  flushQueue();
  return true;
}
/* Manda a GitHub le modifiche in attesa, una alla volta */
function flushQueue() {
  saving = saving.then(async () => {
    while (state.queue.length) {
      if (!state.token) return;
      const op = state.queue[0];
      try { await commitOp(op); state.queue.shift(); store.set("queue", state.queue); renderBanner(); }
      catch (e) {
        renderBanner();
        if (isRetryable(e)) { if (e.status !== 0) toast(errText(e), { err: true }); return; }
        // errore non risolvibile riprovando: tolgo la modifica dalla coda e ricarico i dati veri
        state.queue.shift(); store.set("queue", state.queue);
        toast(errText(e) || e.message, { err: true, sticky: e.status === 401 || e.status === 403 });
        if (e.status === 401 || e.status === 403) { state.queue.unshift(op); store.set("queue", state.queue); renderBanner(); return; }
        await loadFilamenti().catch(() => {});
      }
    }
  });
  return saving;
}
/* Scrive una modifica sul repo: legge l'ultima versione (SHA), riapplica, salva; se il file è cambiato, riprova */
async function commitOp(op) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const remote = await readFile(CONFIG.fileFilamenti);
    const next = applyOp(listFrom(remote.json), op);
    validate(next);
    const doc = { version: 1, updatedAt: nowIso(), filamenti: next };
    try {
      const r = await writeFile(CONFIG.fileFilamenti, doc, op.message, remote.sha);
      state.sha = r.sha;
      // se nel frattempo non ci sono altre modifiche in coda, allineo lo schermo alla versione salvata
      if (state.queue.length <= 1) { state.filamenti = next; store.set("cache.filamenti", next); renderHome(); }
      watchPublish(doc.updatedAt);
      return r;
    } catch (e) {
      if ((e.status === 409 || e.status === 422) && attempt < 3) { await sleep(400 * (attempt + 1)); continue; }
      throw e;
    }
  }
}
/* Controlla il file pubblicato su GitHub Pages finché non contiene la modifica */
let publishTimer = null;
function watchPublish(updatedAt) {
  state.lastCommit = updatedAt;
  toast("Salvato. Il sito si aggiorna tra 1–2 minuti.");
  clearTimeout(publishTimer);
  const t0 = Date.now();
  const check = async () => {
    if (state.lastCommit !== updatedAt) return;
    try {
      const r = await fetch(CONFIG.siteUrl + CONFIG.fileFilamenti + "?v=" + Date.now(), { cache: "no-store" });
      const d = await r.json();
      if (d && d.updatedAt && new Date(d.updatedAt) >= new Date(updatedAt)) { toast("Il sito è aggiornato ✓"); return; }
    } catch { /* riprovo */ }
    if (Date.now() - t0 < 6 * 60 * 1000) publishTimer = setTimeout(check, 15000);
  };
  publishTimer = setTimeout(check, 30000);
}
addEventListener("online", () => { state.online = true; renderBanner(); flushQueue(); });
addEventListener("offline", () => { state.online = false; renderBanner(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && state.queue.length) flushQueue(); });

/* Messaggi dei commit */
const pctList = (f) => f.stock.map((s) => s.pct + "%").join(" + ");
function stockMessage(prev, next) {
  return `Filamenti: aggiornata rimanenza ${next.name} (${pctList(prev)} → ${pctList(next)})`;
}

/* =========================================================
   CARICAMENTO DATI
   ========================================================= */
async function loadFilamenti() {
  const r = await readFile(CONFIG.fileFilamenti);
  state.sha = r.sha;
  let list = listFrom(r.json);
  let fixed = false;
  list.forEach((f) => { if (!f.id) { f.id = uid(); fixed = true; } });
  // se ci sono modifiche ancora in coda, le riapplico sopra ai dati veri
  state.queue.forEach((op) => { try { list = applyOp(list, op); } catch { /* ignoro */ } });
  state.filamenti = list; store.set("cache.filamenti", list);
  renderHome();
  return fixed;
}
async function loadCatalog() {
  const [c, l] = await Promise.allSettled([readFile(CONFIG.fileCatalogo), readFile(CONFIG.fileChangelog)]);
  if (c.status === "fulfilled") { state.catalog = c.value.json; state.catSha = c.value.sha; store.set("cache.catalogo", state.catalog); }
  if (l.status === "fulfilled") { state.changelog = l.value.json; store.set("cache.changelog", state.changelog); }
  if (state.tab === "catalog") renderCatalog();
}
async function refreshAll(showToast) {
  try { await Promise.all([loadFilamenti(), loadCatalog()]); if (showToast) toast("Aggiornato."); flushQueue(); }
  catch (e) { toast(e.status === 0 ? "Sei offline: ti mostro l'ultima copia salvata." : errText(e), { err: e.status !== 0 }); }
}

/* =========================================================
   INTERFACCIA: toast, alert, menu azioni
   ========================================================= */
function toast(text, { action, onAction, err, sticky } = {}) {
  const box = $("#toasts");
  const el = document.createElement("div");
  el.className = "a-toast" + (err ? " a-toast--err" : "");
  el.setAttribute("role", err ? "alert" : "status");
  el.innerHTML = `<span>${esc(text)}</span>` + (action ? `<button type="button">${esc(action)}</button>` : sticky ? `<button type="button">OK</button>` : "");
  const close = () => { el.classList.add("is-out"); setTimeout(() => el.remove(), 300); };
  const b = $("button", el); if (b) b.addEventListener("click", () => { close(); if (onAction) onAction(); });
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  if (!sticky) setTimeout(close, (action ? CONFIG.undoSeconds : 3.2) * 1000);
  return close;
}
function alertBox(title, text, buttons = [{ label: "OK", strong: true }]) {
  return new Promise((resolve) => {
    const w = document.createElement("div"); w.className = "a-alert-wrap";
    w.innerHTML = `<div class="a-alert" role="alertdialog" aria-modal="true" aria-labelledby="al-t"><div class="a-alert__body"><h3 id="al-t">${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ""}</div>` +
      `<div class="a-alert__btns${buttons.length > 2 ? " a-alert__btns--col" : ""}">${buttons.map((b, i) => `<button type="button" data-i="${i}" class="${b.strong ? "is-strong" : ""} ${b.danger ? "is-danger" : ""}">${esc(b.label)}</button>`).join("")}</div></div>`;
    w.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; w.remove(); resolve(buttons[+b.dataset.i].value ?? +b.dataset.i); });
    document.body.appendChild(w); $("button.is-strong, button", w).focus();
  });
}
const confirmBox = (title, text, ok = "OK", danger = false) =>
  alertBox(title, text, [{ label: "Annulla", value: false }, { label: ok, value: true, strong: !danger, danger }]);
function actionSheet(title, items) {
  return new Promise((resolve) => {
    const w = document.createElement("div"); w.className = "a-asheet-wrap";
    w.innerHTML = `<div class="a-asheet" role="dialog" aria-modal="true"><div class="a-asheet__group">${title ? `<div class="a-asheet__title">${esc(title)}</div>` : ""}` +
      items.map((it, i) => `<button type="button" data-i="${i}" class="${it.danger ? "is-danger" : ""}">${esc(it.label)}</button>`).join("") +
      `</div><div class="a-asheet__group a-asheet__cancel"><button type="button" data-i="-1">Annulla</button></div></div>`;
    const done = (v) => { w.remove(); resolve(v); };
    w.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) { if (e.target === w) done(null); return; } const i = +b.dataset.i; done(i < 0 ? null : items[i]); });
    document.body.appendChild(w); $("button", w).focus();
  });
}

/* =========================================================
   FOGLI (sheet) CON PAGINE INTERNE
   ========================================================= */
function openSheet({ title, left = { label: "Annulla" }, right, auto = false, onClose, canClose }) {
  const scrim = document.createElement("div"); scrim.className = "a-scrim";
  const el = document.createElement("div"); el.className = "a-sheet" + (auto ? " a-sheet--auto" : "");
  el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
  el.innerHTML = `<div class="a-sheet__grab" aria-hidden="true"></div><div class="a-stack"></div>`;
  document.body.append(scrim, el);
  const stack = $(".a-stack", el);
  const pages = [];
  let closed = false;
  const api = {
    el,
    async close(force) {
      if (closed) return; if (!force && canClose && !(await canClose())) return;
      closed = true; el.classList.remove("is-on"); scrim.classList.remove("is-on");
      setTimeout(() => { el.remove(); scrim.remove(); }, reduceMotion ? 10 : 450);
      document.removeEventListener("keydown", onKey);
      if (onClose) onClose();
    },
    /* Aggiunge una pagina (la prima è quella principale) */
    push({ title, left, right, body }) {
      const pg = document.createElement("div"); pg.className = "a-page" + (pages.length ? " is-right" : "");
      pg.innerHTML = `<div class="a-sheet__head"><div></div><h2></h2><div></div></div><div class="a-sheet__body"></div>`;
      const head = $(".a-sheet__head", pg);
      $("h2", head).textContent = title || "";
      const mkBtn = (cfg, slot) => {
        const holder = head.children[slot]; holder.innerHTML = "";
        if (!cfg) return null;
        const b = document.createElement("button"); b.type = "button"; b.className = "a-barbtn" + (cfg.strong ? " a-barbtn--strong" : "");
        b.innerHTML = cfg.html || esc(cfg.label); if (cfg.aria) b.setAttribute("aria-label", cfg.aria);
        b.addEventListener("click", () => cfg.fn ? cfg.fn() : slot === 0 ? (pages.length > 1 ? api.pop() : api.close()) : null);
        holder.appendChild(b); holder.style.justifySelf = slot === 0 ? "start" : "end"; return b;
      };
      const page = { el: pg, body: $(".a-sheet__body", pg), leftBtn: mkBtn(left, 0), rightBtn: mkBtn(right, 2) };
      if (body) { if (typeof body === "string") page.body.innerHTML = body; else page.body.appendChild(body); }
      stack.appendChild(pg);
      const prev = pages[pages.length - 1];
      pages.push(page);
      if (prev) requestAnimationFrame(() => requestAnimationFrame(() => { pg.classList.remove("is-right"); prev.el.classList.add("is-left"); }));
      el.setAttribute("aria-label", title || "");
      return page;
    },
    pop() {
      if (pages.length < 2) return api.close();
      const pg = pages.pop(); const prev = pages[pages.length - 1];
      pg.el.classList.add("is-right"); prev.el.classList.remove("is-left");
      setTimeout(() => pg.el.remove(), reduceMotion ? 10 : 450);
    },
    get page() { return pages[pages.length - 1]; },
    get root() { return pages[0]; },
  };
  api.push({ title, left, right });
  const onKey = (e) => { if (e.key === "Escape") api.close(); };
  document.addEventListener("keydown", onKey);
  scrim.addEventListener("click", () => api.close());
  requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add("is-on"); scrim.classList.add("is-on"); }));
  // Trascinare giù la maniglia (o l'intestazione della prima pagina) chiude il foglio
  let y0 = null, dy = 0;
  el.addEventListener("pointerdown", (e) => {
    if (!(e.target.closest(".a-sheet__grab") || (e.target.closest(".a-sheet__head") && !e.target.closest("button")))) return;
    y0 = e.clientY; dy = 0; el.classList.add("is-dragging"); el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); el.style.setProperty("--drag", dy + "px"); });
  const end = () => { if (y0 == null) return; y0 = null; el.classList.remove("is-dragging"); el.style.setProperty("--drag", "0px"); if (dy > 120) api.close(); };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  // la tastiera non deve coprire il campo attivo
  el.addEventListener("focusin", (e) => { if (e.target.matches("input, textarea, select")) setTimeout(() => e.target.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" }), 320); });
  return api;
}
if (window.visualViewport) {
  const vv = window.visualViewport;
  const fit = () => { const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop); document.documentElement.style.setProperty("--kb", kb + "px"); $$(".a-sheet").forEach((s) => (s.style.paddingBottom = kb + "px")); };
  vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit);
}

/* =========================================================
   NAVIGAZIONE: schede, barra, titoli grandi, pagine "push"
   ========================================================= */
const views = { dash: "#v-dash", home: "#v-home", catalog: "#v-catalog", settings: "#v-settings" };
const pushStack = [];
function showView(id) {
  $$(".a-view").forEach((v) => {
    const on = v.id === id, was = v.getAttribute("aria-hidden") === "false";
    v.setAttribute("aria-hidden", String(!on));
    // entrata animata solo quando si cambia scheda
    if (on && !was && !reduceMotion) { v.classList.remove("g-in"); void v.offsetWidth; v.classList.add("g-in"); setTimeout(() => v.classList.remove("g-in"), 900); }
  });
  observeLargeTitle($("#" + id));
}
function setTab(tab) {
  if (state.selecting) setSelecting(false);
  closePushAll(true);
  state.tab = tab;
  $$(".a-tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === tab)));
  showView(views[tab].slice(1));
  if (tab === "dash") renderDash();
  if (tab === "home") renderHome();
  if (tab === "catalog") renderCatalog();
  if (tab === "settings") renderSettings();
  renderBar();
}
function renderBar() {
  const L = $("#bar-l"), R = $("#bar-r"), T = $("#bar-title"), bar = $("#bar");
  L.innerHTML = ""; R.innerHTML = ""; bar.classList.toggle("is-always", pushStack.length > 0); bar.classList.toggle("is-off", !pushStack.length);
  const btn = (html, fn, cls = "", aria) => { const b = document.createElement("button"); b.type = "button"; b.className = "a-barbtn " + cls; b.innerHTML = html; if (aria) b.setAttribute("aria-label", aria); b.addEventListener("click", fn); return b; };
  if (pushStack.length) {
    const top = pushStack[pushStack.length - 1];
    T.textContent = top.title;
    L.appendChild(btn(ICON.back + `<span>${esc(top.back)}</span>`, popPush, "", "Indietro"));
    if (top.right) R.appendChild(btn(top.right.html || esc(top.right.label), top.right.fn, top.right.strong ? "a-barbtn--strong" : "", top.right.aria));
    return;
  }
  // Nelle schede principali la barra resta spenta: in alto c'è l'intestazione con logo e "Filamenti"
  if (state.tab === "dash") T.textContent = "Home";
  else if (state.tab === "home") T.textContent = "Filamenti";
  else if (state.tab === "catalog") T.textContent = "Catalogo";
  else T.textContent = "Impostazioni";
}
let titleIO = null;
function observeLargeTitle(view) {
  if (titleIO) titleIO.disconnect();
  const bar = $("#bar"); const h = $(".a-large h1, h1", view);
  bar.classList.remove("is-scrolled");
  if (!h) return;
  titleIO = new IntersectionObserver(([en]) => bar.classList.toggle("is-scrolled", !en.isIntersecting), { root: view, rootMargin: "-" + (parseInt(getComputedStyle(view).paddingTop) || 0) + "px 0px 0px 0px" });
  titleIO.observe(h);
}
/* Pagine che entrano da destra (Cronologia, dettagli del catalogo, Novità) */
function pushPage({ title, back, render, right }) {
  const v = $("#v-push"); const cur = pushStack.length ? v : $(views[state.tab]);
  pushStack.push({ title, back: back || (pushStack.length ? pushStack[pushStack.length - 1].title : $("#bar-title").textContent), render, right });
  const root = $("#push-root"); root.innerHTML = ""; render(root);
  v.scrollTop = 0;
  if (pushStack.length === 1) {
    v.classList.add("is-pushed-right"); v.setAttribute("aria-hidden", "false");
    requestAnimationFrame(() => requestAnimationFrame(() => { v.classList.remove("is-pushed-right"); cur.classList.add("is-pushed-left"); }));
    setTimeout(() => cur.setAttribute("aria-hidden", "true"), reduceMotion ? 10 : 500);
  } else if (!reduceMotion) root.animate([{ transform: "translateX(30%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 380, easing: "cubic-bezier(0.36,0.66,0.04,1)" });
  observeLargeTitle(v); renderBar();
}
function popPush() {
  const v = $("#v-push");
  pushStack.pop();
  if (pushStack.length) {
    const top = pushStack[pushStack.length - 1]; const root = $("#push-root"); root.innerHTML = ""; top.render(root);
    if (!reduceMotion) root.animate([{ transform: "translateX(-30%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 380, easing: "cubic-bezier(0.36,0.66,0.04,1)" });
    renderBar(); return;
  }
  const under = $(views[state.tab]); under.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => { under.classList.remove("is-pushed-left"); v.classList.add("is-pushed-right"); });
  setTimeout(() => v.setAttribute("aria-hidden", "true"), reduceMotion ? 10 : 500);
  observeLargeTitle(under); renderBar();
  if (state.tab === "catalog") renderCatalog();
}
function closePushAll(instant) {
  if (!pushStack.length) return;
  pushStack.length = 0;
  const v = $("#v-push"); v.classList.add("is-pushed-right"); v.setAttribute("aria-hidden", "true");
  $$(".a-view.is-pushed-left").forEach((x) => x.classList.remove("is-pushed-left"));
}
const refreshPush = () => { if (!pushStack.length) return; const root = $("#push-root"); root.innerHTML = ""; pushStack[pushStack.length - 1].render(root); };

/* =========================================================
   HOME: LISTA DEI FILAMENTI
   ========================================================= */
function typesInUse() { const t = []; state.filamenti.forEach((f) => { if (f.type && !t.includes(f.type)) t.push(f.type); }); return t; }
function visibleList() {
  const q = state.query.trim().toLowerCase();
  return state.filamenti.filter((f) => (state.filter === "Tutti" || f.type === state.filter) &&
    (!q || (f.name + " " + f.brand + " " + f.type + " " + (f.note || "")).toLowerCase().includes(q)));
}
function rowHTML(f) {
  const fillMod = f.color === "clear" ? " stock__fill--clear" : f.light ? " stock__fill--light" : isDarkSite(f.color) ? " stock__fill--dark" : "";
  const colorVar = f.color === "clear" ? "" : "--c:" + esc(f.color) + ";";
  const multi = f.stock.length > 1;
  const aria = `${f.name}, ${f.brand}. ` + f.stock.map((s, i) => (multi ? `Bobina ${i + 1}: ` : "") + `${s.pct}%, ${s.label || STOCK_LABELS[s.s]}`).join(". ");
  const selected = state.selected.has(f.id);
  return `<li class="a-row${selected ? " is-selected" : ""}" data-id="${esc(f.id)}">
    <div class="a-row__actions" aria-hidden="true">
      <button class="a-row__act a-row__act--edit" type="button" data-act="edit" tabindex="-1">${ICON.pencil}Modifica</button>
      <button class="a-row__act a-row__act--del" type="button" data-act="del" tabindex="-1">${ICON.trash}Elimina</button>
    </div>
    <div class="a-row__body" role="button" tabindex="0" aria-label="${esc(aria)}" ${state.selecting ? `aria-pressed="${selected}"` : ""}>
      <span class="a-row__check" aria-hidden="true">${ICON.check}</span>
      ${spoolHTML({ color: f.color, light: f.light, finish: f.finish })}
      <div class="a-row__main" aria-hidden="true">
        <div class="a-row__name">${esc(f.name)}</div>
        <div class="a-row__brand">${esc(f.brand)}${f.note ? " · " + esc(f.note) : ""}</div>
        <div class="a-row__stocks">${f.stock.map((s) => `<div class="a-row__stock"><div class="stock__bar"><div class="stock__fill${fillMod}" style="${colorVar}--w:${Math.max(s.pct, 3)}%"></div></div><span class="a-row__pct">${s.pct}%</span></div>`).join("")}</div>
        <div class="a-row__badges">${f.stock.map((s) => `<span class="badge badge--${esc(s.s)}">${esc(s.label || STOCK_LABELS[s.s])}</span>`).join("")}</div>
      </div>
      <button class="a-row__more" type="button" data-act="more" aria-label="Azioni per ${esc(f.name)}">${ICON.more}</button>
    </div>
  </li>`;
}
function renderHome() {
  if (state.tab !== "home" && document.readyState !== "loading") { /* sempre aggiornata, ma senza fretta */ }
  const all = state.filamenti;
  const low = all.filter((f) => f.stock.some((s) => s.s === "low")).length;
  $("#home-summary").textContent = all.length ? `${all.length} ${all.length === 1 ? "filamento" : "filamenti"}${low ? ` · ${low} in esaurimento` : ""}` : "";
  const types = typesInUse();
  if (state.filter !== "Tutti" && !types.includes(state.filter)) state.filter = "Tutti";
  $("#home-chips").innerHTML = ["Tutti"].concat(types).map((t) => `<button type="button" class="chip" data-filter="${esc(t)}" aria-pressed="${t === state.filter}">${esc(t)}</button>`).join("");
  const list = visibleList();
  $("#home-list").innerHTML = list.map(rowHTML).join("");
  $("#home-list").classList.toggle("is-selecting", state.selecting);
  $("#home-group").hidden = !list.length;
  const empty = $("#home-empty");
  empty.hidden = !!list.length;
  if (!list.length) {
    empty.innerHTML = all.length
      ? `<strong>Niente qui</strong>Nessun filamento corrisponde a ricerca o filtro.`
      : `<span class="spool" aria-hidden="true"></span><strong>Nessun filamento</strong>Tocca + per aggiungerne uno.`;
  }
  // + per aggiungere; mentre selezioni (pressione lunga) diventa "Fine"
  const act = $("#home-act"); act.innerHTML = "";
  const b = document.createElement("button"); b.type = "button";
  if (state.selecting) { b.className = "a-barbtn a-barbtn--strong"; b.textContent = "Fine"; b.addEventListener("click", () => setSelecting(false)); }
  else { b.className = "a-barbtn a-barbtn--icon"; b.innerHTML = ICON.plus; b.setAttribute("aria-label", "Aggiungi filamento"); b.addEventListener("click", () => openEditor(null)); }
  act.appendChild(b);
  renderBanner(); updateSelbar();
  if (state.tab === "dash") renderDash();
}

/* ----- Home: dashboard come nel Gestionale ----- */
/* Suggerimenti: materiali e colori del catalogo che non hai ancora, con l'uso nel design.
   Escludo ABS, ASA, PA e PC: sulla A1 (aperta, senza camera chiusa) si deformano o servono accortezze che non valgono un acquisto alla cieca. */
const DESIGN_USES = [
  [/glow/, { t: "Si illumina al buio.", d: "Interruttori, segnaletica, dettagli che si ritrovano di notte, oggetti per bambini.", n: "È abrasivo: va con l'ugello temprato." }],
  [/aero/, { t: "Schiumato e leggerissimo.", d: "Modellismo, ali e droni, prototipi grandi dove conta il peso." }],
  [/silk/, { t: "Lucido setoso.", d: "Vasi, oggetti decorativi e regali: la superficie brilla e gli strati si notano meno. Meno robusto del PLA normale." }],
  [/marble/, { t: "Effetto pietra.", d: "Vasi, basi per lampade, oggettistica e plastici d'architettura con un'aria materica." }],
  [/sparkle|galaxy/, { t: "Glitter nella massa.", d: "Superfici dove le linee di strato quasi spariscono: oggetti regalo, gadget, finiture da vetrina." }],
  [/wood/, { t: "Effetto legno, si carteggia.", d: "Maniglie, pomelli, oggettistica e modellini dal tono naturale.", n: "Meglio l'ugello 0,4: con lo 0,2 rischia di intasarsi." }],
  [/metal/, { t: "Riflessi metallici.", d: "Prototipi che devono sembrare parti in metallo, dettagli premium, modelli di prodotto da presentare." }],
  [/translucent|transparent/, { t: "Lascia passare la luce.", d: "Paralumi, diffusori per LED, coperture e prototipi di prodotti luminosi." }],
  [/matte/, { t: "Opaco, nasconde gli strati.", d: "Modelli da presentazione e prototipi estetici: sembrano già prodotti finiti, perfetti per foto ed esami." }],
  [/tough/, { t: "Più resistente agli urti.", d: "Clip, cerniere, ganci e pezzi funzionali da maneggiare tutti i giorni." }],
  [/dynamic|palette|gradient|rainbow/, { t: "Il colore cambia lungo la stampa.", d: "Oggetti decorativi multicolore senza cambiare bobina." }],
  [/^rpla|recycl/, { t: "Riciclato.", d: "Per progetti che raccontano la sostenibilità: stesso uso del PLA, storia migliore." }],
  [/tpu|flex/, { t: "Flessibile.", d: "Guarnizioni, piedini antiscivolo, cover, impugnature morbide e cerniere che si piegano senza rompersi.", n: "Si stampa piano: i tempi si allungano." }],
  [/petg cf|petg.*cf/, { t: "Rigido e tecnico.", d: "Staffe, supporti e pezzi strutturali a vista con finitura opaca.", n: "È abrasivo: serve l'ugello temprato." }],
  [/pla cf/, { t: "Rigido, opaco e vellutato.", d: "Pezzi tecnici che devono anche farsi guardare: supporti, carter, prototipi di prodotto." }],
  [/petg hf/, { t: "PETG veloce.", d: "Pezzi funzionali in più copie: stessa resistenza, meno ore di stampa." }],
  [/petg/, { t: "Regge caldo e urti.", d: "Pezzi da esterno, in auto o al sole, contenitori e supporti che lavorano davvero." }],
  [/pla\+|pla plus|premium/, { t: "PLA più tenace.", d: "Oggetti di tutti i giorni che si maneggiano spesso: manopole, clip, organizer." }],
  [/pla/, { t: "Il materiale di base.", d: "Prototipi, modellini, oggetti da scrivania: preciso e facile, in tantissimi colori." }],
];
const designUse = (name) => { const n = name.toLowerCase(); for (const [re, u] of DESIGN_USES) if (re.test(n)) return u; return null; };
const SKIP_MAT = /\b(abs|asa|pa\d*|pa6|pa12|pa612|nylon|pc|pps|pet-cf|support)\b/i;
let suggSeed = Math.random();                       // nuovo giro a ogni apertura dell'app
function seeded(seed) { let s = Math.floor(seed * 2 ** 31) || 1; return () => (s = (s * 48271) % 2147483647) / 2147483647; }
function suggestions(n) {
  const cat = state.catalog; if (!cat || !cat.brands) return [];
  const norm = (x) => String(x || "").toLowerCase().replace(/\s+/g, " ").trim();
  const ownedMat = new Set(state.filamenti.map((f) => norm(f.name.split(" - ")[0])));
  const ownedTypes = new Set(state.filamenti.map((f) => f.type));
  const ownedFull = new Set(state.filamenti.map((f) => norm(f.brand) + "|" + norm(f.name)));
  const pool = [];
  for (const b of cat.brands) {
    if (b.hidden) continue;
    for (const m of b.materials || []) {
      if (m.discontinued || m.hidden || SKIP_MAT.test(m.name)) continue;
      const use = designUse(m.name); if (!use) continue;
      const cols = (m.colors || []).filter((c) => !c.hidden && !c.discontinued && c.hex);
      if (!cols.length) continue;
      // le linee "base" (PLA, PLA+, PETG) contano come nuove solo se quel tipo non ce l'hai proprio
      const generic = ["Il materiale di base.", "PLA più tenace.", "Regge caldo e urti."].includes(use.t);
      const isNew = generic ? !ownedTypes.has(typeFor(m.name)) : !ownedMat.has(norm(m.name));
      pool.push({ b, m, cols, use, isNew });
    }
  }
  const rnd = seeded(suggSeed);
  pool.forEach((p) => (p.k = rnd() + (p.isNew ? 0 : 0.6) + (p.use.t === "Il materiale di base." ? 0.8 : 0)));
  pool.sort((a, b) => a.k - b.k);
  const out = [], usedUse = new Set();
  for (const p of pool) {
    if (out.length >= n) break;
    if (usedUse.has(p.use.t)) continue;
    const free = p.cols.filter((c) => !ownedFull.has(norm(p.b.name) + "|" + norm(p.m.name + " - " + c.name)));
    if (!free.length) continue;
    usedUse.add(p.use.t);
    out.push({ ...p, c: free[Math.floor(rnd() * free.length)] });
  }
  return out;
}
function renderDash() {
  const root = $("#dash-root"); if (!root) return;
  const now = new Date(), h = now.getHours();
  const all = state.filamenti;
  const spools = all.reduce((n, f) => n + f.stock.length, 0);
  const lowList = all.filter((f) => f.stock.some((s) => s.s === "low"));
  const avg = spools ? Math.round(all.reduce((n, f) => n + f.stock.reduce((m, s) => m + s.pct, 0), 0) / spools) : 0;
  const types = typesInUse().map((t) => ({ t, n: all.filter((f) => f.type === t).length })).sort((a, b) => b.n - a.n);
  const maxN = Math.max(1, ...types.map((x) => x.n));
  const sugg = suggestions(3);
  const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const chev = `<svg class="d-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
  root.innerHTML = `
    <div class="d-head">
      <p class="d-eyebrow">${esc(now.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }))}</p>
      <h1 id="dash-title"><span class="d-pieno">${h < 13 ? "Buongiorno" : h < 18 ? "Ciao" : "Buonasera"}</span><br>Gian Gabriele</h1>
    </div>
    <div class="d-quick">
      <button class="d-tile d-tile--primary" type="button" id="d-new">${icon('<path d="M12 5v14M5 12h14"/>')}<span>Nuovo filamento</span></button>
      <button class="d-tile" type="button" id="d-sync">${icon('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>')}<span>Aggiorna catalogo</span></button>
      <button class="d-tile" type="button" id="d-hist">${icon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>')}<span>Cronologia</span></button>
    </div>
    ${state.queue.length ? `<button class="d-resume" type="button" id="d-queue"><span><b>${state.queue.length} ${state.queue.length === 1 ? "modifica in attesa" : "modifiche in attesa"}</b><small>${navigator.onLine ? "Tocca per riprovare a salvarle sul sito" : "Sei offline: le salvo appena torna la rete"}</small></span>${chev}</button>` : ""}
    <section class="d-card">
      <h2 class="d-label">Il tuo magazzino</h2>
      <div class="d-kpis">
        <div class="d-kpi d-kpi--big"><span>Filamenti</span><b>${all.length}</b><small>${spools} ${spools === 1 ? "bobina" : "bobine"}</small></div>
        <div class="d-kpi"><span>In esaurimento</span><b class="${lowList.length ? "is-low" : ""}">${lowList.length}</b></div>
        <div class="d-kpi"><span>Scorta media</span><b>${avg}%</b></div>
      </div>
      <div class="d-meter${avg < 25 ? " is-low" : ""}"><i style="width:0"></i></div>
      ${types.length ? `<div class="d-types">${types.map((x) => `<button class="d-type" type="button" data-type="${esc(x.t)}"><span>${esc(x.t)}</span><span class="d-type__bar"><i style="width:${Math.round(x.n / maxN * 100)}%"></i></span><b>${x.n}</b></button>`).join("")}</div>` : ""}
    </section>
    <section class="d-card">
      <h2 class="d-label">Da riordinare</h2>
      <div id="d-low">${lowList.length ? lowList.map((f) => `<button class="d-row" type="button" data-id="${esc(f.id)}">${spoolHTML({ color: f.color, light: f.light, finish: f.finish, cls: "d-spool" })}<span class="d-row__main"><span class="d-row__t">${esc(f.name)}</span><span class="d-row__s">${esc(f.brand)}</span></span><span class="d-row__pct">${f.stock.map((s) => s.pct + "%").join(" · ")}</span>${chev}</button>`).join("") : `<p class="d-empty">Tutto in ordine: nessun filamento in esaurimento.</p>`}</div>
    </section>
    ${sugg.length ? `<section class="d-card">
      <div class="d-cardhead"><h2 class="d-label">Suggerimenti</h2><button class="d-shuffle" type="button" id="d-shuffle" aria-label="Altri suggerimenti"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/></svg></button></div>
      ${sugg.map((s) => `<button class="d-sugg" type="button" data-b="${esc(s.b.id)}" data-m="${esc(s.m.id)}">
        <span class="d-sugg__top">${spoolHTML({ color: s.c.hex || "#ccc", finish: s.c.finish, cls: "" })}<span class="d-row__main"><span class="d-row__t">${esc(s.m.name)}</span><span class="d-row__s">${esc(s.c.name)} · ${esc(s.b.name)}</span></span><span class="d-tag${s.isNew ? " d-tag--new" : ""}">${s.isNew ? "Nuovo materiale" : "Nuovo colore"}</span></span>
        <span class="d-sugg__use"><b>${esc(s.use.t)}</b> ${esc(s.use.d)}${s.use.n ? `<small>${esc(s.use.n)}</small>` : ""}</span>
      </button>`).join("")}
      <p class="d-foot">Cambiano a ogni apertura. Tocca un suggerimento per vedere tutti i colori di quel materiale.</p>
    </section>` : ""}`;
  requestAnimationFrame(() => requestAnimationFrame(() => { const m = $(".d-meter i", root); if (m) m.style.width = Math.max(avg, all.length ? 2 : 0) + "%"; }));
  $("#d-new", root).addEventListener("click", () => openEditor(null));
  $("#d-sync", root).addEventListener("click", () => { setTab("catalog"); runCatalogSync(); });
  $("#d-hist", root).addEventListener("click", () => pushPage({ title: "Cronologia", render: renderHistory }));
  const q = $("#d-queue", root); if (q) q.addEventListener("click", () => flushQueue());
  $$(".d-row[data-id]", root).forEach((r) => r.addEventListener("click", () => { const f = byId(r.dataset.id); if (f) openQuickStock(f); }));
  $$(".d-sugg", root).forEach((r) => r.addEventListener("click", () => openMaterial(r.dataset.b, r.dataset.m)));
  const sh = $("#d-shuffle", root); if (sh) sh.addEventListener("click", () => { suggSeed = Math.random(); haptic(); renderDash(); });
  $$(".d-type", root).forEach((r) => r.addEventListener("click", () => { state.filter = r.dataset.type; state.query = ""; const s = $("#home-search"); if (s) s.value = ""; setTab("home"); }));
}
function renderBanner() {
  const b = $("#home-banner"); if (!b) return;
  const n = state.queue.length;
  if (!n) { b.innerHTML = ""; return; }
  b.innerHTML = `<div class="a-banner" role="status">${n} ${n === 1 ? "modifica in attesa" : "modifiche in attesa"}${navigator.onLine ? "" : " · sei offline"}<button type="button" id="q-retry">Riprova</button></div>`;
  $("#q-retry").addEventListener("click", () => flushQueue());
}

/* ----- selezione multipla ----- */
function setSelecting(on) {
  state.selecting = on; state.selected.clear();
  closeOpenRow(true);
  $("#selbar").classList.toggle("is-on", on); $("#selbar").setAttribute("aria-hidden", String(!on));
  $("#tabs").style.visibility = on ? "hidden" : "";
  renderHome(); renderBar();
}
function updateSelbar() {
  const n = state.selected.size;
  const del = $("#sel-del"); del.disabled = !n; del.textContent = n ? `Elimina (${n})` : "Elimina";
  const vis = visibleList();
  $("#sel-all").textContent = vis.length && vis.every((f) => state.selected.has(f.id)) ? "Deseleziona tutto" : "Seleziona tutto";
}
$("#sel-all").addEventListener("click", () => {
  const vis = visibleList(); const all = vis.every((f) => state.selected.has(f.id));
  vis.forEach((f) => (all ? state.selected.delete(f.id) : state.selected.add(f.id)));
  renderHome();
});
$("#sel-del").addEventListener("click", async () => {
  const ids = Array.from(state.selected); if (!ids.length) return;
  const one = ids.length === 1 ? state.filamenti.find((f) => f.id === ids[0]) : null;
  const ok = await confirmBox(one ? `Eliminare “${one.name}”?` : `Eliminare ${ids.length} filamenti?`, "Spariranno anche dal sito.", "Elimina", true);
  if (!ok) return;
  const msg = one ? `Filamenti: eliminato ${one.name} (${one.brand})` : `Filamenti: eliminati ${ids.length} filamenti`;
  setSelecting(false);
  doOp({ kind: "delete", ids, message: msg }, { toastText: one ? "Eliminato." : `Eliminati ${ids.length} filamenti.` });
});

/* ----- filtri e ricerca ----- */
$("#home-chips").addEventListener("click", (e) => { const c = e.target.closest(".chip"); if (!c) return; state.filter = c.dataset.filter; renderHome(); });
const onSearch = debounce(() => renderHome(), 60);
$("#home-search").addEventListener("input", (e) => { state.query = e.target.value; $("#home-search-x").hidden = !state.query; onSearch(); });
$("#home-search-x").addEventListener("click", () => { $("#home-search").value = ""; state.query = ""; $("#home-search-x").hidden = true; renderHome(); });

/* ----- azioni sulle righe ----- */
const byId = (id) => state.filamenti.find((f) => f.id === id);
function deleteOne(f) { doOp({ kind: "delete", ids: [f.id], message: `Filamenti: eliminato ${f.name} (${f.brand})` }, { toastText: "Eliminato." }); }
async function rowMenu(f) {
  const a = await actionSheet(f.name, [{ label: "Modifica", k: "edit" }, { label: "Cambia solo la rimanenza", k: "stock" }, { label: "Elimina", k: "del", danger: true }]);
  if (!a) return;
  if (a.k === "edit") openEditor(f);
  if (a.k === "stock") openQuickStock(f);
  if (a.k === "del") deleteOne(f);
}
$("#home-list").addEventListener("click", (e) => {
  if (swipe.justSwiped) { swipe.justSwiped = false; return; }
  const row = e.target.closest(".a-row"); if (!row) return;
  const f = byId(row.dataset.id); if (!f) return;
  const act = e.target.closest("[data-act]");
  if (act && act.dataset.act === "edit") { closeOpenRow(); openEditor(f); return; }
  if (act && act.dataset.act === "del") { collapseAndDelete(row, f); return; }
  if (act && act.dataset.act === "more") { rowMenu(f); return; }
  if (row.classList.contains("is-open")) { closeOpenRow(); return; }
  if (state.selecting) { state.selected.has(f.id) ? state.selected.delete(f.id) : state.selected.add(f.id); haptic(); renderHome(); return; }
  openEditor(f);
});
$("#home-list").addEventListener("keydown", (e) => {
  if (e.target.classList.contains("a-row__body") && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.target.click(); }
});

/* ----- swipe stile Mail, pressione lunga, riordino ----- */
const ACT_W = 168;
const swipe = { s: null, open: null, justSwiped: false, lp: null, drag: null };
function setX(row, x, animate) {
  row.classList.toggle("is-animating", !!animate);
  $(".a-row__body", row).style.transform = x ? `translateX(${x}px)` : "";
  const del = $(".a-row__act--del", row), ed = $(".a-row__act--edit", row);
  const w = Math.max(0, -x);
  const full = w > row.offsetWidth * 0.6;
  ed.style.width = full ? "0px" : Math.min(84, w / 2) + "px";
  del.style.width = full ? w + "px" : Math.max(Math.min(84, w / 2), w - 84) + "px";
  ed.style.overflow = "hidden";
}
function closeOpenRow(instant) {
  const r = swipe.open; if (!r) return;
  swipe.open = null; r.classList.remove("is-open");
  setX(r, 0, !instant); setTimeout(() => r.classList.remove("is-swiping"), 380);
}
function collapseAndDelete(row, f) {
  setX(row, -row.offsetWidth, true);
  setTimeout(() => { swipe.open = null; deleteOne(f); }, reduceMotion ? 10 : 260);
}
const homeList = $("#home-list");
homeList.addEventListener("pointerdown", (e) => {
  if (e.button > 0 || state.selecting) return;
  const row = e.target.closest(".a-row"); if (!row || e.target.closest(".a-row__act, .a-row__more")) return;
  if (swipe.open && swipe.open !== row) closeOpenRow();
  swipe.s = { row, id: e.pointerId, x0: e.clientX, y0: e.clientY, base: row.classList.contains("is-open") ? -ACT_W : 0, x: 0, lock: null, moved: false };
  clearTimeout(swipe.lp);
  swipe.lp = setTimeout(() => startLongPress(row, e), 450);
});
homeList.addEventListener("pointermove", (e) => {
  if (swipe.drag) return moveDrag(e);
  const s = swipe.s; if (!s || e.pointerId !== s.id) return;
  const dx = e.clientX - s.x0, dy = e.clientY - s.y0;
  if (!s.lock) {
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) { s.lock = "h"; clearTimeout(swipe.lp); s.row.classList.add("is-swiping"); try { s.row.setPointerCapture(e.pointerId); } catch { /* niente */ } }
    else if (Math.abs(dy) > 8) { s.lock = "v"; clearTimeout(swipe.lp); swipe.s = null; return; }
    else return;
  }
  let x = s.base + dx;
  if (x > 0) x = x * 0.2;                                       // resistenza verso destra
  const w = s.row.offsetWidth;
  if (x < -w) x = -w + (x + w) * 0.15;                          // resistenza oltre il bordo
  s.x = x; s.moved = true; setX(s.row, x, false);
  const willDel = -x > w * 0.6;
  if (willDel !== !!s.willDel) { s.willDel = willDel; haptic(); }
});
function endSwipe(e) {
  if (swipe.drag) return endDrag(e);
  clearTimeout(swipe.lp);
  const s = swipe.s; swipe.s = null;
  if (!s || s.lock !== "h") return;
  swipe.justSwiped = true; setTimeout(() => (swipe.justSwiped = false), 350);
  const f = byId(s.row.dataset.id);
  if (s.willDel && f) { collapseAndDelete(s.row, f); return; }
  if (s.x < -ACT_W / 2) { setX(s.row, -ACT_W, true); s.row.classList.add("is-open"); swipe.open = s.row; }
  else { setX(s.row, 0, true); s.row.classList.remove("is-open"); if (swipe.open === s.row) swipe.open = null; setTimeout(() => s.row.classList.remove("is-swiping"), 380); }
}
homeList.addEventListener("pointerup", endSwipe);
homeList.addEventListener("pointercancel", (e) => { if (swipe.drag) return endDrag(e, true); clearTimeout(swipe.lp); const s = swipe.s; swipe.s = null; if (s && s.lock === "h") { setX(s.row, s.base, true); } });
$("#v-home").addEventListener("scroll", () => { if (swipe.open) closeOpenRow(); }, { passive: true });
document.addEventListener("pointerdown", (e) => { if (swipe.open && !e.target.closest(".a-row.is-open")) closeOpenRow(); }, true);
// durante il riordino e lo swipe orizzontale blocco lo scroll della pagina
document.addEventListener("touchmove", (e) => { if (swipe.drag || (swipe.s && swipe.s.lock === "h") || ptr.active) e.preventDefault(); }, { passive: false });

function startLongPress(row, e0) {
  const s = swipe.s; if (!s || s.lock || s.row !== row) return;
  haptic();
  const canReorder = state.filter === "Tutti" && !state.query.trim();
  const rows = $$(".a-row", homeList);
  swipe.drag = { row, id: s.id, y0: s.y0, dy: 0, moved: false, canReorder, rows, index: rows.indexOf(row), target: rows.indexOf(row), h: row.offsetHeight };
  swipe.s = null;
  if (canReorder) { row.classList.add("is-dragging"); try { row.setPointerCapture(s.id); } catch { /* niente */ } }
}
function moveDrag(e) {
  const d = swipe.drag; if (e.pointerId !== d.id) return;
  d.dy = e.clientY - d.y0;
  if (Math.abs(d.dy) > 6) d.moved = true;
  if (!d.canReorder || !d.moved) return;
  d.row.style.transform = `translateY(${d.dy}px) scale(1.02)`;
  const target = Math.max(0, Math.min(d.rows.length - 1, d.index + Math.round(d.dy / d.h)));
  if (target !== d.target) { d.target = target; haptic(); }
  d.rows.forEach((r, i) => {
    if (r === d.row) return;
    let shift = 0;
    if (d.index < target && i > d.index && i <= target) shift = -d.h;
    if (d.index > target && i < d.index && i >= target) shift = d.h;
    r.classList.add("is-shifting"); r.style.transform = shift ? `translateY(${shift}px)` : "";
  });
}
function endDrag(e, cancelled) {
  const d = swipe.drag; swipe.drag = null;
  d.rows.forEach((r) => { r.style.transform = ""; r.classList.remove("is-shifting", "is-dragging"); });
  swipe.justSwiped = true; setTimeout(() => (swipe.justSwiped = false), 350);
  const f = byId(d.row.dataset.id);
  // pressione lunga senza spostare: entra in selezione con questo filamento già scelto
  if (!d.moved && !cancelled) { if (f) { setSelecting(true); state.selected.add(f.id); renderHome(); } return; }
  if (!d.canReorder) { if (d.moved) toast("Per riordinare togli filtri e ricerca."); return; }
  if (cancelled || d.target === d.index) return;
  const ids = state.filamenti.map((x) => x.id);
  const [moved] = ids.splice(d.index, 1); ids.splice(d.target, 0, moved);
  doOp({ kind: "reorder", ids, message: `Filamenti: spostato ${f ? f.name : "un filamento"} in posizione ${d.target + 1}` }, { toastText: "Ordine aggiornato." });
}

/* ----- tirare giù per aggiornare ----- */
const ptr = { active: false, y0: 0, p: 0 };
const homeView = $("#v-home");
homeView.addEventListener("touchstart", (e) => { if (homeView.scrollTop <= 0 && !swipe.open && e.touches.length === 1) { ptr.y0 = e.touches[0].clientY; ptr.p = 0; ptr.armed = true; } }, { passive: true });
homeView.addEventListener("touchmove", (e) => {
  if (!ptr.armed || swipe.drag || (swipe.s && swipe.s.lock === "h")) return;
  const dy = e.touches[0].clientY - ptr.y0;
  if (dy <= 0 || homeView.scrollTop > 0) { ptr.active = false; $("#ptr").classList.remove("is-pulling"); return; }
  ptr.active = dy > 10;
  ptr.p = Math.min(1, dy / 90);
  const el = $("#ptr"); el.classList.add("is-pulling"); el.style.setProperty("--p", ptr.p);
  $(".a-inner", homeView).style.transform = `translateY(${Math.min(70, dy * 0.45)}px)`;
}, { passive: true });
homeView.addEventListener("touchend", async () => {
  if (!ptr.armed) return; ptr.armed = false;
  const inner = $(".a-inner", homeView); const el = $("#ptr");
  const go = ptr.active && ptr.p >= 1; ptr.active = false;
  inner.style.transition = "transform 0.35s cubic-bezier(0.32,0.72,0,1)"; inner.style.transform = go ? "translateY(44px)" : "";
  el.classList.remove("is-pulling");
  if (go) { haptic(); el.classList.add("is-loading"); await refreshAll(true); el.classList.remove("is-loading"); inner.style.transform = ""; }
  setTimeout(() => (inner.style.transition = ""), 400);
});

/* =========================================================
   FOGLIO AGGIUNGI / MODIFICA
   ========================================================= */
const brands = () => ((state.catalog && state.catalog.brands) || []).filter((b) => !b.hidden);
const findBrand = (idOrName) => ((state.catalog && state.catalog.brands) || []).find((b) => b.id === idOrName || b.name.toLowerCase() === String(idOrName || "").toLowerCase());
const brandColor = (name) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 55% 45%)`; };
// Logo della marca: icona del sito ufficiale (se non arriva resta il monogramma colorato)
const logoDomain = (b) => { if (b.logoDomain) return b.logoDomain; try { return new URL(b.website).hostname.replace(/^(www|shop|store|us|eu)\./, ""); } catch { return null; } };
function brandAvatar(b, grey) {
  const d = b && logoDomain(b);
  const img = d ? `<img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=128" alt="" loading="lazy" referrerpolicy="no-referrer" onload="if(this.naturalWidth<24)this.remove();else this.parentNode.classList.add('a-avatar--logo')" onerror="this.remove()">` : "";
  return `<span class="a-avatar${grey ? " a-avatar--grey" : ""}" style="background:${grey ? "#8e8e93" : brandColor(b.name)}" aria-hidden="true">${esc(initials(b.name))}${img}</span>`;
}
const initials = (name) => name.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

/* Dal filamento salvato ai campi del modulo */
function formFrom(f) {
  if (!f) return { id: null, brand: "", brandId: null, material: "", materialId: null, type: "", colorName: "", colorId: null, hex: "#7f7f7f", hexes: null, finish: "glossy",
    note: "", weight: CONFIG.defaultWeightG, spools: [{ sealed: false, pct: 100, label: "" }], catalogRef: null, typeTouched: false };
  const [mat, ...col] = f.name.split(" - ");
  const ref = f.catalogRef ? findColorRef(f.catalogRef) : null;
  const b = findBrand(f.brand);
  return {
    id: f.id, brand: f.brand, brandId: b ? b.id : null,
    material: ref ? ref.material.name : mat, materialId: ref ? ref.material.id : null, type: f.type,
    colorName: col.length ? col.join(" - ") : "", colorId: ref ? ref.color.id : null,
    hex: f.color === "clear" ? "#ffffff" : f.color, hexes: ref && ref.color.hexes ? ref.color.hexes : null,
    finish: f.finish || (f.color === "clear" ? "transparent" : "glossy"),
    note: f.note || "", weight: f.weight || CONFIG.defaultWeightG,
    spools: f.stock.map((s) => ({ sealed: s.s === "sealed", pct: s.pct, label: s.label || "" })),
    catalogRef: f.catalogRef || null, typeTouched: true, original: f,
  };
}
function findColorRef(ref) {
  const parts = String(ref).split("/"); if (parts.length < 3) return null;
  const b = findBrand(parts[0]); if (!b) return null;
  const m = b.materials.find((x) => x.id === parts[0] + "/" + parts[1]); if (!m) return null;
  const c = m.colors.find((x) => x.id === ref); return c ? { brand: b, material: m, color: c } : null;
}
/* Dai campi del modulo al filamento da salvare */
function itemFrom(form) {
  const clear = form.finish === "transparent";
  const color = clear ? "clear" : (form.hex || "#7f7f7f").toLowerCase();
  const it = {
    id: form.id || uid(), type: form.type || "PLA", name: `${form.material || "Filamento"} - ${form.colorName || "Colore"}`,
    brand: form.brand || "Senza marca", color,
  };
  if (!clear && isLight(color)) it.light = true;
  it.note = form.note || "";
  it.stock = form.spools.map((s) => { const st = { s: stateFor(s.pct, s.sealed), pct: s.sealed ? 100 : s.pct }; if (s.label.trim()) st.label = s.label.trim(); return st; });
  if (form.finish && form.finish !== "glossy") it.finish = form.finish;
  it.weight = +form.weight || CONFIG.defaultWeightG;
  if (form.catalogRef) it.catalogRef = form.catalogRef;
  it.updatedAt = nowIso();
  return it;
}
function typeFor(materialName) {
  const u = normKey(materialName);
  for (const [pre, t] of [["PLA CF", "PLA CF"], ["PETG CF", "PETG CF"], ["ASA CF", "ASA CF"], ["PLA PLUS", "PLA+"], ["PLA+", "PLA+"], ["PLA", "PLA"], ["PETG", "PETG"], ["ABS", "ABS"], ["ASA", "ASA"], ["TPU", "TPU"], ["PA", "PA"], ["NYLON", "PA"], ["PC", "PC"]])
    if (u === pre || u.startsWith(pre + " ")) return t;
  return u.split(" ")[0] || "PLA";
}

function openEditor(f) {
  closeOpenRow();
  const form = formFrom(f);
  const startJson = JSON.stringify(itemFrom(form, true));
  let dirty = false;
  const markDirty = () => { dirty = true; };
  const sh = openSheet({
    title: f ? "Modifica" : "Nuovo filamento",
    left: { label: "Annulla", fn: () => sh.close() },
    right: { label: "Salva", strong: true, fn: () => save() },
    canClose: async () => !dirty || (await confirmBox("Uscire senza salvare?", "Le modifiche andranno perse.", "Esci", true)),
  });
  const body = sh.root.body;
  const render = () => {
    const it = itemFrom(form);
    body.innerHTML = `
      <div class="a-preview"><ul class="materials">${siteCardHTML(it)}</ul></div>
      <p class="a-preview__cap">Anteprima: così appare sul sito</p>
      <div class="a-group">
        ${pickCell("brand", "Marca", form.brand || "Scegli", !form.brand)}
        ${pickCell("material", "Materiale", form.material || (form.brand ? "Scegli" : "Prima la marca"), !form.material, !form.brand)}
        <div class="a-field"><label for="e-type">Tipo (filtro)</label><input type="text" id="e-type" value="${esc(form.type)}" placeholder="PLA" list="e-types" autocapitalize="characters" autocomplete="off"></div>
        ${pickCell("color", "Colore", form.colorName || (form.material ? "Scegli" : "Prima il materiale"), !form.colorName, !form.material, form.colorName ? spoolHTML({ color: form.finish === "transparent" ? "clear" : form.hex, finish: form.finish, hexes: form.hexes, cls: "a-mini" }) : "")}
      </div>
      <datalist id="e-types">${Array.from(new Set(typesInUse().concat(["PLA", "PLA+", "PETG", "PLA CF", "PETG CF", "TPU", "ABS", "ASA", "PA", "PC"]))).map((t) => `<option value="${esc(t)}">`).join("")}</datalist>
      <div class="a-group">
        <div class="a-field a-field--stack"><label for="e-note">Nota <span class="a-hint">(facoltativa)</span></label><textarea id="e-note" rows="2" placeholder="Es. Bobina in cartone, 1 kg">${esc(form.note)}</textarea></div>
      </div>
      <div class="a-group">
        <div class="a-field"><span class="a-field__label" id="e-n-l">Bobine</span><span style="flex:1;text-align:right;font-variant-numeric:tabular-nums" aria-live="polite">${form.spools.length}</span>
          <div class="a-stepper" role="group" aria-labelledby="e-n-l"><button type="button" id="e-minus" aria-label="Una bobina in meno" ${form.spools.length <= 1 ? "disabled" : ""}>−</button><button type="button" id="e-plus" aria-label="Una bobina in più" ${form.spools.length >= CONFIG.maxSpools ? "disabled" : ""}>+</button></div></div>
        <div class="a-field"><label for="e-weight">Peso bobina</label><input type="number" id="e-weight" inputmode="numeric" min="50" max="10000" step="50" value="${esc(form.weight)}"><span class="a-hint">g</span></div>
      </div>
      <p class="a-group__title">Rimanenza</p>
      <div class="a-group" id="e-spools">${form.spools.map((s, i) => spoolBox(form, s, i)).join("")}</div>
      ${f ? `<div class="a-group"><button class="a-cell a-cell--danger" type="button" id="e-del">Elimina filamento</button></div>` : ""}`;
    wire();
  };
  const pickCell = (k, label, val, placeholder, disabled, icon = "") =>
    `<button class="a-cell${disabled ? " a-cell--disabled" : ""}" type="button" data-pick="${k}" ${disabled ? 'aria-disabled="true"' : ""}><span class="a-cell__main">${label}</span>${icon}<span class="a-cell__val" style="${placeholder ? "" : "color:var(--text)"}">${esc(val)}</span>${ICON.chev}</button>`;
  const wire = () => {
    $$("[data-pick]", body).forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.pick === "brand") pickBrand(sh, form, () => { markDirty(); render(); });
      if (b.dataset.pick === "material") pickMaterial(sh, form, () => { markDirty(); render(); });
      if (b.dataset.pick === "color") pickColor(sh, form, () => { markDirty(); render(); });
    }));
    $("#e-type", body).addEventListener("input", (e) => { form.type = e.target.value.trim(); form.typeTouched = true; markDirty(); updatePreview(); });
    $("#e-note", body).addEventListener("input", (e) => { form.note = e.target.value; markDirty(); updatePreview(); });
    $("#e-weight", body).addEventListener("input", (e) => { form.weight = Math.max(0, +e.target.value || 0); markDirty(); form.spools.forEach((s, i) => updateSpoolBox(form, i)); });
    $("#e-minus", body).addEventListener("click", () => { if (form.spools.length > 1) { form.spools.pop(); markDirty(); haptic(); render(); } });
    $("#e-plus", body).addEventListener("click", () => { if (form.spools.length < CONFIG.maxSpools) { form.spools.push({ sealed: true, pct: 100, label: "" }); markDirty(); haptic(); render(); } });
    wireSpools(body, form, () => { markDirty(); updatePreview(); }, () => { markDirty(); render(); });
    const del = $("#e-del", body);
    if (del) del.addEventListener("click", async () => { if (await confirmBox(`Eliminare “${f.name}”?`, "Sparirà anche dal sito.", "Elimina", true)) { sh.close(true); deleteOne(f); } });
  };
  const updatePreview = () => { const p = $(".a-preview .materials", body); if (p) p.innerHTML = siteCardHTML(itemFrom(form)); };
  async function save() {
    if (!form.brand) return alertBox("Manca la marca", "Scegli la marca o scrivila a mano.");
    if (!form.material) return alertBox("Manca il materiale", "Scegli il materiale della marca.");
    if (!form.colorName) return alertBox("Manca il colore", "Scegli un colore o creane uno personalizzato.");
    if (!form.type) form.type = typeFor(form.material);
    const it = itemFrom(form);
    const dup = state.filamenti.find((x) => x.id !== it.id && x.brand.trim().toLowerCase() === it.brand.trim().toLowerCase() && x.name.trim().toLowerCase() === it.name.trim().toLowerCase());
    if (dup) {
      const add = await confirmBox(`“${dup.name}” c'è già`, `Hai già questo filamento di ${dup.brand}. Aggiungo ${it.stock.length === 1 ? "la bobina" : "le bobine"} a quello esistente?`, "Aggiungi bobina");
      if (!add) return;
      const merged = clone(dup); merged.stock = merged.stock.concat(it.stock).slice(0, CONFIG.maxSpools); merged.updatedAt = nowIso();
      sh.close(true);
      if (f && f.id !== dup.id) {
        doOp({ kind: "replace", list: applyOp(applyOp(state.filamenti, { kind: "update", item: merged }), { kind: "delete", ids: [f.id] }), message: `Filamenti: unito ${f.name} a ${dup.name} (${dup.brand})` }, { toastText: "Bobine unite." });
      } else doOp({ kind: "update", item: merged, message: `Filamenti: aggiunta bobina a ${dup.name} (${dup.brand})` }, { toastText: "Bobina aggiunta." });
      return;
    }
    sh.close(true);
    if (!f) { doOp({ kind: "add", item: it, message: `Filamenti: aggiunto ${it.name} (${it.brand})` }, { toastText: "Aggiunto." }); return; }
    const sameExceptStock = sameIdentity(it, f);
    const sameStock = JSON.stringify(normStock(it.stock)) === JSON.stringify(normStock(f.stock));
    if (sameExceptStock && sameStock) return;
    const msg = sameExceptStock ? stockMessage(f, it) : f.name !== it.name ? `Filamenti: modificato ${f.name} → ${it.name} (${it.brand})` : `Filamenti: modificato ${it.name} (${it.brand})`;
    doOp({ kind: "update", item: it, message: msg }, { toastText: "Modificato." });
  }
  void startJson;
  render();
}

/* Confronti tra due versioni dello stesso filamento */
const IDENTITY_KEYS = ["type", "name", "brand", "color", "light", "note", "finish", "weight", "catalogRef"];
const sameIdentity = (a, b) => IDENTITY_KEYS.every((k) => (a[k] || "") === (b[k] || "") || (k === "weight" && (+a[k] || CONFIG.defaultWeightG) === (+b[k] || CONFIG.defaultWeightG)));
const normStock = (st) => st.map((s) => ({ s: s.s, pct: s.pct, label: s.label || "" }));

/* Riquadro di una bobina con slider */
function spoolBox(form, s, i) {
  const clear = form.finish === "transparent", hex = clear ? "" : form.hex;
  const st = stateFor(s.pct, s.sealed);
  const cls = clear ? " a-range--clear" : isLight(hex) ? " a-range--light" : "";
  const grams = Math.round(((s.sealed ? 100 : s.pct) / 100) * (+form.weight || CONFIG.defaultWeightG));
  return `<div class="a-spoolbox" data-i="${i}">
    <div class="a-spoolbox__top">${spoolHTML({ color: clear ? "clear" : hex, finish: form.finish, hexes: form.hexes, cls: "a-mini" })}
      <span class="a-spoolbox__title">Bobina ${i + 1}</span>
      <span><span class="a-spoolbox__pct" data-pct>${s.sealed ? 100 : s.pct}%</span><span class="a-spoolbox__g" data-g>~${grams} g</span></span></div>
    <input class="a-range${cls}" type="range" min="0" max="100" step="5" value="${s.sealed ? 100 : s.pct}" ${s.sealed ? "disabled" : ""} style="--c:${esc(hex)};--v:${s.sealed ? 100 : s.pct}%" aria-label="Rimanenza bobina ${i + 1}" aria-valuetext="${s.sealed ? 100 : s.pct}%, ${STOCK_LABELS[st]}">
    <div class="a-spoolbox__row"><span class="badge badge--${st}" data-badge>${esc(s.label.trim() || STOCK_LABELS[st])}</span><span style="flex:1"></span>
      <span class="a-hint" id="sl-${i}">Sigillata</span><label class="a-switch"><input type="checkbox" data-sealed ${s.sealed ? "checked" : ""} aria-labelledby="sl-${i}"><span></span></label></div>
    <div class="a-spoolbox__row"><input type="text" data-label value="${esc(s.label)}" placeholder="Etichetta personalizzata (es. In macchina)" aria-label="Etichetta personalizzata bobina ${i + 1}" style="flex:1;min-width:0;border:0;background:var(--a-field-bg);border-radius:10px;padding:9px 12px;font:inherit;font-size:16px;color:var(--text)">
      ${form.spools.length > 1 ? `<button type="button" class="a-spoolbox__del" data-del aria-label="Elimina bobina ${i + 1}">Elimina</button>` : ""}</div>
  </div>`;
}
function updateSpoolBox(form, i, root = document) {
  const box = $(`.a-spoolbox[data-i="${i}"]`, root); if (!box) return;
  const s = form.spools[i]; const st = stateFor(s.pct, s.sealed); const v = s.sealed ? 100 : s.pct;
  $("[data-pct]", box).textContent = v + "%";
  $("[data-g]", box).textContent = "~" + Math.round((v / 100) * (+form.weight || CONFIG.defaultWeightG)) + " g";
  const b = $("[data-badge]", box); b.className = "badge badge--" + st; b.textContent = s.label.trim() || STOCK_LABELS[st];
  const r = $("input[type=range]", box); r.style.setProperty("--v", v + "%"); r.setAttribute("aria-valuetext", `${v}%, ${STOCK_LABELS[st]}`);
}
function wireSpools(root, form, onChange, onStructure) {
  $$(".a-spoolbox", root).forEach((box) => {
    const i = +box.dataset.i; const s = form.spools[i];
    const r = $("input[type=range]", box);
    r.addEventListener("input", () => { const v = +r.value; if (v !== s.pct) haptic(); s.pct = v; updateSpoolBox(form, i, root); onChange(); });
    $("[data-sealed]", box).addEventListener("change", (e) => {
      s.sealed = e.target.checked; if (s.sealed) s.pct = 100;
      r.disabled = s.sealed; r.value = s.sealed ? 100 : s.pct; updateSpoolBox(form, i, root); onChange();
    });
    $("[data-label]", box).addEventListener("input", (e) => { s.label = e.target.value; updateSpoolBox(form, i, root); onChange(); });
    const del = $("[data-del]", box);
    if (del) del.addEventListener("click", () => { form.spools.splice(i, 1); onStructure(); });
  });
}

/* Modifica rapida: solo la rimanenza */
function openQuickStock(f) {
  closeOpenRow();
  const form = formFrom(f);
  const sh = openSheet({ title: f.name, auto: true, left: { label: "Annulla" }, right: { label: "Salva", strong: true, fn: () => {
    const it = clone(f);
    it.stock = form.spools.map((s) => { const st = { s: stateFor(s.pct, s.sealed), pct: s.sealed ? 100 : s.pct }; if (s.label.trim()) st.label = s.label.trim(); return st; });
    it.updatedAt = nowIso();
    sh.close(true);
    if (JSON.stringify(it.stock) === JSON.stringify(f.stock)) return;
    doOp({ kind: "update", item: it, message: stockMessage(f, it) }, { toastText: "Rimanenza aggiornata." });
  } } });
  const body = sh.root.body;
  const render = () => { body.innerHTML = `<div class="a-group">${form.spools.map((s, i) => spoolBox(form, s, i)).join("")}</div>`; wireSpools(body, form, () => {}, render); };
  render();
}

/* ----- selettore marca ----- */
function pickerPage(sh, { title, items, selectedId, searchPlaceholder, onPick, groupBy, footer }) {
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="a-search" style="margin-top:4px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="${esc(searchPlaceholder || "Cerca")}" aria-label="${esc(searchPlaceholder || "Cerca")}"></div><div data-list></div>`;
  const page = sh.push({ title, left: { html: ICON.back + "<span>Indietro</span>", aria: "Indietro", fn: () => sh.pop() }, body: wrap });
  const listEl = $("[data-list]", wrap), input = $("input", wrap);
  const draw = (q) => {
    q = (q || "").trim().toLowerCase();
    const vis = items.filter((it) => !q || it.search.includes(q));
    const groups = groupBy ? groupBy(vis) : [["", vis]];
    listEl.innerHTML = groups.filter(([, g]) => g.length).map(([name, g]) =>
      (name ? `<div class="a-section-idx">${esc(name)}</div>` : "") +
      `<div class="a-group">${g.map((it) => `<button class="a-cell" type="button" data-id="${esc(it.id)}"><span class="a-pick-row" style="flex:1;min-width:0">${it.icon || ""}<span class="a-cell__main"><span class="a-cell__title">${esc(it.title)}${it.tag || ""}</span>${it.sub ? `<span class="a-cell__sub">${esc(it.sub)}</span>` : ""}</span></span>${it.id === selectedId ? ICON.check.replace("<svg", '<svg class="a-check"') : ""}</button>`).join("")}</div>`).join("") +
      (vis.length ? "" : `<p class="a-empty" style="padding:24px">Nessun risultato per “${esc(q)}”.</p>`) + (footer || "");
  };
  draw("");
  input.addEventListener("input", debounce(() => draw(input.value), 40));
  listEl.addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (!b) return; const it = items.find((x) => x.id === b.dataset.id) || { id: b.dataset.id }; haptic(); onPick(it, page); });
  return page;
}
function pickBrand(sh, form, done) {
  const list = brands().slice().sort((a, b) => (a.popularity || 99) - (b.popularity || 99) || a.name.localeCompare(b.name));
  const items = list.map((b) => ({ id: b.id, title: b.name, search: b.name.toLowerCase(), sub: b.materials.length ? `${b.materials.length} ${b.materials.length === 1 ? "linea" : "linee"}` : "Catalogo da scaricare",
    icon: brandAvatar(b) }));
  items.push({ id: "__other", title: "Altro…", search: "altro", sub: "Scrivi la marca a mano", icon: `<span class="a-avatar" style="background:#8e8e93" aria-hidden="true">+</span>` });
  pickerPage(sh, { title: "Marca", items, selectedId: form.brandId, searchPlaceholder: "Cerca marca", onPick: async (it) => {
    if (it.id === "__other") { const name = await promptBox("Altra marca", "Come si chiama?", form.brandId ? "" : form.brand); if (!name) return; form.brand = name; form.brandId = null; }
    else { const b = findBrand(it.id); if (form.brandId !== b.id) { form.material = ""; form.materialId = null; form.colorName = ""; form.colorId = null; form.catalogRef = null; } form.brand = b.name; form.brandId = b.id; }
    sh.pop(); done();
  } });
}
function pickMaterial(sh, form, done) {
  const b = form.brandId ? findBrand(form.brandId) : null;
  const mats = b ? b.materials.filter((m) => !m.hidden) : [];
  const items = mats.map((m) => ({ id: m.id, title: m.name, search: (m.name + " " + m.type).toLowerCase(), sub: `${m.type} · ${m.colors.filter((c) => !c.hidden).length} colori${m.weightG ? " · " + m.weightG + " g" : ""}`, tag: m.discontinued ? '<span class="a-tag a-tag--warn">Non più in catalogo</span>' : "" }));
  items.push({ id: "__other", title: "Altro…", search: "altro", sub: "Scrivi il materiale a mano" });
  pickerPage(sh, { title: "Materiale", items, selectedId: form.materialId, searchPlaceholder: "Cerca materiale",
    footer: b && !mats.length ? `<p class="a-hint" style="padding:0 16px">Per ${esc(b.name)} il catalogo non è ancora stato scaricato: usa “Altro…” oppure lancia “Aggiorna catalogo ora” nella scheda Catalogo.</p>` : "",
    onPick: async (it) => {
      if (it.id === "__other") { const name = await promptBox("Altro materiale", "Es. PLA Silk, PETG HF", form.materialId ? "" : form.material); if (!name) return; form.material = name; form.materialId = null; if (!form.typeTouched || !form.type) form.type = typeFor(name); }
      else {
        const m = mats.find((x) => x.id === it.id);
        if (form.materialId !== m.id) { form.colorName = ""; form.colorId = null; form.catalogRef = null; }
        form.material = m.name; form.materialId = m.id; form.type = m.type || typeFor(m.name); form.typeTouched = false;
        if (m.weightG) form.weight = m.weightG;
      }
      sh.pop(); done();
    } });
}
function pickColor(sh, form, done) {
  const b = form.brandId ? findBrand(form.brandId) : null;
  const m = b && form.materialId ? b.materials.find((x) => x.id === form.materialId) : null;
  const cols = m ? m.colors.filter((c) => !c.hidden) : [];
  const items = cols.map((c) => ({ id: c.id, title: c.name, search: (c.name + " " + (c.sku || "") + " " + (FINISH_LABEL[c.finish] || "")).toLowerCase(), sub: [c.sku, c.hexSource === "official" ? "hex ufficiale" : c.hexSource === "approx" ? "colore indicativo" : ""].filter(Boolean).join(" · "),
    tag: c.discontinued ? '<span class="a-tag a-tag--warn">Non più in catalogo</span>' : "", finish: c.finish || "glossy",
    icon: spoolHTML({ color: c.finish === "transparent" ? "clear" : c.hex || "#c7c7cc", finish: c.finish, hexes: c.hexes }) }));
  const groupBy = (vis) => FINISHES.map(([k, label]) => [label, vis.filter((x) => (x.finish || "glossy") === k)]).concat([["Altro", vis.filter((x) => !FINISH_LABEL[x.finish])]]);
  const footer = `<div class="a-group"><button class="a-cell a-cell--accent" type="button" id="c-custom">Colore personalizzato…</button></div>` +
    (b && m && !cols.length ? `<p class="a-hint" style="padding:0 16px">Nessun colore in catalogo per questa linea: creane uno personalizzato.</p>` : "");
  const page = pickerPage(sh, { title: "Colore", items, selectedId: form.colorId, searchPlaceholder: "Cerca colore o codice", groupBy, footer, onPick: (it) => {
    const c = cols.find((x) => x.id === it.id);
    form.colorName = c.name; form.colorId = c.id; form.hex = c.hex || "#7f7f7f"; form.hexes = c.hexes || null; form.finish = c.finish || "glossy"; form.catalogRef = c.id;
    sh.pop(); done();
  } });
  page.body.addEventListener("click", (e) => { if (e.target.closest("#c-custom")) customColorPage(sh, form, done); });
}
function customColorPage(sh, form, done) {
  const tmp = { name: form.colorId ? "" : form.colorName, hex: form.hex && form.hex !== "clear" ? form.hex : "#7f7f7f", finish: form.finish || "glossy" };
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="a-preview" style="padding:16px 0" data-prev></div><div class="a-group">
    <div class="a-field"><label for="cc-name">Nome</label><input type="text" id="cc-name" value="${esc(tmp.name)}" placeholder="Es. Verde salvia" autocomplete="off"></div>
    <div class="a-field"><label for="cc-hex">Colore</label><span style="flex:1"></span><input type="color" id="cc-hex" value="${esc(tmp.hex)}"><span class="a-mono" data-hex>${esc(tmp.hex)}</span></div>
    <div class="a-field"><label for="cc-fin">Finitura</label><select id="cc-fin">${FINISHES.map(([k, l]) => `<option value="${k}" ${k === tmp.finish ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div></div>`;
  const page = sh.push({ title: "Colore personalizzato", left: { html: ICON.back + "<span>Colori</span>", aria: "Indietro", fn: () => sh.pop() }, right: { label: "Fine", strong: true, fn: () => {
    const name = $("#cc-name", wrap).value.trim(); if (!name) return alertBox("Manca il nome", "Dai un nome al colore.");
    form.colorName = name; form.colorId = null; form.catalogRef = null; form.hex = tmp.hex; form.hexes = null; form.finish = tmp.finish;
    sh.pop(); sh.pop(); done();
  } }, body: wrap });
  const prev = () => { $("[data-prev]", wrap).innerHTML = spoolHTML({ color: tmp.finish === "transparent" ? "clear" : tmp.hex, finish: tmp.finish, cls: "a-nomargin" }); $("[data-hex]", wrap).textContent = tmp.finish === "transparent" ? "trasparente" : tmp.hex; };
  $("#cc-hex", wrap).addEventListener("input", (e) => { tmp.hex = e.target.value; prev(); });
  $("#cc-fin", wrap).addEventListener("change", (e) => { tmp.finish = e.target.value; prev(); });
  prev(); void page;
}
function promptBox(title, placeholder, value = "") {
  return new Promise((resolve) => {
    const w = document.createElement("div"); w.className = "a-alert-wrap";
    w.innerHTML = `<div class="a-alert" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="a-alert__body"><h3>${esc(title)}</h3><input type="text" value="${esc(value)}" placeholder="${esc(placeholder)}" style="margin-top:12px;width:100%;font:inherit;font-size:16px;padding:8px 10px;border-radius:8px;border:0.5px solid var(--a-sep);background:var(--a-field-bg);color:var(--text)"></div>
      <div class="a-alert__btns"><button type="button" data-v="0">Annulla</button><button type="button" data-v="1" class="is-strong">OK</button></div></div>`;
    const inp = $("input", w);
    const done = (ok) => { w.remove(); resolve(ok ? inp.value.trim() : null); };
    w.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) done(b.dataset.v === "1"); });
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") done(true); });
    document.body.appendChild(w); setTimeout(() => inp.focus(), 50);
  });
}

/* =========================================================
   CATALOGO
   ========================================================= */
const catCount = (b) => b.materials.reduce((n, m) => n + m.colors.filter((c) => !c.hidden).length, 0);
const wfState = store.get("wf", { status: null, conclusion: null, at: null, url: null });
function renderCatalog() {
  const root = $("#cat-root"); const cat = state.catalog;
  const all = cat ? cat.brands : [];
  const total = all.reduce((n, b) => n + catCount(b), 0);
  const entries = (state.changelog && state.changelog.entries) || [];
  const wfTxt = wfState.status === "in_progress" || wfState.status === "queued" ? '<span class="a-statusdot a-statusdot--run"></span>In corso…'
    : wfState.conclusion === "success" ? `<span class="a-statusdot a-statusdot--ok"></span>Completato ${ago(wfState.at)}`
    : wfState.conclusion ? `<span class="a-statusdot a-statusdot--err"></span>Errore ${ago(wfState.at)}` : "";
  root.innerHTML = `<div class="a-large"><h1 id="cat-title">Catalogo</h1></div>
    <p class="a-summary">${cat ? `Aggiornato il ${fmtDate(cat.updatedAt)} · ${all.filter((b) => !b.hidden).length} marche · ${total} colori` : "Catalogo non ancora caricato."}</p>
    <div class="a-actions">
      <button class="btn btn--primary a-actbtn" type="button" id="cat-sync"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/></svg><span>Aggiorna</span></button>
      <button class="btn btn--ghost a-actbtn" type="button" id="cat-news"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.1 5.4 5.4 2.1-5.4 2.1L12 18.5l-2.1-5.4L4.5 11l5.4-2.1z"/></svg><span>Novità${entries[0] ? `<small>${esc(fmtDate(entries[0].date))}</small>` : ""}</span></button>
    </div>
    ${wfTxt ? `<p class="a-actions__status">${wfTxt}</p>` : ""}
    <p class="a-group__title">Marche</p>
    <div class="a-group">${all.slice().sort((a, b) => (a.popularity || 99) - (b.popularity || 99)).map((b) => `<button class="a-cell" type="button" data-brand="${esc(b.id)}">
      ${brandAvatar(b, b.hidden)}
      <span class="a-cell__main"><span class="a-cell__title">${esc(b.name)}${b.source === "manual" ? '<span class="a-tag">Tua</span>' : ""}${b.hidden ? '<span class="a-tag">Nascosta</span>' : ""}</span>
      <span class="a-cell__sub">${b.materials.length ? `${b.materials.length} linee · ${catCount(b)} colori · ${b.lastSync ? "agg. " + fmtDate(b.lastSync) : "mai aggiornata"}` : b.source === "manual" ? "Nessuna linea" : "Da scaricare al primo aggiornamento"}</span></span>${ICON.chev}</button>`).join("")}
      <button class="a-cell a-cell--accent" type="button" id="cat-addbrand">Aggiungi marca…</button></div>
    <p class="a-group__foot">L'aggiornamento automatico gira ogni lunedì mattina. Le marche, i materiali e i colori che aggiungi o correggi qui non vengono mai sovrascritti.</p>`;
  $("#cat-sync", root).addEventListener("click", runCatalogSync);
  $("#cat-news", root).addEventListener("click", () => pushPage({ title: "Novità", render: renderNews }));
  $("#cat-addbrand", root).addEventListener("click", () => editBrand(null));
  $$("[data-brand]", root).forEach((el) => el.addEventListener("click", () => openBrand(el.dataset.brand)));
  if (wfState.status === "in_progress" || wfState.status === "queued") pollWorkflow();
}
function renderNews(root) {
  const entries = (state.changelog && state.changelog.entries) || [];
  root.innerHTML = `<div class="a-large"><h1>Novità</h1></div>` + (entries.length ? `<ul class="a-group a-changelog" style="list-style:none;padding:0">${entries.slice(0, 40).map((e) => `<li>${esc(e.summary)}<small>${esc(fmtDateTime(e.date))}</small>${(e.items || []).slice(0, 12).map((it) => `<small>• ${esc(it)}</small>`).join("")}</li>`).join("")}</ul>` : `<p class="a-empty">Ancora nessuna novità.</p>`);
}
function openBrand(id) {
  const b = findBrand(id); if (!b) return;
  pushPage({ title: b.name, render: (root) => {
    const bb = findBrand(id); if (!bb) { root.innerHTML = ""; return; }
    root.innerHTML = `<div class="a-large"><h1>${esc(bb.name)}</h1></div>
      <p class="a-summary">${bb.lastSync ? "Ultimo aggiornamento riuscito: " + esc(fmtDateTime(bb.lastSync)) : "Mai aggiornata automaticamente"}${bb.syncSource ? "<br>Fonte: " + esc(bb.syncSource) : ""}</p>
      <div class="a-group">
        ${bb.website ? `<a class="a-cell a-cell--accent" href="${esc(bb.website)}" target="_blank" rel="noopener"><span class="a-cell__main">Sito ufficiale</span>${ICON.ext}</a>` : ""}
        <button class="a-cell" type="button" data-edit><span class="a-cell__main">Modifica marca</span>${ICON.chev}</button>
        <button class="a-cell" type="button" data-hide><span class="a-cell__main">${bb.hidden ? "Mostra di nuovo" : "Nascondi dalla scelta"}</span></button>
      </div>
      <p class="a-group__title">Materiali</p>
      <div class="a-group">${bb.materials.map((m) => `<button class="a-cell" type="button" data-mat="${esc(m.id)}"><span class="a-cell__main"><span class="a-cell__title">${esc(m.name)}${m.source === "manual" ? '<span class="a-tag">Tuo</span>' : ""}${m.hidden ? '<span class="a-tag">Nascosto</span>' : ""}${m.discontinued ? '<span class="a-tag a-tag--warn">Non più in catalogo</span>' : ""}</span><span class="a-cell__sub">${esc(m.type)} · ${m.colors.length} colori${m.weightG ? " · " + m.weightG + " g" : ""}</span></span>${ICON.chev}</button>`).join("")}
        <button class="a-cell a-cell--accent" type="button" data-addmat>Aggiungi materiale…</button></div>`;
    $("[data-edit]", root).addEventListener("click", () => editBrand(bb));
    $("[data-hide]", root).addEventListener("click", () => catalogEdit((c) => { const x = c.brands.find((y) => y.id === id); x.hidden = !x.hidden; x.userEdited = true; }, `Catalogo: ${bb.hidden ? "mostrata" : "nascosta"} la marca ${bb.name}`));
    $("[data-addmat]", root).addEventListener("click", () => editMaterial(bb, null));
    $$("[data-mat]", root).forEach((el) => el.addEventListener("click", () => openMaterial(id, el.dataset.mat)));
  } });
}
function openMaterial(bid, mid) {
  const get = () => { const b = findBrand(bid); return b ? { b, m: b.materials.find((x) => x.id === mid) } : {}; };
  const { m } = get(); if (!m) return;
  pushPage({ title: m.name, render: (root) => {
    const { b, m } = get(); if (!m) { root.innerHTML = ""; return; }
    const groups = FINISHES.map(([k, l]) => [l, m.colors.filter((c) => (c.finish || "glossy") === k)]).filter(([, g]) => g.length);
    root.innerHTML = `<div class="a-large"><h1>${esc(m.name)}</h1></div><p class="a-summary">${esc(b.name)} · tipo ${esc(m.type)}${m.weightG ? " · " + m.weightG + " g" : ""}</p>
      <div class="a-group">${m.url ? `<a class="a-cell a-cell--accent" href="${esc(m.url)}" target="_blank" rel="noopener"><span class="a-cell__main">Pagina ufficiale</span>${ICON.ext}</a>` : ""}
        <button class="a-cell" type="button" data-edit><span class="a-cell__main">Modifica materiale</span>${ICON.chev}</button>
        <button class="a-cell" type="button" data-hide><span class="a-cell__main">${m.hidden ? "Mostra di nuovo" : "Nascondi dalla scelta"}</span></button></div>
      ${groups.map(([l, g]) => `<p class="a-group__title">${esc(l)}</p><div class="a-group">${g.map((c) => `<button class="a-cell" type="button" data-col="${esc(c.id)}"><span class="a-pick-row" style="flex:1;min-width:0">${spoolHTML({ color: c.finish === "transparent" ? "clear" : c.hex || "#c7c7cc", finish: c.finish, hexes: c.hexes })}<span class="a-cell__main"><span class="a-cell__title">${esc(c.name)}${c.source === "manual" ? '<span class="a-tag">Tuo</span>' : ""}${c.hidden ? '<span class="a-tag">Nascosto</span>' : ""}${c.discontinued ? '<span class="a-tag a-tag--warn">Non più in catalogo</span>' : ""}${c.verified === false ? '<span class="a-tag">Da verificare</span>' : ""}</span><span class="a-cell__sub">${esc([c.sku, c.hex, c.hexSource === "official" ? "ufficiale" : c.hexSource === "swatch" ? "dal campione" : "indicativo"].filter(Boolean).join(" · "))}</span></span></span>${ICON.chev}</button>`).join("")}</div>`).join("")}
      <div class="a-group"><button class="a-cell a-cell--accent" type="button" data-addcol>Aggiungi colore…</button></div>`;
    $("[data-edit]", root).addEventListener("click", () => editMaterial(b, m));
    $("[data-hide]", root).addEventListener("click", () => catalogEdit((c) => { const x = findIn(c, bid, mid); x.hidden = !x.hidden; x.userEdited = true; }, `Catalogo: ${m.hidden ? "mostrato" : "nascosto"} ${b.name} ${m.name}`));
    $("[data-addcol]", root).addEventListener("click", () => editColor(b, m, null));
    $$("[data-col]", root).forEach((el) => el.addEventListener("click", () => editColor(b, m, m.colors.find((c) => c.id === el.dataset.col))));
  } });
}
const findIn = (cat, bid, mid, cid) => {
  const b = cat.brands.find((x) => x.id === bid); if (!mid) return b;
  const m = b && b.materials.find((x) => x.id === mid); if (!cid) return m;
  return m && m.colors.find((x) => x.id === cid);
};
/* Fogli per aggiungere / modificare voci del catalogo */
function formSheet(title, fields, onSave, extra) {
  const sh = openSheet({ title, auto: true, left: { label: "Annulla" }, right: { label: "Salva", strong: true, fn: () => {
    const vals = {}; fields.forEach((f) => { const el = $("#ff-" + f.k, sh.root.body); vals[f.k] = f.type === "number" ? (el.value === "" ? null : +el.value) : el.value.trim(); });
    const missing = fields.find((f) => f.required && !vals[f.k]); if (missing) return alertBox("Manca un campo", `Compila “${missing.label}”.`);
    sh.close(true); onSave(vals);
  } } });
  sh.root.body.innerHTML = `<div class="a-group">${fields.map((f) => f.type === "select"
    ? `<div class="a-field"><label for="ff-${f.k}">${esc(f.label)}</label><select id="ff-${f.k}">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${v === f.value ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`
    : f.type === "color" ? `<div class="a-field"><label for="ff-${f.k}">${esc(f.label)}</label><span style="flex:1"></span><input type="color" id="ff-${f.k}" value="${esc(f.value || "#7f7f7f")}"></div>`
    : `<div class="a-field"><label for="ff-${f.k}">${esc(f.label)}</label><input type="${f.type || "text"}" id="ff-${f.k}" value="${esc(f.value == null ? "" : f.value)}" placeholder="${esc(f.ph || "")}" ${f.type === "number" ? 'inputmode="numeric"' : ""} autocomplete="off"></div>`).join("")}</div>` + (extra || "");
  return sh;
}
function editBrand(b) {
  formSheet(b ? "Modifica marca" : "Nuova marca", [
    { k: "name", label: "Nome", value: b ? b.name : "", required: true, ph: "Es. Polymaker" },
    { k: "website", label: "Sito", type: "url", value: b ? b.website : "", ph: "https://…" },
  ], (v) => catalogEdit((c) => {
    if (b) { const x = c.brands.find((y) => y.id === b.id); Object.assign(x, v); x.userEdited = true; }
    else {
      let id = slug(v.name); if (c.brands.some((y) => y.id === id)) id += "-" + Date.now().toString(36).slice(-3);
      c.brands.push({ id, name: v.name, website: v.website, source: "manual", lastSync: null, popularity: 50, materials: [] });
    }
  }, b ? `Catalogo: modificata la marca ${v.name}` : `Catalogo: aggiunta la marca ${v.name}`));
}
function editMaterial(b, m) {
  formSheet(m ? "Modifica materiale" : "Nuovo materiale", [
    { k: "name", label: "Nome", value: m ? m.name : "", required: true, ph: "Es. PLA Matte" },
    { k: "type", label: "Tipo", value: m ? m.type : "", ph: "Es. PLA" },
    { k: "weightG", label: "Peso (g)", type: "number", value: m ? m.weightG : 1000 },
    { k: "url", label: "Pagina", type: "url", value: m ? m.url : "", ph: "https://…" },
  ], (v) => catalogEdit((c) => {
    const bb = c.brands.find((y) => y.id === b.id);
    if (!v.type) v.type = typeFor(v.name);
    if (m) { Object.assign(bb.materials.find((y) => y.id === m.id), v, { userEdited: true }); }
    else {
      let id = b.id + "/" + slug(normKey(v.name)); if (bb.materials.some((y) => y.id === id)) id += "-" + Date.now().toString(36).slice(-3);
      bb.materials.push({ id, name: v.name, type: v.type, weightG: v.weightG, url: v.url || null, discontinued: false, source: "manual", colors: [] });
    }
  }, m ? `Catalogo: modificato ${b.name} ${v.name}` : `Catalogo: aggiunto ${b.name} ${v.name}`));
}
function editColor(b, m, col) {
  const sh = formSheet(col ? "Modifica colore" : "Nuovo colore", [
    { k: "name", label: "Nome", value: col ? col.name : "", required: true },
    { k: "hex", label: "Colore", type: "color", value: col && col.hex ? col.hex : "#7f7f7f" },
    { k: "finish", label: "Finitura", type: "select", value: col ? col.finish || "glossy" : "glossy", options: FINISHES },
    { k: "sku", label: "Codice", value: col ? col.sku : "", ph: "Facoltativo" },
  ], (v) => catalogEdit((c) => {
    const mm = findIn(c, b.id, m.id);
    v.hex = v.hex.toUpperCase();
    if (col) { const x = mm.colors.find((y) => y.id === col.id); if (x.hex !== v.hex) x.hexSource = "manual"; Object.assign(x, v, { userEdited: true }); }
    else {
      let id = m.id + "/" + (v.sku || slug(v.name)); if (mm.colors.some((y) => y.id === id)) id += "-" + Date.now().toString(36).slice(-3);
      mm.colors.push({ id, name: v.name, sku: v.sku || null, hex: v.hex, hexSource: "manual", finish: v.finish, imageUrl: null, url: null, discontinued: false, verified: true, source: "manual" });
    }
  }, col ? `Catalogo: modificato colore ${v.name} (${b.name} ${m.name})` : `Catalogo: aggiunto colore ${v.name} (${b.name} ${m.name})`),
  col ? `<div class="a-group"><button class="a-cell" type="button" id="ff-hide">${col.hidden ? "Mostra di nuovo" : "Nascondi dalla scelta"}</button></div>` : "");
  const hide = $("#ff-hide", sh.root.body);
  if (hide) hide.addEventListener("click", () => { sh.close(true); catalogEdit((c) => { const x = findIn(c, b.id, m.id, col.id); x.hidden = !x.hidden; x.userEdited = true; }, `Catalogo: ${col.hidden ? "mostrato" : "nascosto"} colore ${col.name} (${b.name} ${m.name})`); });
}
/* Salva una modifica del catalogo (stessa logica SHA dei filamenti, senza coda offline) */
async function catalogEdit(mutate, message) {
  if (!state.catalog) return alertBox("Catalogo non caricato", "Riprova quando sei online.");
  const local = clone(state.catalog); mutate(local); local.updatedAt = nowIso();
  state.catalog = local; store.set("cache.catalogo", local); renderCatalog(); refreshPush();
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const remote = await readFile(CONFIG.fileCatalogo);
      const doc = remote.json; mutate(doc); doc.updatedAt = nowIso();
      try { await writeFile(CONFIG.fileCatalogo, doc, message, remote.sha); state.catalog = doc; store.set("cache.catalogo", doc); toast("Catalogo salvato."); renderCatalog(); refreshPush(); return; }
      catch (e) { if ((e.status === 409 || e.status === 422) && attempt < 3) { await sleep(500); continue; } throw e; }
    }
  } catch (e) { toast(errText(e), { err: true }); loadCatalog().then(refreshPush).catch(() => {}); }
}
/* Avvia la GitHub Action e ne segue lo stato */
async function runCatalogSync() {
  if (wfState.status === "in_progress" || wfState.status === "queued") return toast("L'aggiornamento è già in corso.");
  const { branch } = repoCfg();
  try {
    await gh(`/{repo}/actions/workflows/${CONFIG.workflow}/dispatches`, { method: "POST", body: { ref: branch } });
    Object.assign(wfState, { status: "queued", conclusion: null, at: nowIso(), startedAfter: Date.now() - 5000 }); store.set("wf", wfState);
    toast("Aggiornamento avviato: ci vogliono alcuni minuti.");
    renderCatalog(); pollWorkflow();
  } catch (e) {
    if (e.status === 403 || e.status === 404) alertBox("Non riesco ad avviarlo", "Serve il permesso Actions: Read and write nel token, e il file .github/workflows/" + CONFIG.workflow + " nel repository.");
    else toast(errText(e), { err: true });
  }
}
let wfTimer = null;
async function pollWorkflow() {
  clearTimeout(wfTimer);
  try {
    const r = await gh(`/{repo}/actions/workflows/${CONFIG.workflow}/runs?per_page=1&_=${Date.now()}`);
    const run = r.workflow_runs && r.workflow_runs[0];
    if (run && (!wfState.startedAfter || new Date(run.created_at).getTime() >= wfState.startedAfter)) {
      const was = wfState.status;
      Object.assign(wfState, { status: run.status, conclusion: run.conclusion, at: run.updated_at, url: run.html_url }); store.set("wf", wfState);
      if (run.status === "completed" && was !== "completed") {
        if (run.conclusion === "success") { toast("Catalogo aggiornato ✓"); await loadCatalog(); }
        else toast("L'aggiornamento del catalogo non è riuscito: guarda le issue del repository.", { err: true, sticky: true });
      }
      if (state.tab === "catalog" && !pushStack.length) renderCatalog();
    }
  } catch { /* riprovo */ }
  if (wfState.status !== "completed") wfTimer = setTimeout(pollWorkflow, 10000);
}

/* =========================================================
   IMPOSTAZIONI E CRONOLOGIA
   ========================================================= */
function renderSettings() {
  const root = $("#set-root"); const cfg = repoCfg(); const icon = store.get("icon", "default");
  root.innerHTML = `<div class="a-large"><img class="a-large__logo js-themelogo" src="${themeLogo()}" alt="" width="40" height="40"><h1 id="set-title">Impostazioni</h1></div>
    <div class="a-group">
      <a class="a-cell a-cell--accent" href="${esc(CONFIG.siteUrl)}" target="_blank" rel="noopener"><span class="a-cell__main">Apri il sito</span>${ICON.ext}</a>
      <button class="a-cell" type="button" id="s-history"><span class="a-cell__main">Cronologia modifiche</span>${ICON.chev}</button>
    </div>
    <div class="a-group">
      <div class="a-cell" style="cursor:default"><span class="a-cell__main">Versione</span><span class="a-cell__val">${esc(CONFIG.version)}</span></div>
      <button class="a-cell" type="button" id="s-clear"><span class="a-cell__main">Svuota la copia salvata</span></button>
    </div>
    <div class="a-group"><button class="a-cell a-cell--danger" type="button" id="s-logout">Esci</button></div>
    <p class="a-group__foot">“Esci” cancella il token da questo telefono. I filamenti sul sito restano dove sono.</p>
    <details class="a-disclosure">
      <summary class="a-group"><span class="a-cell"><span class="a-cell__main">GitHub</span>${ICON.chev}</span></summary>
      <div class="a-group">
        <button class="a-cell a-cell--accent" type="button" id="s-test">Prova il token</button>
        <button class="a-cell a-cell--accent" type="button" id="s-change">Cambia token…</button>
      </div>
      <div id="s-test-res"></div>
      <div class="a-group">
        <div class="a-field"><label for="s-owner">Proprietario</label><input type="text" id="s-owner" value="${esc(cfg.owner)}" autocapitalize="off" autocomplete="off" spellcheck="false"></div>
        <div class="a-field"><label for="s-repo">Repository</label><input type="text" id="s-repo" value="${esc(cfg.repo)}" autocapitalize="off" autocomplete="off" spellcheck="false"></div>
        <div class="a-field"><label for="s-branch">Branch</label><input type="text" id="s-branch" value="${esc(cfg.branch)}" autocapitalize="off" autocomplete="off" spellcheck="false"></div>
      </div>
    </details>`;
  const saveCfg = (k) => (e) => { const v = e.target.value.trim(); if (v) store.set(k, v); };
  $("#s-owner", root).addEventListener("change", saveCfg("owner"));
  $("#s-repo", root).addEventListener("change", saveCfg("repo"));
  $("#s-branch", root).addEventListener("change", saveCfg("branch"));
  $("#s-test", root).addEventListener("click", async () => { const box = $("#s-test-res", root); box.innerHTML = `<p class="a-group__foot">Controllo…</p>`; box.innerHTML = testHTML(await testToken()); });
  $("#s-change", root).addEventListener("click", async () => { const t = await promptBox("Nuovo token", "github_pat_…"); if (!t) return; state.token = t; store.set("token", t); renderSettings(); refreshAll(true); });
  $("#s-history", root).addEventListener("click", () => pushPage({ title: "Cronologia", render: renderHistory }));
  $("#s-clear", root).addEventListener("click", async () => { if (await confirmBox("Svuotare la copia salvata?", "Riscarico tutto da GitHub. Le modifiche in attesa restano.", "Svuota")) { store.del("cache.filamenti"); store.del("cache.catalogo"); store.del("cache.changelog"); refreshAll(true); } });
  $("#s-logout", root).addEventListener("click", async () => {
    if (!(await confirmBox("Uscire?", state.queue.length ? `Hai ${state.queue.length} modifiche non ancora salvate su GitHub: andranno perse.` : "Il token verrà cancellato da questo telefono.", "Esci", true))) return;
    store.del("token"); store.del("queue"); state.token = ""; state.queue = []; showWelcome();
  });
}
async function testToken() {
  const res = { repo: null, read: null, write: null, actions: null, user: null };
  try { const r = await gh(`/{repo}`); res.repo = true; res.user = r.full_name; } catch (e) { res.repo = e; return res; }
  try { await readFile(CONFIG.fileFilamenti); res.read = true; } catch (e) { res.read = e; }
  // Prova di scrittura senza cambiare nulla: uno SHA volutamente sbagliato → 409/422 = permesso c'è, 403/404 = manca
  try {
    await gh(`/{repo}/contents/${CONFIG.fileFilamenti}`, { method: "PUT", body: { message: "prova permessi (non viene salvato nulla)", content: b64encode("{}"), sha: "0000000000000000000000000000000000000000", branch: repoCfg().branch } });
    res.write = true;
  } catch (e) { res.write = e.status === 409 || e.status === 422 ? true : e; }
  try { await gh(`/{repo}/actions/workflows?per_page=1`); res.actions = true; } catch (e) { res.actions = e; }
  return res;
}
function testHTML(r) {
  const line = (ok, good, bad) => `<div class="a-cell" style="cursor:default"><span class="a-statusdot ${ok === true ? "a-statusdot--ok" : "a-statusdot--err"}"></span><span class="a-cell__main">${ok === true ? good : bad}</span></div>`;
  if (r.repo !== true) return `<div class="a-group">${line(false, "", esc(errText(r.repo)))}</div>`;
  return `<div class="a-group">${line(true, "Repository raggiungibile: " + esc(r.user), "")}${line(r.read, "Lettura dei file: ok", "Lettura: " + (r.read && r.read.status === 404 ? "filamenti.json non trovato" : "manca Contents: Read"))}${line(r.write, "Scrittura (Contents: Read and write): ok", "Manca il permesso Contents: Read and write")}${line(r.actions, "Actions: ok (serve per “Aggiorna catalogo ora”)", "Manca il permesso Actions: Read and write")}</div>`;
}
async function renderHistory(root) {
  root.innerHTML = `<div class="a-large"><h1>Cronologia</h1></div><p class="a-summary">Ultime modifiche a filamenti.json. Tocca una voce per ripristinarla.</p><div class="a-group" id="h-list"><div class="a-cell">Carico…</div></div>`;
  try {
    const { branch } = repoCfg();
    const commits = await gh(`/{repo}/commits?path=${CONFIG.fileFilamenti}&sha=${branch}&per_page=40&_=${Date.now()}`);
    const box = $("#h-list", root); if (!box) return;
    box.innerHTML = commits.map((c, i) => `<button class="a-cell" type="button" data-sha="${esc(c.sha)}" data-i="${i}"><span class="a-cell__main"><span class="a-cell__title" style="white-space:normal">${esc(c.commit.message.split("\n")[0])}</span><span class="a-cell__sub">${esc(fmtDateTime(c.commit.author.date))}${i === 0 ? " · versione attuale" : ""}</span></span></button>`).join("") || `<div class="a-cell">Nessuna modifica trovata.</div>`;
    $$("[data-sha]", box).forEach((b) => b.addEventListener("click", async () => {
      const c = commits[+b.dataset.i]; if (+b.dataset.i === 0) return toast("È già la versione attuale.");
      const a = await actionSheet(c.commit.message.split("\n")[0], [{ label: "Ripristina questa versione", k: "r" }]); if (!a) return;
      if (!(await confirmBox("Ripristinare questa versione?", `Il sito tornerà com'era il ${fmtDateTime(c.commit.author.date)}. Potrai comunque annullare.`, "Ripristina"))) return;
      try {
        const old = await readFile(CONFIG.fileFilamenti, c.sha);
        doOp({ kind: "replace", list: listFrom(old.json).map((f) => (f.id ? f : { ...f, id: uid() })), message: `Filamenti: ripristinata la versione del ${fmtDateTime(c.commit.author.date)}` }, { toastText: "Versione ripristinata." });
        setTimeout(() => refreshPush(), 1500);
      } catch (e) { toast(errText(e), { err: true }); }
    }));
  } catch (e) { const box = $("#h-list", root); if (box) box.innerHTML = `<div class="a-cell">${esc(errText(e))}</div>`; }
}

/* =========================================================
   ICONE E TEMA
   ========================================================= */
const darkMQ = matchMedia("(prefers-color-scheme: dark)");
const themeLogo = () => (darkMQ.matches ? "icons/dark-180.png" : "icons/default-180.png");
function applyThemeLogos() { $$(".js-themelogo").forEach((img) => (img.src = themeLogo())); }
darkMQ.addEventListener ? darkMQ.addEventListener("change", applyThemeLogos) : darkMQ.addListener(applyThemeLogos);
function applyTouchIcon() { const l = $("#touch-icon"); if (l) l.href = "icons/default-180.png"; } // icona unica: la scelta della variante è stata tolta

/* =========================================================
   BENVENUTO E AVVIO
   ========================================================= */
function showWelcome() {
  $$(".a-view").forEach((v) => v.setAttribute("aria-hidden", "true"));
  $("#v-welcome").setAttribute("aria-hidden", "false");
  $("#bar").hidden = true; $("#tabs").hidden = true;
  $("#w-token").value = "";
}
$("#w-go").addEventListener("click", async () => {
  const t = $("#w-token").value.trim(); const msg = $("#w-msg");
  if (!t) { msg.textContent = "Incolla prima il token."; return; }
  state.token = t; msg.textContent = "Controllo il token…";
  const r = await testToken();
  if (r.repo !== true) { msg.textContent = errText(r.repo); state.token = ""; return; }
  if (r.write !== true) { msg.textContent = "Il token funziona ma non può scrivere: serve Contents: Read and write."; state.token = ""; return; }
  store.set("token", t);
  if (r.actions !== true) toast("Nota: senza il permesso Actions non potrai avviare l'aggiornamento del catalogo.");
  start();
});
$("#w-token").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#w-go").click(); });
$$(".a-tab").forEach((t) => t.addEventListener("click", () => { if (state.tab === t.dataset.tab && !pushStack.length) { $(views[state.tab]).scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); return; } setTab(t.dataset.tab); }));

function start() {
  $("#v-welcome").setAttribute("aria-hidden", "true");
  $("#bar").hidden = false; $("#tabs").hidden = false;
  setTab("dash");
  refreshAll(false).then(() => { if (wfState.status && wfState.status !== "completed") pollWorkflow(); });
}
function init() {
  applyTouchIcon(); applyThemeLogos();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { /* senza cache offline */ });
  if (!state.token) showWelcome(); else start();
}
init();
