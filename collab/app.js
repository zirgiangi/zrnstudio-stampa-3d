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
const imgTag = (it, cls = "") => `<img class="${cls}" src="${esc(logoSrc(it))}" alt="${esc(it.nome)}" onerror="if(!this.dataset.r){this.dataset.r=1;this.src='${CONFIG.raw}${esc(it.logo)}'}">`;

/* ---------------- Interfaccia ---------------- */
function toast(msg, err) {
  const t = document.createElement("div"); t.className = "c-toast" + (err ? " c-toast--err" : ""); t.textContent = msg;
  $("#toasts").appendChild(t); setTimeout(() => t.remove(), err ? 6000 : 3500);
}
function show(id) { ["#v-welcome", "#v-list"].forEach((v) => ($(v).hidden = v !== id)); }

function render() {
  const items = (state.doc && state.doc.collaboratori) || [];
  const vis = items.filter((i) => i.visibile !== false);
  $("#summary").textContent = items.length ? `${items.length} ${items.length === 1 ? "collaboratore" : "collaboratori"} · ${vis.length} sul sito` : "";
  $("#empty").hidden = items.length > 0;
  $("#list").innerHTML = items.map((it, i) => `
    <li class="c-item${it.visibile === false ? " is-hidden" : ""}" data-id="${esc(it.id)}">
      <div class="c-item__logo">${imgTag(it)}</div>
      <div class="c-item__txt" data-edit role="button" tabindex="0" aria-label="Modifica ${esc(it.nome)}">
        <div class="c-item__name">${esc(it.nome)}${it.visibile === false ? " · nascosto" : ""}</div>
        <div class="c-item__url">${esc((it.sito || "Nessun sito").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</div>
      </div>
      <div class="c-item__btns">
        <button class="c-ico" type="button" data-move="-1" aria-label="Sposta prima" ${i === 0 ? "disabled" : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg></button>
        <button class="c-ico" type="button" data-move="1" aria-label="Sposta dopo" ${i === items.length - 1 ? "disabled" : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
      </div>
    </li>`).join("");
  renderPreview(vis);
}
/* Anteprima: stessa logica del sito. Se i loghi non ci stanno, scorrono verso destra e ricompaiono a sinistra */
function renderPreview(vis) {
  const box = $("#preview"), tr = $("#preview-track");
  box.hidden = !vis.length; box.classList.remove("is-moving");
  tr.innerHTML = vis.map((it) => imgTag(it)).join("");
  requestAnimationFrame(() => {
    if (tr.scrollWidth <= box.clientWidth) { tr.style.left = "50%"; tr.style.transform = "translateX(-50%)"; return; }
    tr.style.left = ""; tr.style.transform = "";
    tr.innerHTML += vis.map((it) => imgTag(it)).join("");
    box.style.setProperty("--dur", Math.max(8, tr.scrollWidth / 2 / 40) + "s");
    box.classList.add("is-moving");
  });
}

async function load(quiet) {
  if (!quiet) $("#summary").textContent = "Carico…";
  try {
    const r = await readDoc(); state.doc = r.doc; state.sha = r.sha; store.set("cache.collab", r.doc);
  } catch (e) {
    state.doc = store.get("cache.collab", { collaboratori: [] });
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
  $("#f-url").value = item ? item.sito || "" : "";
  $("#f-vis").checked = item ? item.visibile !== false : true;
  $("#f-del").hidden = !item;
  setPreviewImg(file ? file.dataUrl : item ? logoSrc(item) : "", item);
  $("#f-imginfo").textContent = file ? info(file) : item ? "Logo attuale · tocca «Cambia logo…» per sostituirlo" : "";
  sheet.hidden = false;
  setTimeout(() => (item ? null : $("#f-name").focus()), 350);
}
function info(f) { return `${f.w} × ${f.h} px · ${f.kb} KB${f.transparent ? " · sfondo trasparente" : " · sfondo pieno: con un PNG trasparente si vede meglio, anche in dark mode"}`; }
function setPreviewImg(src, item) {
  ["#f-img-l", "#f-img-d"].forEach((s) => { const im = $(s); im.dataset.r = ""; im.src = src || "";
    im.onerror = item ? () => { if (!im.dataset.r) { im.dataset.r = 1; im.src = CONFIG.raw + item.logo; } } : null; });
}
function closeSheet() { sheet.hidden = true; state.edit = null; }
sheet.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });

/* scelta del file: dal + , dalla zona tratteggiata, da «Cambia logo…» o trascinando */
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
$("#add").addEventListener("click", () => { pickTarget = "new"; picker.click(); });
$("#f-change").addEventListener("click", () => { pickTarget = "change"; picker.click(); });
picker.addEventListener("change", () => { useFile(picker.files[0]); picker.value = ""; });
$("#file").addEventListener("change", (e) => { pickTarget = "new"; useFile(e.target.files[0]); e.target.value = ""; });
const drop = $("#drop");
["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("is-over"); }));
["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("is-over")));
drop.addEventListener("drop", (e) => { e.preventDefault(); pickTarget = "new"; useFile(e.dataTransfer.files[0]); });
// su Mac si può anche trascinare il file in un punto qualsiasi della finestra
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => { if (e.target.closest("#drop")) return; e.preventDefault(); if (!sheet.hidden && state.edit) { pickTarget = "change"; } else pickTarget = "new"; useFile(e.dataTransfer.files[0]); });
// incolla un'immagine copiata (⌘V)
document.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])][0]; if (f) { pickTarget = !sheet.hidden && state.edit ? "change" : "new"; useFile(f); } });

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const ed = state.edit; if (!ed) return;
  const nome = $("#f-name").value.trim();
  const sito = niceUrl($("#f-url").value);
  const visibile = $("#f-vis").checked;
  if (!nome) { $("#f-name").focus(); return; }
  if ($("#f-url").value.trim() && !sito) { toast("Il sito non sembra un indirizzo valido.", true); return; }
  if (!ed.id && !ed.file) { toast("Scegli prima il logo.", true); return; }
  const btn = $("#save"); btn.disabled = true; btn.textContent = "Salvo…"; $("#form").classList.add("c-busy");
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
        if (!it) throw new Error("Questo collaboratore non c'è più: ricarica l'elenco.");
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
  finally { btn.disabled = false; btn.textContent = "Salva"; $("#form").classList.remove("c-busy"); }
});

$("#f-del").addEventListener("click", async () => {
  const ed = state.edit; if (!ed || !ed.id) return;
  const it = state.doc.collaboratori.find((x) => x.id === ed.id);
  if (!confirm(`Eliminare ${it ? it.nome : "questo collaboratore"} dal sito? Il logo viene cancellato.`)) return;
  $("#form").classList.add("c-busy");
  try {
    let path = null;
    await commitDoc((doc) => { const i = doc.collaboratori.findIndex((x) => x.id === ed.id); if (i >= 0) { path = doc.collaboratori[i].logo; doc.collaboratori.splice(i, 1); } }, `Collaboratori: tolgo ${it ? it.nome : ed.id}`);
    await deleteImage(path, `Collaboratori: cancello il logo di ${it ? it.nome : ed.id}`);
    closeSheet(); render(); toast("Eliminato.");
  } catch (err) { toast(errText(err), true); }
  finally { $("#form").classList.remove("c-busy"); }
});

/* Elenco: modifica e ordine */
$("#list").addEventListener("click", async (e) => {
  const li = e.target.closest(".c-item"); if (!li) return;
  const id = li.dataset.id;
  if (e.target.closest("[data-edit]")) { openSheet(state.doc.collaboratori.find((x) => x.id === id)); return; }
  const mv = e.target.closest("[data-move]"); if (!mv) return;
  const d = +mv.dataset.move;
  // sposto subito sullo schermo, poi salvo
  const arr = state.doc.collaboratori, i = arr.findIndex((x) => x.id === id), j = i + d;
  if (i < 0 || j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]]; render();
  try {
    await commitDoc((doc) => { const a = doc.collaboratori, x = a.findIndex((y) => y.id === id), y = x + d; if (x >= 0 && y >= 0 && y < a.length) [a[x], a[y]] = [a[y], a[x]]; }, "Collaboratori: nuovo ordine");
    render();
  } catch (err) { toast(errText(err), true); load(true); }
});
$("#list").addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-edit]")) { e.preventDefault(); e.target.click(); } });

$("#open-site").addEventListener("click", () => window.open(CONFIG.site + "#collaboratori", "_blank", "noopener"));
$("#reload").addEventListener("click", () => load());
$("#logout").addEventListener("click", () => {
  if (!confirm("Cancellare il token da questo dispositivo? I collaboratori sul sito restano dove sono.")) return;
  store.del("token"); state.token = ""; $("#w-token").value = ""; show("#v-welcome");
});

/* ---------------- Benvenuto ---------------- */
$("#w-go").addEventListener("click", async () => {
  const t = $("#w-token").value.trim(), msg = $("#w-msg");
  if (!t) { msg.textContent = "Incolla prima il token."; return; }
  state.token = t; msg.textContent = "Controllo il token…";
  try {
    const repo = await gh(""); if (!repo.permissions || !repo.permissions.push) throw new GhError(403, "sola lettura");
    store.set("token", t); msg.textContent = ""; show("#v-list"); load();
  } catch (e) { state.token = ""; msg.textContent = errText(e); }
});

/* ---------------- Avvio ---------------- */
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
if (state.token) { show("#v-list"); state.doc = store.get("cache.collab", null); if (state.doc) render(); load(!!state.doc); }
else show("#v-welcome");
window.addEventListener("resize", () => { if (state.doc) renderPreview(state.doc.collaboratori.filter((i) => i.visibile !== false)); });
