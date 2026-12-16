/* =========================================================
   App Collaboratori · ZRNSTUDIO
   Carica i loghi PNG dei collaboratori sul sito senza passare da nessuno:
   - il logo va in img/collaboratori/ del repository
   - l'elenco sta in collaboratori.json (nome, sito, logo, visibile, ordine)
   - il sito legge collaboratori.json e mostra la fila dei loghi
   Tutto passa da api.github.com con il token salvato solo su questo dispositivo.
   ========================================================= */
const CONFIG = {
  owner: "zirgiangi",
  repo: "zrnstudio-stampa-3d",
  branch: "main",
  file: "collaboratori.json",
  folder: "img/collaboratori",
  site: "https://zirgiangi.github.io/zrnstudio-stampa-3d/",
  raw: "https://raw.githubusercontent.com/zirgiangi/zrnstudio-stampa-3d/main/",
  maxW: 1000, maxH: 400,          // i loghi vengono ridotti a queste misure (il sito li mostra alti 64-80 px)
};

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const store = {
  get(k, d = null) { try { const v = localStorage.getItem("zrn." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("zrn." + k, JSON.stringify(v)); } catch { /* spazio pieno o privato */ } },
  del(k) { try { localStorage.removeItem("zrn." + k); } catch { /* niente */ } },
};

const state = {
  token: store.get("token", ""),   // stessa chiave dell'app Filamenti: se è già salvata qui, non la richiedo
  doc: null, sha: null,
  fresh: {},                       // loghi appena caricati: li mostro dal dispositivo finché il sito non li pubblica
  edit: null,                      // { id|null, file:{b64,dataUrl,w,h,kb}|null }
};

/* ---------------- GitHub ---------------- */
class GhError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function gh(path, opts = {}) {
  const url = `https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}${path}`;
  let res;
  try {
    res = await fetch(url, {
      method: opts.method || "GET", cache: "no-store",
      headers: { Authorization: "Bearer " + state.token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(opts.body ? { "Content-Type": "application/json" } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch { throw new GhError(0, "offline"); }
  if (res.status === 204) return null;
  const txt = await res.text();
  if (!res.ok) { let m = txt; try { m = JSON.parse(txt).message || txt; } catch { /* testo */ } throw new GhError(res.status, m); }
  try { return JSON.parse(txt); } catch { return txt; }
}
function errText(e) {
  if (!(e instanceof GhError)) return (e && e.message) || "Qualcosa è andato storto.";
  if (e.status === 0) return "Sei offline: riprova quando torna la rete.";
  if (e.status === 401) return "Il token non è valido o è scaduto: incollane uno nuovo.";
  if (e.status === 403) return "Il token non può scrivere: serve Contents → Read and write.";
  if (e.status === 404) return "Non trovo il repository: controlla che il token abbia accesso a zrnstudio-stampa-3d.";
  if (e.status === 409 || e.status === 422) return "Il file è cambiato nel frattempo: riprova.";
  if (e.status >= 500) return "GitHub non risponde bene adesso: riprova tra poco.";
  return "Errore GitHub " + e.status + ": " + e.message;
}
const b64enc = (str) => { const b = new TextEncoder().encode(str); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
const b64dec = (b64) => { const s = atob(b64.replace(/\s/g, "")); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new TextDecoder().decode(b); };
const q = () => `?ref=${CONFIG.branch}&_=${Date.now()}`;

async function readDoc() {
  try {
    const meta = await gh(`/contents/${CONFIG.file}${q()}`);
    return { sha: meta.sha, doc: JSON.parse(b64dec(meta.content)) };
  } catch (e) {
    if (e.status === 404) return { sha: null, doc: { aggiornato: null, collaboratori: [] } };
    throw e;
  }
}
/* Legge la versione più recente, applica la modifica e salva. Se qualcuno ha cambiato il file nel frattempo, riprova una volta. */
async function commitDoc(change, message) {
  for (let tent = 0; tent < 2; tent++) {
    const { sha, doc } = await readDoc();
    change(doc);
    doc.aggiornato = new Date().toISOString();
    const body = { message, content: b64enc(JSON.stringify(doc, null, 2) + "\n"), branch: CONFIG.branch };
    if (sha) body.sha = sha;
    try {
      const r = await gh(`/contents/${CONFIG.file}`, { method: "PUT", body });
      state.doc = doc; state.sha = r.content.sha; store.set("cache.collab", doc);
      return;
    } catch (e) { if (!(e.status === 409 || e.status === 422) || tent) throw e; }
  }
}
async function putImage(path, b64, message) {
  return gh(`/contents/${path}`, { method: "PUT", body: { message, content: b64, branch: CONFIG.branch } });
}
async function deleteImage(path, message) {
  if (!path || !path.startsWith(CONFIG.folder + "/")) return;   // tocco solo i loghi caricati da questa app
  try {
    const meta = await gh(`/contents/${path}${q()}`);
    await gh(`/contents/${path}`, { method: "DELETE", body: { message, sha: meta.sha, branch: CONFIG.branch } });
  } catch (e) { if (e.status !== 404) throw e; }
}

/* ---------------- Immagini ---------------- */
/* Legge il file, toglie i bordi trasparenti, lo riduce se è enorme e lo rifà in PNG */
function processImage(file) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || 1000, h = img.naturalHeight || 400;
        if (!img.naturalWidth) { w = 1000; h = 400; }                   // SVG senza misure
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const x = c.getContext("2d"); x.drawImage(img, 0, 0, w, h);
        // ritaglio dei bordi trasparenti, così tutti i loghi hanno lo stesso "respiro" sul sito
        const d = x.getImageData(0, 0, w, h).data;
        let t = h, l = w, b = -1, r = -1;
        for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (d[(yy * w + xx) * 4 + 3] > 8) { if (yy < t) t = yy; if (yy > b) b = yy; if (xx < l) l = xx; if (xx > r) r = xx; }
        if (b < 0) { t = 0; l = 0; b = h - 1; r = w - 1; }               // tutto trasparente: lascio com'è
        const cw = r - l + 1, ch = b - t + 1;
        const k = Math.min(1, CONFIG.maxW / cw, CONFIG.maxH / ch);
        const o = document.createElement("canvas"); o.width = Math.round(cw * k); o.height = Math.round(ch * k);
        const ox = o.getContext("2d"); ox.imageSmoothingQuality = "high"; ox.drawImage(c, l, t, cw, ch, 0, 0, o.width, o.height);
        const dataUrl = o.toDataURL("image/png");
        const b64 = dataUrl.split(",")[1];
        ok({ canvas: o, dataUrl, b64, w: o.width, h: o.height, kb: Math.round(b64.length * 0.75 / 1024), transparent: hasAlpha(d) });
      } catch (e) { ko(e); } finally { URL.revokeObjectURL(url); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Non riesco a leggere questa immagine: prova con un PNG.")); };
    img.src = url;
  });
}
function hasAlpha(d) { for (let i = 3; i < d.length; i += 4 * 97) if (d[i] < 250) return true; return false; }
const slug = (s) => (s || "logo").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "logo";
const niceUrl = (u) => { u = (u || "").trim(); if (!u) return ""; if (!/^https?:\/\//i.test(u)) u = "https://" + u; try { return new URL(u).href; } catch { return ""; } };
const srcOf = (path) => state.fresh[path] || "../" + path;
const logoSrc = (it) => srcOf(it.logo);
const fallback = (path) => `onerror="if(!this.dataset.r){this.dataset.r=1;this.src='${CONFIG.raw}${esc(path)}'}"`;
/* Logo con la sua versione per la dark mode (se c'è) e l'alone dove serve */
const imgTag = (it, cls = "") => {
  const halo = [it.aloneChiaro ? "halo-l" : "", it.aloneScuro ? "halo-d" : ""].join(" ").trim();
  const img = `<img class="${cls} ${halo}" alt="${esc(it.nome)}" src="${esc(logoSrc(it))}" ${fallback(it.logo)}>`;
  return it.logoScuro ? `<picture><source media="(prefers-color-scheme: dark)" srcset="${esc(srcOf(it.logoScuro))}">${img}</picture>` : img;
};

/* ---------------- Interfaccia (stile Gestionale) ---------------- */
let toastTimer;
function toast(msg, err) {
  if (err && /token non è valido/.test(msg)) { store.del("token"); state.token = ""; go("welcome"); $("#w-msg").textContent = msg; return; }
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const t = document.createElement("div"); t.className = "toast is-in"; t.setAttribute("role", "status"); t.textContent = msg;
  if (err) t.style.background = "rgba(142,43,43,.92)";
  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.replace("is-in", "is-out"); setTimeout(() => t.remove(), 300); }, err ? 5500 : 3200);
}
const VIEWS = ["welcome", "home"];
function go(v) {
  VIEWS.forEach((n) => { const el = $("#view-" + n); el.hidden = n !== v; if (n === v) { el.classList.remove("view-in"); void el.offsetWidth; el.classList.add("view-in"); } });
  window.scrollTo(0, 0);
}

const items = () => (state.doc && state.doc.collaboratori) || [];
const visible = () => items().filter((i) => i.visibile !== false);
const host = (u) => (u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
function when(iso) {
  if (!iso) return "—";
  const d = new Date(iso), diff = (Date.now() - d) / 864e5;
  if (diff < 1 && d.getDate() === new Date().getDate()) return "oggi alle " + d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
}

function render() {
  const all = items(), vis = visible();
  // Home: saluto e numeri
  const now = new Date(), h = now.getHours();
  $("#hm-date").textContent = now.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
  $("#hm-hello").textContent = h < 13 ? "Buongiorno" : h < 18 ? "Ciao" : "Buonasera";
  // Elenco
  $("#empty").hidden = all.length > 0;
  $("#list-card").hidden = !all.length;
  $("#list").innerHTML = all.map((it, i) => `
    <div class="lrow${it.visibile === false ? " is-hidden" : ""}" data-id="${esc(it.id)}">
      <div class="lrow__logo">${imgTag(it)}</div>
      <button class="lrow__main" type="button" data-edit aria-label="Modifica ${esc(it.nome)}">
        <span class="lrow__t">${esc(it.nome)}</span>
        <span class="lrow__s">${it.visibile === false ? "Nascosto · " : ""}${esc(host(it.sito) || "Nessun sito")}</span>
      </button>
      <div class="lrow__btns">
        <button class="mini" type="button" data-move="-1" aria-label="Sposta prima" ${i === 0 ? "disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg></button>
        <button class="mini" type="button" data-move="1" aria-label="Sposta dopo" ${i === all.length - 1 ? "disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
      </div>
    </div>`).join("");
  renderPreview();
}
/* Anteprima dal vivo: stessa logica del sito. Se i loghi non ci stanno, scorrono verso destra e ricompaiono a sinistra */
function renderPreview() {
  const box = $("#preview"), tr = $("#preview-track"), vis = visible();
  box.classList.remove("is-moving", "is-still", "is-empty");
  if (!vis.length) { tr.innerHTML = ""; box.classList.add("is-empty"); $("#pv-hint").textContent = ""; return; }
  tr.innerHTML = vis.map((it) => imgTag(it)).join("");
  const imgs = [...tr.querySelectorAll("img")]; let left = imgs.length;
  const done = () => {
    if (--left > 0 || !box.clientWidth) return;
    if (tr.scrollWidth <= box.clientWidth) { box.classList.add("is-still"); $("#pv-hint").textContent = "I loghi stanno tutti nella riga: sul sito restano fermi e centrati."; return; }
    tr.innerHTML += vis.map((it) => imgTag(it)).join("");
    box.style.setProperty("--dur", Math.max(8, tr.scrollWidth / 2 / 40) + "s");
    box.classList.add("is-moving");
    $("#pv-hint").textContent = "Non ci stanno tutti: sul sito scorrono verso destra e ricompaiono dall'altra parte. Passandoci sopra si fermano.";
  };
  imgs.forEach((im) => (im.complete ? done() : (im.addEventListener("load", done, { once: true }), im.addEventListener("error", done, { once: true }))));
}
async function load(quiet) {
  try {
    const r = await readDoc(); state.doc = r.doc; state.sha = r.sha; store.set("cache.collab", r.doc);
    if (!quiet) toast("Elenco aggiornato.");
  } catch (e) {
    state.doc = state.doc || store.get("cache.collab", { collaboratori: [] });
    toast(errText(e), true);
  }
  render();
}

/* ---------------- Scheda nuovo / modifica ---------------- */
const sheet = $("#sheet");
const SIDES = ["light", "dark"];
const other = (s) => (s === "light" ? "dark" : "light");
const BG = { light: [244, 245, 248], dark: [5, 5, 7] };

/* ---- strumenti sulle immagini ---- */
const lum = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
/* Quanto si vede il logo su uno sfondo: quota dei pixel con contrasto sufficiente */
function visibility(cv, side) {
  const x = cv.getContext("2d"), d = x.getImageData(0, 0, cv.width, cv.height).data;
  const Lb = lum(...BG[side]); const step = Math.max(1, Math.floor(d.length / 4 / 6000)) * 4;
  let seen = 0, ok = 0;
  for (let i = 0; i < d.length; i += step) { if (d[i + 3] < 110) continue; seen++; const L = lum(d[i], d[i + 1], d[i + 2]); if ((Math.max(L, Lb) + 0.05) / (Math.min(L, Lb) + 0.05) >= 1.8) ok++; }
  return seen ? ok / seen : 1;
}
function opaque(cv) { const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < d.length; i += 4 * 61) if (d[i] < 250) return false; return true; }
/* Versione tutta bianca / tutta nera (tiene la forma) o con la luminosità invertita (tiene i colori) */
function transform(cv, how, side) {
  if (how === "orig" || how === "halo") return cv;
  const o = document.createElement("canvas"); o.width = cv.width; o.height = cv.height;
  const x = o.getContext("2d"); x.drawImage(cv, 0, 0);
  const im = x.getImageData(0, 0, o.width, o.height), d = im.data;
  const mono = side === "dark" ? [255, 255, 255] : [20, 23, 28];
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    if (how === "mono") { d[i] = mono[0]; d[i + 1] = mono[1]; d[i + 2] = mono[2]; continue; }
    // inverti la luminosità mantenendo la tinta (HSL)
    let r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0, l = (mx + mn) / 2;
    if (mx !== mn) { const dd = mx - mn; s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn);
      h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h /= 6; }
    l = 1 - l;
    const q2 = l < 0.5 ? l * (1 + s) : l + s - l * s, p2 = 2 * l - q2;
    const hue = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p2 + (q2 - p2) * 6 * t : t < 1 / 2 ? q2 : t < 2 / 3 ? p2 + (q2 - p2) * (2 / 3 - t) * 6 : p2; };
    d[i] = Math.round((s ? hue(h + 1 / 3) : l) * 255); d[i + 1] = Math.round((s ? hue(h) : l) * 255); d[i + 2] = Math.round((s ? hue(h - 1 / 3) : l) * 255);
  }
  x.putImageData(im, 0, 0);
  return o;
}
const loadCanvas = (src, raw) => new Promise((ok) => {
  const im = new Image(); im.crossOrigin = "anonymous";
  im.onload = () => { const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext("2d").drawImage(im, 0, 0); ok(c); };
  im.onerror = () => { if (raw) { const r = raw; raw = null; im.src = r; } else ok(null); };
  im.src = src;
});

/* ---- stato della scheda ----
   mode "one": un solo logo, la versione per l'altro sfondo la creo io se serve
   mode "two": due loghi, uno per lo sfondo chiaro e uno per quello scuro (quello che manca lo creo dall'altro) */
function sourceFor(ed, side) { return ed.mode === "one" ? ed.src.one : ed.src[side] || ed.src[other(side)]; }
function outFor(ed, side) { const s = sourceFor(ed, side); return s ? transform(s, ed.opt[side], side) : null; }
function autoOpts(ed) {
  SIDES.forEach((side) => {
    const own = ed.mode === "two" && ed.src[side];
    const s = sourceFor(ed, side); if (!s) return;
    if (own) { ed.opt[side] = visibility(s, side) < 0.3 ? "halo" : "orig"; return; }
    if (visibility(s, side) >= 0.3) { ed.opt[side] = "orig"; return; }
    // non si vede: se è trasparente faccio la versione bianca o nera, altrimenti metto l'alone
    ed.opt[side] = opaque(s) ? "halo" : "mono";
  });
}
function paintSheet() {
  const ed = state.edit; if (!ed) return;
  document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-checked", String(ed.mode === b.dataset.mode)));
  $("#f-modehint").textContent = ed.mode === "one"
    ? "Carichi un logo solo. Se su uno dei due sfondi non si vede, creo io la versione giusta: scegli sotto come."
    : "Carichi due loghi, uno per il sito chiaro e uno per la dark mode. Se ne manca uno lo creo dall'altro.";
  $("#f-change-row").hidden = ed.mode !== "one";
  document.querySelectorAll(".side__up").forEach((b) => { b.hidden = ed.mode !== "two"; const has = ed.src[b.dataset.up]; b.textContent = has ? "Cambia logo" : "Carica logo"; });
  SIDES.forEach((side) => {
    const out = outFor(ed, side), im = $(side === "light" ? "#f-img-l" : "#f-img-d"), st = $("#f-st-" + side), sel = $(`[data-opt="${side}"]`);
    sel.value = ed.opt[side];
    const src = sourceFor(ed, side);
    sel.disabled = !src;
    // con un logo pieno (senza trasparenza) "tutto bianco/nero" farebbe un rettangolo: lo tolgo
    sel.querySelector('[value="mono"]').disabled = !!(src && opaque(src));
    im.className = ed.opt[side] === "halo" ? (side === "light" ? "halo-l" : "halo-d") : "";
    if (!out) { im.removeAttribute("src"); st.textContent = ""; return; }
    im.src = out.toDataURL("image/png");
    const v = visibility(out, side), weak = v < 0.3 && ed.opt[side] !== "halo";
    st.className = "side__st" + (weak ? " is-weak" : "");
    const made = ed.mode === "two" && !ed.src[side] ? "Creato dall'altro logo · " : (ed.opt[side] === "mono" || ed.opt[side] === "invert") ? "Creato in automatico · " : "";
    st.textContent = made + (weak ? "si vede poco: cambia l'opzione sotto" : ed.opt[side] === "halo" ? "con alone, si vede" : "si vede bene");
    st.textContent = st.textContent.charAt(0).toUpperCase() + st.textContent.slice(1);
  });
  $("#f-imginfo").textContent = ed.info || "";
}
document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
  const ed = state.edit; if (!ed || ed.mode === b.dataset.mode) return;
  if (b.dataset.mode === "two") { ed.src.light = ed.src.light || ed.src.one; }
  else { ed.src.one = ed.src.light || ed.src.dark || ed.src.one; ed.src.light = ed.src.dark = null; }
  ed.mode = b.dataset.mode; ed.dirty = true; autoOpts(ed); paintSheet();
}));
document.querySelectorAll("[data-opt]").forEach((sel) => sel.addEventListener("change", () => { const ed = state.edit; if (!ed) return; ed.opt[sel.dataset.opt] = sel.value; ed.dirty = true; paintSheet(); }));
document.querySelectorAll("[data-up]").forEach((b) => b.addEventListener("click", () => pick(b.dataset.up)));

async function openSheet(item, file) {
  const ed = { id: item ? item.id : null, mode: "one", src: { one: null, light: null, dark: null }, opt: { light: "orig", dark: "orig" }, dirty: !item, info: "" };
  state.edit = ed;
  $("#sheet-title").textContent = item ? "Modifica" : "Nuovo collaboratore";
  $("#f-name").value = item ? item.nome : (file && file.name) || "";
  $("#f-url").value = item ? host(item.sito) : "";
  $("#f-vis").checked = item ? item.visibile !== false : true;
  $("#f-del").hidden = !item;
  sheet.hidden = false;
  if (file) { ed.src.one = file.canvas; ed.info = info(file); autoOpts(ed); }
  else if (item) {
    ed.info = "Logo attuale. Puoi cambiarlo o creare la versione per l'altro sfondo.";
    paintSheet();
    const L = await loadCanvas(logoSrc(item), CONFIG.raw + item.logo);
    const D = item.logoScuro ? await loadCanvas(srcOf(item.logoScuro), CONFIG.raw + item.logoScuro) : null;
    if (state.edit !== ed) return;
    if (D) { ed.mode = "two"; ed.src.light = L; ed.src.dark = D; } else ed.src.one = L;
    ed.opt.light = item.aloneChiaro ? "halo" : "orig"; ed.opt.dark = item.aloneScuro ? "halo" : "orig";
  }
  paintSheet();
  if (!item && file) setTimeout(() => $("#f-name").select(), 400);
}
function info(f) { return `${f.w} × ${f.h} px · ${f.kb} KB · ${f.transparent ? "sfondo trasparente" : "sfondo pieno: con un PNG trasparente si vede meglio"}`; }
function closeSheet() { sheet.hidden = true; state.edit = null; }
sheet.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });

/* scelta del file: dalla zona tratteggiata, da «Cambia logo…», da «Carica chiaro/scuro…», trascinando o incollando */
const picker = document.createElement("input"); picker.type = "file"; picker.accept = $("#file").accept; picker.hidden = true; document.body.appendChild(picker);
let pickTarget = "new";
async function useFile(f) {
  if (!f) return;
  if (!/^image\//.test(f.type) && !/\.(png|webp|jpe?g|svg)$/i.test(f.name)) { toast("Serve un'immagine: meglio un PNG con sfondo trasparente.", true); return; }
  try {
    const p = await processImage(f);
    p.name = f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").replace(/\b(logo|white|black|bianco|nero|dark|light)\b/gi, "").replace(/\s+/g, " ").trim() || f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
    const ed = state.edit;
    if (ed && !sheet.hidden && pickTarget !== "new") {
      if (pickTarget === "change") { ed.mode = "one"; ed.src = { one: p.canvas, light: null, dark: null }; }
      else { if (ed.mode !== "two") { ed.src.light = ed.src.one; ed.src.one = null; ed.mode = "two"; } ed.src[pickTarget] = p.canvas; }
      ed.info = info(p); ed.dirty = true; autoOpts(ed); paintSheet();
    } else openSheet(null, p);
  } catch (e) { toast(e.message, true); }
}
const pick = (target) => { pickTarget = target; picker.click(); };
$("#f-change").addEventListener("click", () => pick("change"));
picker.addEventListener("change", () => { useFile(picker.files[0]); picker.value = ""; });
$("#file").addEventListener("change", (e) => { pickTarget = "new"; useFile(e.target.files[0]); e.target.value = ""; });
const drop = $("#drop");
["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("is-over"); }));
["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("is-over")));
drop.addEventListener("drop", (e) => { e.preventDefault(); e.stopPropagation(); pickTarget = "new"; useFile(e.dataTransfer.files[0]); });
// su Mac si può trascinare il file in un punto qualsiasi della finestra, o incollarlo con ⌘V
const dropTarget = (e) => { const s = e.target.closest && e.target.closest(".side"); if (!sheet.hidden && state.edit) return s ? (s.querySelector("[data-up]").dataset.up) : "change"; return "new"; };
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => { e.preventDefault(); if (!state.token) return; pickTarget = dropTarget(e); useFile(e.dataTransfer.files[0]); });
document.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])][0]; if (f && state.token) { pickTarget = !sheet.hidden && state.edit ? "change" : "new"; useFile(f); } });

const canvasB64 = (cv) => cv.toDataURL("image/png").split(",")[1];
$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const ed = state.edit; if (!ed) return;
  const nome = $("#f-name").value.trim();
  const sito = niceUrl($("#f-url").value);
  const visibile = $("#f-vis").checked;
  if (!nome) { $("#f-name").focus(); toast("Scrivi il nome del collaboratore.", true); return; }
  if ($("#f-url").value.trim() && !sito) { toast("Il sito non sembra un indirizzo valido.", true); return; }
  if (!ed.id && !sourceFor(ed, "light")) { toast("Scegli prima il logo.", true); return; }
  if (ed.dirty && !sourceFor(ed, "light")) { toast("Il logo non è ancora pronto: riprova tra un attimo.", true); return; }
  const btn = $("#save"); btn.disabled = true; btn.textContent = "Salvo…"; $("#form").classList.add("is-busy");
  try {
    const flags = { aloneChiaro: ed.opt.light === "halo", aloneScuro: ed.opt.dark === "halo" };
    let paths = null, old = [];
    if (ed.dirty) {
      // carico il logo per lo sfondo chiaro e, se è diverso, quello per lo sfondo scuro
      const L = outFor(ed, "light"), D = outFor(ed, "dark"), stamp = Date.now().toString(36);
      paths = { logo: `${CONFIG.folder}/${slug(nome)}-${stamp}.png`, logoScuro: null };
      await putImage(paths.logo, canvasB64(L), `Collaboratori: logo di ${nome}`);
      state.fresh[paths.logo] = L.toDataURL("image/png");
      if (D !== L) {
        paths.logoScuro = `${CONFIG.folder}/${slug(nome)}-${stamp}-scuro.png`;
        await putImage(paths.logoScuro, canvasB64(D), `Collaboratori: logo di ${nome} per la dark mode`);
        state.fresh[paths.logoScuro] = D.toDataURL("image/png");
      }
    }
    if (ed.id) {
      await commitDoc((doc) => {
        const it = doc.collaboratori.find((x) => x.id === ed.id);
        if (!it) throw new Error("Questo collaboratore non c'è più: riapri l'app per aggiornare l'elenco.");
        if (paths) { old = [it.logo, it.logoScuro].filter(Boolean); it.logo = paths.logo; if (paths.logoScuro) it.logoScuro = paths.logoScuro; else delete it.logoScuro; }
        Object.assign(it, { nome, sito, visibile }, flags);
        if (!it.aloneChiaro) delete it.aloneChiaro; if (!it.aloneScuro) delete it.aloneScuro;
      }, `Collaboratori: aggiorno ${nome}`);
      for (const p of old) await deleteImage(p, `Collaboratori: tolgo il vecchio logo di ${nome}`);
    } else {
      await commitDoc((doc) => {
        let id = slug(nome), n = 2; while (doc.collaboratori.some((x) => x.id === id)) id = slug(nome) + "-" + n++;
        const it = { id, nome, sito, logo: paths.logo, visibile };
        if (paths.logoScuro) it.logoScuro = paths.logoScuro;
        if (flags.aloneChiaro) it.aloneChiaro = true; if (flags.aloneScuro) it.aloneScuro = true;
        doc.collaboratori.push(it);
      }, `Collaboratori: aggiungo ${nome}`);
    }
    closeSheet(); render();
    toast(`${nome} salvato. Sul sito tra circa un minuto.`);
  } catch (err) { toast(errText(err), true); }
  finally { btn.disabled = false; btn.textContent = "Salva"; $("#form").classList.remove("is-busy"); }
});

$("#f-del").addEventListener("click", async () => {
  const ed = state.edit; if (!ed || !ed.id) return;
  const it = items().find((x) => x.id === ed.id);
  if (!confirm(`Eliminare ${it ? it.nome : "questo collaboratore"} dal sito? Il logo viene cancellato.`)) return;
  $("#form").classList.add("is-busy");
  try {
    let path = null, pathD = null;
    await commitDoc((doc) => { const i = doc.collaboratori.findIndex((x) => x.id === ed.id); if (i >= 0) { path = doc.collaboratori[i].logo; pathD = doc.collaboratori[i].logoScuro; doc.collaboratori.splice(i, 1); } }, `Collaboratori: tolgo ${it ? it.nome : ed.id}`);
    await deleteImage(path, `Collaboratori: cancello il logo di ${it ? it.nome : ed.id}`);
    if (pathD) await deleteImage(pathD, `Collaboratori: cancello il logo scuro di ${it ? it.nome : ed.id}`);
    closeSheet(); render(); toast("Eliminato.");
  } catch (err) { toast(errText(err), true); }
  finally { $("#form").classList.remove("is-busy"); }
});

/* Elenco: modifica e ordine */
$("#list").addEventListener("click", async (e) => {
  const row = e.target.closest(".lrow"); if (!row) return;
  const id = row.dataset.id;
  if (e.target.closest("[data-edit]")) { openSheet(items().find((x) => x.id === id)); return; }
  const mv = e.target.closest("[data-move]"); if (!mv) return;
  const d = +mv.dataset.move, arr = items(), i = arr.findIndex((x) => x.id === id), j = i + d;
  if (i < 0 || j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]]; render();                       // sposto subito sullo schermo, poi salvo
  try {
    await commitDoc((doc) => { const a = doc.collaboratori, x = a.findIndex((y) => y.id === id), y = x + d; if (x >= 0 && y >= 0 && y < a.length) [a[x], a[y]] = [a[y], a[x]]; }, "Collaboratori: nuovo ordine");
    render();
  } catch (err) { toast(errText(err), true); load(true); }
});


/* ---------------- Benvenuto ---------------- */
$("#w-go").addEventListener("click", async () => {
  const t = $("#w-token").value.trim(), msg = $("#w-msg"), old = state.token;
  if (!t) { msg.textContent = "Incolla prima il token."; return; }
  state.token = t; msg.textContent = "Controllo il token…";
  try {
    const repo = await gh(""); if (!repo.permissions || !repo.permissions.push) throw new GhError(403, "sola lettura");
    store.set("token", t); msg.textContent = ""; go("home"); load(true);
  } catch (e) { state.token = old; msg.textContent = errText(e); }
});

$("#open-site").addEventListener("click", () => window.open(CONFIG.site + "#collaboratori", "_blank", "noopener"));
let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(renderPreview, 150); });

/* ---------------- Avvio ---------------- */
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
if (state.token) { state.doc = store.get("cache.collab", null); go("home"); if (state.doc) render(); load(true); }
else go("welcome");
