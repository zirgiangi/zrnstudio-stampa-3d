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
  if (e.status === 401) return "Il token non è valido o è scaduto: esci e incollane uno nuovo.";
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
        ok({ dataUrl, b64, w: o.width, h: o.height, kb: Math.round(b64.length * 0.75 / 1024), transparent: hasAlpha(d) });
      } catch (e) { ko(e); } finally { URL.revokeObjectURL(url); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Non riesco a leggere questa immagine: prova con un PNG.")); };
    img.src = url;
  });
}
function hasAlpha(d) { for (let i = 3; i < d.length; i += 4 * 97) if (d[i] < 250) return true; return false; }
const slug = (s) => (s || "logo").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "logo";
const niceUrl = (u) => { u = (u || "").trim(); if (!u) return ""; if (!/^https?:\/\//i.test(u)) u = "https://" + u; try { return new URL(u).href; } catch { return ""; } };
const logoSrc = (it) => state.fresh[it.logo] || "../" + it.logo;
const imgTag = (it, cls = "") => `<img class="${cls}" alt="${esc(it.nome)}" src="${esc(logoSrc(it))}" onerror="if(!this.dataset.r){this.dataset.r=1;this.src='${CONFIG.raw}${esc(it.logo)}'}">`;

/* ---------------- Interfaccia (stile Gestionale) ---------------- */
let toastTimer;
function toast(msg, err) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const t = document.createElement("div"); t.className = "toast is-in"; t.setAttribute("role", "status"); t.textContent = msg;
  if (err) t.style.background = "rgba(142,43,43,.92)";
  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.replace("is-in", "is-out"); setTimeout(() => t.remove(), 300); }, err ? 5500 : 3200);
}
const VIEWS = ["welcome", "home", "list", "profile"];
function go(v) {
  VIEWS.forEach((n) => { const el = $("#view-" + n); el.hidden = n !== v; if (n === v) { el.classList.remove("view-in"); void el.offsetWidth; el.classList.add("view-in"); } });
  $("#tabs").hidden = v === "welcome";
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("is-on", t.dataset.view === v));
  window.scrollTo(0, 0);
  if (v === "home") requestAnimationFrame(() => renderPreview());
}
document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => go(t.dataset.view)));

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
  $("#hm-kpi").innerHTML = `<h2 class="label">I tuoi collaboratori</h2>
    <div class="kpis">
      <div class="kpi kpi--big"><span>Sul sito</span><b>${vis.length}</b></div>
      <div class="kpi"><span>Nascosti</span><b>${all.length - vis.length}</b><small>${all.length - vis.length ? "non si vedono" : "nessuno"}</small></div>
      <div class="kpi"><span>Ultima modifica</span><b style="font-size:17px">${esc(when(state.doc && state.doc.aggiornato))}</b></div>
    </div>`;
  const todo = [];
  all.filter((i) => !i.sito).forEach((i) => todo.push({ t: `${i.nome}: manca il sito`, id: i.id }));
  $("#hm-todo").innerHTML = todo.length
    ? todo.map((x) => `<div class="todo"><span>${esc(x.t)}</span><button class="btn btn--ghost btn--sm" type="button" data-open="${esc(x.id)}">Sistema</button></div>`).join("")
    : '<p class="empty">Tutto in ordine. Niente da fare per ora.</p>';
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
  // Profilo
  $("#pf-token").textContent = state.token ? "Salvata · …" + state.token.slice(-4) : "—";
  $("#pf-upd").textContent = when(state.doc && state.doc.aggiornato);
  renderPreview();
}
/* Anteprima: stessa logica del sito. Se i loghi non ci stanno, scorrono verso destra e ricompaiono a sinistra */
function renderPreview() {
  const box = $("#preview"), tr = $("#preview-track"), vis = visible();
  box.classList.remove("is-moving", "is-still", "is-empty");
  if (!vis.length) { tr.innerHTML = ""; box.classList.add("is-empty"); $("#pv-hint").textContent = ""; return; }
  tr.innerHTML = vis.map((it) => imgTag(it)).join("");
  const imgs = [...tr.querySelectorAll("img")]; let left = imgs.length;
  const done = () => {
    if (--left > 0) return;
    if (!box.clientWidth) return;                                      // scheda non visibile: lo rifaccio quando la apri
    if (tr.scrollWidth <= box.clientWidth) { box.classList.add("is-still"); $("#pv-hint").textContent = "I loghi stanno tutti nella riga: sul sito restano fermi e centrati."; return; }
    tr.innerHTML += vis.map((it) => imgTag(it)).join("");
    box.style.setProperty("--dur", Math.max(8, tr.scrollWidth / 2 / 40) + "s");
    box.classList.add("is-moving");
    $("#pv-hint").textContent = "Non ci stanno tutti: sul sito scorrono verso destra e ricompaiono dall'altra parte.";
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
function openSheet(item, file) {
  state.edit = { id: item ? item.id : null, file: file || null };
  $("#sheet-title").textContent = item ? "Modifica" : "Nuovo collaboratore";
  $("#f-name").value = item ? item.nome : (file && file.name) || "";
  $("#f-url").value = item ? host(item.sito) : "";
  $("#f-vis").checked = item ? item.visibile !== false : true;
  $("#f-del").hidden = !item;
  setPreviewImg(file ? file.dataUrl : item ? logoSrc(item) : "", item);
  $("#f-imginfo").textContent = file ? info(file) : item ? "Logo attuale. Per sostituirlo tocca «Cambia logo…»" : "Scegli il logo con «Cambia logo…»";
  sheet.hidden = false;
  if (!item && file) setTimeout(() => $("#f-name").select(), 400);
}
function info(f) { return `${f.w} × ${f.h} px · ${f.kb} KB · ${f.transparent ? "sfondo trasparente" : "sfondo pieno: con un PNG trasparente si vede meglio, anche in dark mode"}`; }
function setPreviewImg(src, item) {
  ["#f-img-l", "#f-img-d"].forEach((s) => { const im = $(s); im.dataset.r = "";
    im.onerror = item ? () => { if (!im.dataset.r) { im.dataset.r = 1; im.src = CONFIG.raw + item.logo; } } : null;
    if (src) im.src = src; else im.removeAttribute("src"); });
}
function closeSheet() { sheet.hidden = true; state.edit = null; }
sheet.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });

/* scelta del file: dalla scheda «Nuovo collaboratore», dalla zona tratteggiata, da «Cambia logo…», trascinando o incollando */
const picker = document.createElement("input"); picker.type = "file"; picker.accept = $("#file").accept; picker.hidden = true; document.body.appendChild(picker);
let pickTarget = "new";
async function useFile(f) {
  if (!f) return;
  if (!/^image\//.test(f.type) && !/\.(png|webp|jpe?g|svg)$/i.test(f.name)) { toast("Serve un'immagine: meglio un PNG con sfondo trasparente.", true); return; }
  try {
    const p = await processImage(f);
    p.name = f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").replace(/\blogo\b/i, "").trim();
    if (pickTarget === "change" && state.edit) { state.edit.file = p; setPreviewImg(p.dataUrl); $("#f-imginfo").textContent = info(p); }
    else openSheet(null, p);
  } catch (e) { toast(e.message, true); }
}
const pick = (target) => { pickTarget = target; picker.click(); };
$("#hm-add").addEventListener("click", () => pick("new"));
$("#hm-list").addEventListener("click", () => go("list"));
$("#hm-site").addEventListener("click", () => window.open(CONFIG.site + "#collaboratori", "_blank", "noopener"));
$("#f-change").addEventListener("click", () => pick("change"));
picker.addEventListener("change", () => { useFile(picker.files[0]); picker.value = ""; });
$("#file").addEventListener("change", (e) => { pickTarget = "new"; useFile(e.target.files[0]); e.target.value = ""; });
const drop = $("#drop");
["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("is-over"); }));
["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("is-over")));
drop.addEventListener("drop", (e) => { e.preventDefault(); e.stopPropagation(); pickTarget = "new"; useFile(e.dataTransfer.files[0]); });
// su Mac si può trascinare il file in un punto qualsiasi della finestra, o incollarlo con ⌘V
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => { e.preventDefault(); if (!state.token) return; pickTarget = !sheet.hidden && state.edit ? "change" : "new"; useFile(e.dataTransfer.files[0]); });
document.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])][0]; if (f && state.token) { pickTarget = !sheet.hidden && state.edit ? "change" : "new"; useFile(f); } });

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const ed = state.edit; if (!ed) return;
  const nome = $("#f-name").value.trim();
  const sito = niceUrl($("#f-url").value);
  const visibile = $("#f-vis").checked;
  if (!nome) { $("#f-name").focus(); toast("Scrivi il nome del collaboratore.", true); return; }
  if ($("#f-url").value.trim() && !sito) { toast("Il sito non sembra un indirizzo valido.", true); return; }
  if (!ed.id && !ed.file) { toast("Scegli prima il logo.", true); return; }
  const btn = $("#save"); btn.disabled = true; btn.textContent = "Salvo…"; $("#form").classList.add("is-busy");
  try {
    let newPath = null, oldPath = null;
    if (ed.file) {
      newPath = `${CONFIG.folder}/${slug(nome)}-${Date.now().toString(36)}.png`;
      await putImage(newPath, ed.file.b64, `Collaboratori: logo di ${nome}`);
      state.fresh[newPath] = ed.file.dataUrl;
    }
    if (ed.id) {
      await commitDoc((doc) => {
        const it = doc.collaboratori.find((x) => x.id === ed.id);
        if (!it) throw new Error("Questo collaboratore non c'è più: aggiorna l'elenco dal Profilo.");
        if (newPath) { oldPath = it.logo; it.logo = newPath; }
        Object.assign(it, { nome, sito, visibile });
      }, `Collaboratori: aggiorno ${nome}`);
      if (oldPath && oldPath !== newPath) await deleteImage(oldPath, `Collaboratori: tolgo il vecchio logo di ${nome}`);
    } else {
      await commitDoc((doc) => {
        let id = slug(nome), n = 2; while (doc.collaboratori.some((x) => x.id === id)) id = slug(nome) + "-" + n++;
        doc.collaboratori.push({ id, nome, sito, logo: newPath, visibile });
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
    let path = null;
    await commitDoc((doc) => { const i = doc.collaboratori.findIndex((x) => x.id === ed.id); if (i >= 0) { path = doc.collaboratori[i].logo; doc.collaboratori.splice(i, 1); } }, `Collaboratori: tolgo ${it ? it.nome : ed.id}`);
    await deleteImage(path, `Collaboratori: cancello il logo di ${it ? it.nome : ed.id}`);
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
$("#hm-todo").addEventListener("click", (e) => { const b = e.target.closest("[data-open]"); if (b) openSheet(items().find((x) => x.id === b.dataset.open)); });

$("#reload").addEventListener("click", () => load());
$("#change").addEventListener("click", () => { $("#w-token").value = ""; $("#w-msg").textContent = ""; go("welcome"); });
$("#logout").addEventListener("click", () => {
  if (!confirm("Cancellare la chiave da questo dispositivo? I collaboratori sul sito restano dove sono.")) return;
  store.del("token"); state.token = ""; $("#w-token").value = ""; go("welcome");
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

/* ---------------- Avvio ---------------- */
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
if (state.token) { state.doc = store.get("cache.collab", null); go("home"); if (state.doc) render(); load(true); }
else go("welcome");
let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(renderPreview, 150); });
