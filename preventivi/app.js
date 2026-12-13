/* ZRNSTUDIO · Gestionale (preventivi, clienti, ricevute e fatture) */
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const F = window.ZFISC;
  const STORE = "zrn-preventivi-v1";
  const ME = { email: "zirgiangi@gmail.com", ig: "@zironidesign", name: "Gian Gabriele", brand: "ZRNSTUDIO" };

  // Stesso listino del sito
  const PRICE_LISTS = {
    base:  { label: "Base",  note: "materiale incluso", rows: [{ max: 2, p04: 15, p02: 15 }, { max: 4, p04: 20, p02: 25 }, { max: 6, p04: 25, p02: 30 }, { max: 8, p04: 35, p02: 40 }, { max: null, p04: null, p02: null }] },
    extra: { label: "Extra", note: "filamento del cliente", rows: [{ max: 2, p04: 10, p02: 10 }, { max: 4, p04: 15, p02: 18 }, { max: 6, p04: 20, p02: 24 }, { max: 8, p04: 28, p02: 32 }, { max: null, p04: null, p02: null }] },
  };
  const BAND_LABEL = ["fino a 2 h", "2–4 h", "4–6 h", "6–8 h", "oltre 8 h"];
  const CF_KEYS = ["piva", "cf", "via", "cap", "citta", "prov", "sdi", "pec"];
  const PF_KEYS = ["nome", "cognome", "cf", "via", "cap", "citta", "prov", "iban", "piva"];

  /* ---------- Dati (stesso archivio della versione precedente, esteso) ---------- */
  function load() {
    let d; try { d = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}
    d = d || {};
    d.seq = d.seq || {}; d.quotes = d.quotes || []; d.clients = d.clients || []; d.docs = d.docs || [];
    d.dseq = d.dseq || { ricevuta: {}, fattura: {} }; d.profile = d.profile || {}; d.profile.regime = d.profile.regime || "RF19";
    for (const qq of d.quotes) qq.client = Object.assign({ type: "privato", name: "", email: "" }, qq.client || {});
    return d;
  }
  let db = load();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(db)); } catch (e) { toast("Spazio pieno: esporta il backup"); } };
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const nextNum = () => { const y = new Date().getFullYear(); const n = (db.seq[y] || 0) + 1; return { y, n, num: y + "-" + String(n).padStart(3, "0") }; };
  const newItem = () => ({ desc: "", material: "PLA", color: "", nozzle: "04", list: "base", h: 0, m: 0, copies: 1, price: null, manual: false });
  const blankClient = () => ({ type: "privato", name: "", email: "", piva: "", cf: "", via: "", cap: "", citta: "", prov: "", sdi: "", pec: "" });
  function blankQuote() {
    const nn = nextNum();
    return { id: uid(), num: nn.num, _y: nn.y, _n: nn.n, saved: false, date: new Date().toISOString(), status: "bozza", client: blankClient(), items: [newItem()], extras: [], depositPct: 20, validity: 15, days: "", notes: "" };
  }
  let q = blankQuote();
  const hasPiva = () => F.pivaOk(db.profile.piva);

  /* ---------- Calcoli del preventivo ---------- */
  const eur = (v) => { if (v == null || isNaN(v)) return "—"; const r = Math.round(v * 100) / 100; return (Number.isInteger(r) ? r.toString() : r.toFixed(2).replace(".", ",")) + " €"; };
  const eur2 = (v) => (Math.round((+v || 0) * 100) / 100).toFixed(2).replace(".", ",") + " €";
  const hoursOf = (it) => (+it.h || 0) + (+it.m || 0) / 60;
  const timeLabel = (it) => { const h = +it.h || 0, m = +it.m || 0; return (h ? h + " h" : "") + (h && m ? " " : "") + (m ? m + " min" : "") || "—"; };
  function bandOf(it) {
    const hrs = hoursOf(it); const rows = PRICE_LISTS[it.list].rows;
    const i = rows.findIndex((r) => r.max == null || hrs <= r.max);
    return { i, unit: rows[i][it.nozzle === "02" ? "p02" : "p04"] };
  }
  const itemTotal = (it) => { const b = bandOf(it); const unit = it.manual ? (it.price == null || it.price === "" ? null : +it.price) : b.unit; return unit == null ? null : unit * Math.max(1, +it.copies || 1); };
  function totalsOf(qq) {
    let tot = 0, missing = false;
    for (const it of qq.items) { const t = itemTotal(it); if (t == null) missing = true; else tot += t; }
    for (const ex of qq.extras) tot += +ex.price || 0;
    const pct = Math.max(20, Math.min(100, +qq.depositPct || 20));
    const dep = Math.ceil(tot * pct / 100 * 2) / 2; // arrotondato ai 50 cent per eccesso
    return { tot, dep, bal: tot - dep, pct, missing };
  }
  const totals = () => totalsOf(q);
  const itemTitle = (it) => (it.desc || "Stampa 3D") + (it.copies > 1 ? " × " + it.copies : "");
  const itemDetail = (it) => [it.material + (it.color ? " " + it.color : ""), "ugello " + (it.nozzle === "02" ? "0,2" : "0,4") + " mm", "listino " + PRICE_LISTS[it.list].label + " (" + PRICE_LISTS[it.list].note + ")"].join(" · ");

  /* ---------- Controllo dei dati del cliente ---------- */
  function clientIssues(c, forFattura) {
    const out = [];
    if (c.type === "azienda") {
      if (c.piva && !F.pivaOk(c.piva)) out.push("La partita IVA non torna: controlla le 11 cifre.");
      if (!c.piva && !c.cf) out.push("Serve la partita IVA (o il codice fiscale).");
      if (forFattura && !c.sdi && !c.pec) out.push("Senza codice SDI né PEC la fattura arriva nel suo cassetto fiscale: va bene, ma chiedigli il codice SDI.");
    } else if (c.cf || forFattura) { if (!F.cfOk(c.cf)) out.push(c.cf ? "Il codice fiscale non torna: controlla i 16 caratteri." : "Serve il codice fiscale."); }
    if (c.type === "azienda" && c.cf && !F.cfOk(c.cf)) out.push("Il codice fiscale non torna.");
    if (c.cap && !/^\d{5}$/.test(c.cap)) out.push("Il CAP ha 5 cifre.");
    if (c.sdi && !/^[A-Za-z0-9]{7}$/.test(c.sdi)) out.push("Il codice SDI ha 7 caratteri.");
    return out;
  }
  const clientComplete = (c) => !!(c.name && c.via && /^\d{5}$/.test(c.cap || "") && c.citta && (c.type === "azienda" ? (F.pivaOk(c.piva) || F.cfOk(c.cf)) : F.cfOk(c.cf)));

  /* ---------- Clienti salvati ---------- */
  function upsertClient(c) {
    if (!c.name) return null;
    let found = c.id && db.clients.find((x) => x.id === c.id);
    if (!found) found = db.clients.find((x) => x.name.toLowerCase() === c.name.toLowerCase() && (x.email || "") === (c.email || ""));
    if (found) { Object.assign(found, clone(c), { id: found.id }); c.id = found.id; }
    else { c.id = uid(); db.clients.unshift(clone(c)); }
    return c.id;
  }
  function fillClientSelect(sel, firstLabel, chosenId) {
    sel.innerHTML = "";
    const o0 = document.createElement("option"); o0.value = ""; o0.textContent = firstLabel; sel.appendChild(o0);
    db.clients.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach((c) => { const o = document.createElement("option"); o.value = c.id; o.textContent = c.name; if (c.id === chosenId) o.selected = true; sel.appendChild(o); });
  }

  /* ---------- Editor del preventivo ---------- */
  const itemsBox = $("#items"), extrasBox = $("#extras");
  function renderItems() {
    itemsBox.innerHTML = "";
    q.items.forEach((it, idx) => {
      const el = $("#tpl-item").content.firstElementChild.cloneNode(true);
      $$("[data-k]", el).forEach((inp) => { const k = inp.dataset.k; if (k === "price") return; inp.value = it[k]; inp.addEventListener("input", () => { it[k] = inp.value; if (k === "material" && it.material === "PLA CF") { it.nozzle = "02"; syncSeg(el, it); } updateItem(el, it); persistDraft(); }); });
      const pin = $('[data-k="price"]', el);
      pin.addEventListener("input", () => { it.manual = pin.value !== ""; it.price = pin.value === "" ? null : +pin.value; updateItem(el, it, true); persistDraft(); });
      $$("[data-seg]", el).forEach((b) => b.addEventListener("click", () => { it[b.dataset.seg] = b.dataset.v; syncSeg(el, it); updateItem(el, it); persistDraft(); }));
      $('[data-act="del"]', el).addEventListener("click", () => { if (q.items.length === 1) { q.items[0] = newItem(); } else q.items.splice(idx, 1); renderItems(); persistDraft(); });
      syncSeg(el, it); updateItem(el, it);
      itemsBox.appendChild(el);
    });
    updateTotals();
  }
  function syncSeg(el, it) { $$("[data-seg]", el).forEach((b) => b.setAttribute("aria-checked", String(it[b.dataset.seg] === b.dataset.v))); }
  function updateItem(el, it, fromPrice) {
    const b = bandOf(it); const pin = $('[data-k="price"]', el);
    $('[data-out="band"]', el).textContent = "Listino " + PRICE_LISTS[it.list].label + " · " + BAND_LABEL[b.i] + (b.unit != null ? " · " + eur(b.unit) + (it.copies > 1 ? " a copia" : "") : "");
    if (!fromPrice) { if (!it.manual) pin.value = b.unit == null ? "" : b.unit; }
    pin.placeholder = b.unit == null ? "prezzo" : String(b.unit);
    let hint = "";
    if (b.unit == null && !it.manual) hint = "Oltre 8 ore: prezzo da concordare. Scrivi il prezzo deciso.";
    else if (it.manual && b.unit != null && +it.price !== b.unit) hint = "Prezzo modificato a mano (listino: " + eur(b.unit) + ").";
    if (it.material === "PLA CF" && it.nozzle !== "02") hint = (hint ? hint + " " : "") + "Il PLA CF si stampa con l'ugello 0,2 temprato.";
    $('[data-out="hint"]', el).textContent = hint;
    updateTotals();
  }
  function renderExtras() {
    extrasBox.innerHTML = "";
    q.extras.forEach((ex, idx) => {
      const el = $("#tpl-extra").content.firstElementChild.cloneNode(true);
      $$("[data-k]", el).forEach((inp) => { inp.value = ex[inp.dataset.k] ?? ""; inp.addEventListener("input", () => { ex[inp.dataset.k] = inp.dataset.k === "price" ? (inp.value === "" ? "" : +inp.value) : inp.value; updateTotals(); persistDraft(); }); });
      $('[data-act="del"]', el).addEventListener("click", () => { q.extras.splice(idx, 1); renderExtras(); persistDraft(); });
      extrasBox.appendChild(el);
    });
    updateTotals();
  }
  function updateTotals() {
    const t = totals();
    $("#s-total").textContent = eur(t.tot);
    $("#s-dep-l").textContent = "Acconto per partire (" + t.pct + "%)";
    $("#s-dep").textContent = eur(t.dep); $("#s-bal").textContent = eur(t.bal);
    const w = $("#s-warn");
    if (t.missing) { w.textContent = "Manca il prezzo di un lavoro oltre le 8 ore."; w.hidden = false; } else w.hidden = true;
  }

  // Cliente nel preventivo
  function bindClient() {
    const c = q.client, card = $("#client-card");
    card.classList.toggle("is-privato", c.type !== "azienda");
    $$("[data-ctype]", card).forEach((b) => b.setAttribute("aria-checked", String(c.type === b.dataset.ctype)));
    $("#c-name-l").textContent = c.type === "azienda" ? "Ragione sociale o nome" : "Nome e cognome";
    $("#c-name").placeholder = c.type === "azienda" ? "Officina Rossi srl" : "Marco Rossi";
    $("#c-name").value = c.name || ""; $("#c-email").value = c.email || "";
    $$("[data-cf]", card).forEach((inp) => (inp.value = c[inp.dataset.cf] || ""));
    fillClientSelect($("#c-pick"), "Clienti salvati…", c.id);
    checkClient();
  }
  function checkClient() {
    const c = q.client, iss = clientIssues(c, hasPiva());
    const anyData = CF_KEYS.some((k) => c[k]);
    $("#c-more-state").textContent = clientComplete(c) ? "· completi" : anyData ? "· da completare" : "";
    const w = $("#c-check"); w.hidden = !(anyData && iss.length); w.textContent = iss.join(" ");
  }
  $("#c-name").addEventListener("input", (e) => { q.client.name = e.target.value.trim(); persistDraft(); });
  $("#c-email").addEventListener("input", (e) => { q.client.email = e.target.value.trim(); persistDraft(); });
  $$("#client-card [data-cf]").forEach((inp) => inp.addEventListener("input", () => {
    let v = inp.value.trim(); if (["cf", "prov", "sdi"].includes(inp.dataset.cf)) v = v.toUpperCase();
    q.client[inp.dataset.cf] = v; checkClient(); persistDraft();
  }));
  $$("#client-card [data-ctype]").forEach((b) => b.addEventListener("click", () => { q.client.type = b.dataset.ctype; bindClient(); persistDraft(); }));
  $("#c-pick").addEventListener("change", (e) => {
    const c = db.clients.find((x) => x.id === e.target.value); if (!c) return;
    q.client = Object.assign(blankClient(), clone(c)); bindClient(); persistDraft();
    if (CF_KEYS.some((k) => c[k])) $("#c-more").open = false;
  });

  function bindMeta() {
    const simple = { "#q-dep": "depositPct", "#q-valid": "validity", "#q-days": "days", "#q-notes": "notes" };
    for (const [sel, k] of Object.entries(simple)) { const el = $(sel); el.value = q[k]; el.oninput = () => { q[k] = el.type === "number" ? (+el.value || "") : el.value; updateTotals(); persistDraft(); }; }
    const d = new Date(q.date);
    $("#ed-meta").textContent = "N. " + q.num + " · " + d.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) + (q.saved ? " · " + q.status : "");
    $("#ed-title").innerHTML = q.saved ? '<span class="pieno">Preventivo</span> ' + q.num : '<span class="pieno">Nuovo</span> preventivo';
  }
  function openQuote(obj) { q = obj; q.client = Object.assign(blankClient(), q.client || {}); bindMeta(); bindClient(); renderItems(); renderExtras(); }

  // Bozza in corso: si salva da sola, così non si perde chiudendo l'app
  let draftTimer = 0;
  function persistDraft() { clearTimeout(draftTimer); draftTimer = setTimeout(() => { if (q.saved) commit(); else { try { localStorage.setItem(STORE + "-draft", JSON.stringify(q)); } catch (e) {} } }, 400); }
  function commit() {
    if (!q.saved) { q.saved = true; db.seq[q._y] = Math.max(db.seq[q._y] || 0, q._n); localStorage.removeItem(STORE + "-draft"); }
    upsertClient(q.client);
    const i = db.quotes.findIndex((x) => x.id === q.id);
    if (i >= 0) db.quotes[i] = q; else db.quotes.unshift(q);
    save(); bindMeta(); fillClientSelect($("#c-pick"), "Clienti salvati…", q.client.id);
  }

  /* ---------- Output del preventivo ---------- */
  function calcView() {
    const t = totals();
    return {
      dateLabel: new Date(q.date).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }),
      items: q.items.map((it) => ({ title: itemTitle(it), detail: itemDetail(it), time: timeLabel(it), priceLabel: itemTotal(it) == null ? "da concordare" : eur(itemTotal(it)) })),
      extras: q.extras.filter((e) => e.desc || e.price).map((e) => ({ desc: e.desc || "Altro", priceLabel: eur(+e.price || 0) })),
      totalLabel: eur(t.tot), depLabel: eur(t.dep), balLabel: eur(t.bal), t,
    };
  }
  function validate() {
    if (!q.items.some((it) => hoursOf(it) > 0 || it.manual)) { toast("Inserisci almeno il tempo di stampa di un lavoro"); return false; }
    if (totals().missing) { toast("Manca un prezzo: scrivilo nel lavoro oltre le 8 ore"); return false; }
    return true;
  }
  function emailText() {
    const c = calcView(); const first = q.client.type === "azienda" ? "" : (q.client.name || "").split(" ")[0];
    const L = [];
    L.push("Ciao" + (first ? " " + first : "") + ",", "", "ecco il preventivo n. " + q.num + ".", "", "Riepilogo");
    q.items.forEach((it, i) => L.push("· " + itemTitle(it) + " – " + itemDetail(it).replace(/ \(.*\)/, "") + ", " + timeLabel(it) + ": " + c.items[i].priceLabel));
    c.extras.forEach((e) => L.push("· " + e.desc + ": " + e.priceLabel));
    L.push("", "Totale: " + c.totalLabel, "Acconto per partire (" + q.depositPct + "%): " + c.depLabel, "Saldo al ritiro: " + c.balLabel);
    if (q.days) L.push("Pronto in: " + q.days);
    if (q.notes) L.push("", q.notes);
    L.push("", "Il preventivo è valido " + q.validity + " giorni. Progettazione, finiture e spedizioni sono escluse, se servono le concordiamo a parte. Se il pezzo non è conforme, lo rifaccio gratis.");
    L.push("", "Se ti va bene, rispondi \"confermo\" e ti mando i dati per l'acconto.", "", "A presto,", ME.name + " · " + ME.brand, ME.email + " · " + ME.ig);
    return L.join("\n");
  }
  const subject = () => "Preventivo " + q.num + " · " + ME.brand;
  const logoPaths = () => [$("#p1").getAttribute("d"), $("#p2").getAttribute("d")];
  const safeName = (s) => String(s || "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  function pdfFile() {
    const bytes = window.ZPDF.quote(q, calcView(), logoPaths());
    return new File([bytes], "Preventivo-" + q.num + (q.client.name ? "-" + safeName(q.client.name) : "") + ".pdf", { type: "application/pdf" });
  }
  function markSent() { if (q.status === "bozza") q.status = "inviato"; commit(); }
  async function shareOrDownload(file, title, text) {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title, text }); return true; }
      catch (e) { if (e && e.name === "AbortError") return false; }
    }
    const url = URL.createObjectURL(file); const a = document.createElement("a"); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000); toast("File scaricato: " + file.name); return true;
  }
  const preview = (file) => { const url = URL.createObjectURL(file); window.open(url, "_blank"); setTimeout(() => URL.revokeObjectURL(url), 60000); };

  $("#act-send").addEventListener("click", () => {
    if (!validate()) return;
    commit();
    const href = "mailto:" + encodeURIComponent(q.client.email || "") + "?subject=" + encodeURIComponent(subject()) + "&body=" + encodeURIComponent(emailText());
    markSent(); location.href = href;
  });
  $("#act-pdf").addEventListener("click", async () => { if (!validate()) return; commit(); if (await shareOrDownload(pdfFile(), subject(), emailText())) markSent(); });
  $("#act-preview").addEventListener("click", () => { if (validate()) preview(pdfFile()); });
  $("#act-new").addEventListener("click", () => { if (q.saved || confirmEmpty()) { openQuote(blankQuote()); localStorage.removeItem(STORE + "-draft"); window.scrollTo(0, 0); } });
  function confirmEmpty() { return !(q.client.name || q.items.some((i) => i.desc || hoursOf(i))) || window.confirm("Cancellare la bozza in corso?"); }
  $("#add-item").addEventListener("click", () => { const last = q.items[q.items.length - 1]; const it = newItem(); if (last) { it.material = last.material; it.nozzle = last.nozzle; it.list = last.list; } q.items.push(it); renderItems(); persistDraft(); });
  $("#add-extra").addEventListener("click", () => { q.extras.push({ desc: "", price: "" }); renderExtras(); persistDraft(); });

  // Dal preventivo al documento fiscale
  $("#act-todoc").addEventListener("click", () => {
    if (!validate()) return;
    if (!q.client.name) { toast("Scrivi prima il nome del cliente"); return; }
    if (q.status !== "rifiutato") q.status = "accettato";
    commit();
    const existing = db.docs.find((d) => d.quoteId === q.id);
    if (existing && !window.confirm("Per questo preventivo c'è già il documento " + existing.num + ". Ne creo un altro?")) { openDoc(existing.id); return; }
    const lines = q.items.map((it) => ({ desc: "Stampa 3D: " + itemTitle(it) + " (" + itemDetail(it).replace(/ · listino.*$/, "") + ")", qty: 1, price: itemTotal(it) || 0 }));
    q.extras.filter((e) => e.desc || e.price).forEach((e) => lines.push({ desc: e.desc || "Altro", qty: 1, price: +e.price || 0 }));
    const d = newDoc(clone(q.client), lines); d.quoteId = q.id; d.notes = "Rif. preventivo n. " + q.num + ".";
    openDoc(d.id);
  });

  /* ---------- Archivio preventivi ---------- */
  const STATI = ["bozza", "inviato", "accettato", "rifiutato"];
  function renderList() {
    const box = $("#list"); box.innerHTML = "";
    $("#list-empty").hidden = db.quotes.length > 0;
    for (const it of db.quotes) {
      const t = totalsOf(it);
      const row = document.createElement("div"); row.className = "qrow";
      const d = new Date(it.date).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
      row.innerHTML = '<div class="qrow__main"><div class="qrow__t"></div><div class="qrow__s"></div></div><div class="qrow__p"></div>';
      $(".qrow__t", row).textContent = (it.client.name || "Senza nome") + " · " + (it.items[0] && it.items[0].desc || "Stampa 3D");
      $(".qrow__s", row).textContent = "N. " + it.num + " · " + d + " · ";
      const badge = document.createElement("span"); badge.className = "badge b-" + it.status; badge.textContent = it.status; $(".qrow__s", row).appendChild(badge);
      if (db.docs.some((x) => x.quoteId === it.id)) { const b2 = document.createElement("span"); b2.className = "badge b-accettato"; b2.textContent = "documento"; b2.style.marginLeft = "4px"; $(".qrow__s", row).appendChild(b2); }
      $(".qrow__p", row).textContent = eur(t.tot);
      const sel = document.createElement("select"); sel.className = "input"; sel.setAttribute("aria-label", "Stato del preventivo");
      STATI.forEach((s) => { const o = document.createElement("option"); o.value = s; o.textContent = s; if (s === it.status) o.selected = true; sel.appendChild(o); });
      sel.addEventListener("click", (e) => e.stopPropagation());
      sel.addEventListener("change", () => { it.status = sel.value; save(); renderList(); });
      row.appendChild(sel);
      row.addEventListener("click", () => { openQuote(clone(it)); show("editor"); });
      box.appendChild(row);
    }
  }

  /* ---------- Documenti: ricevute e fatture ---------- */
  let doc = null;
  const KIND_LABEL = { ricevuta: "Ricevuta", fattura: "Fattura" };
  function nextDocNum(kind, y) { const s = db.dseq[kind] || (db.dseq[kind] = {}); const n = (s[y] || 0) + 1; return { n, num: (kind === "ricevuta" ? "R" : "") + n + "/" + y }; }
  function newDoc(client, lines) {
    const kind = hasPiva() ? "fattura" : "ricevuta";
    const date = today(), y = +date.slice(0, 4), nn = nextDocNum(kind, y);
    db.dseq[kind][y] = nn.n;
    const d = { id: uid(), kind, num: nn.num, date, client: Object.assign(blankClient(), client || {}), lines: lines && lines.length ? lines : [{ desc: "", qty: 1, price: "" }], rit: false, ritManual: false, bollo: false, bolloManual: false, bolloAdd: false, marca: "", pay: "MP05", paid: "", notes: "", created: new Date().toISOString() };
    autoFlags(d);
    db.docs.unshift(d); save();
    return d;
  }
  // Ritenuta e bollo si impostano da soli finché non li tocchi a mano
  function autoFlags(d) {
    const k = F.calc(Object.assign({}, d, { bollo: false, rit: false }), db.profile);
    if (!d.ritManual) d.rit = d.kind === "ricevuta" && d.client.type === "azienda";
    if (!d.bolloManual) d.bollo = k.bolloDovuto;
    if (k.conIva) { d.bollo = false; d.bolloAdd = false; }
    if (d.kind === "fattura" && !k.conIva) d.rit = false;
  }
  const docCalc = (d) => F.calc(d, db.profile);
  function saveDoc() { const i = db.docs.findIndex((x) => x.id === doc.id); if (i >= 0) db.docs[i] = doc; save(); }

  function openDoc(id) {
    doc = db.docs.find((x) => x.id === id); if (!doc) return;
    show("doc"); renderDoc();
  }
  function renderDoc() {
    const d = doc;
    $("#de-title").innerHTML = '<span class="pieno">' + KIND_LABEL[d.kind] + "</span> " + d.num.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    $$("[data-dkind]").forEach((b) => b.setAttribute("aria-checked", String(d.kind === b.dataset.dkind)));
    $("#de-kind-hint").textContent = d.kind === "ricevuta"
      ? "Per lavori occasionali, senza partita IVA. Niente IVA. Oltre 5.000 € di compensi nell'anno scattano i contributi INPS."
      : hasPiva() ? (db.profile.regime === "RF19" ? "Regime forfettario: senza IVA, con la dicitura di legge e il bollo virtuale oltre 77,47 €." : "Regime ordinario: IVA 22%.") : "Per la fattura serve la tua partita IVA: aggiungila nel Profilo.";
    $("#de-num").value = d.num; $("#de-date").value = d.date;
    fillClientSelect($("#de-client"), "Scegli…", d.client.id);
    renderDocClient();
    renderDocLines();
    $("#de-pay").value = d.pay; $("#de-paid").value = d.paid || ""; $("#de-notes").value = d.notes || ""; $("#de-marca").value = d.marca || "";
    $("#de-xml").hidden = d.kind !== "fattura";
    $("#de-howto").textContent = d.kind === "ricevuta"
      ? "Stampa la ricevuta, firmala e consegnala al cliente (anche come foto o PDF firmato). Se c'è il bollo, attacca la marca da 2 € sull'originale e scrivi qui il suo numero."
      : "Scarica il file XML e caricalo sul sito dell'Agenzia delle Entrate: Fatture e Corrispettivi → Fatturazione elettronica → Trasmissione → Upload. Poi manda al cliente il PDF, che è la copia di cortesia.";
    renderDocAmounts();
    $("#de-sub").textContent = (d.client.name || "Senza cliente") + " · " + new Date(d.date + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) + (d.paid ? " · pagato" : " · da incassare");
  }
  function renderDocClient() {
    const c = doc.client, box = $("#de-client-box");
    if (!c.name) { box.innerHTML = '<span class="muted">Nessun cliente. Sceglilo dal menu, o crealo nella sezione Clienti.</span>'; }
    else {
      const parts = [c.type === "azienda" ? "Azienda" : "Privato", c.piva ? "P.IVA " + c.piva : "", c.cf ? "C.F. " + c.cf : "", [c.via, c.cap, c.citta, c.prov ? "(" + c.prov + ")" : ""].filter(Boolean).join(" "), c.sdi ? "SDI " + c.sdi : c.pec ? "PEC " + c.pec : "", c.email].filter(Boolean);
      box.innerHTML = "<b></b><br><span class=\"muted\"></span>"; box.querySelector("b").textContent = c.name; box.querySelector("span").textContent = parts.join(" · ");
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "link"; btn.textContent = "Modifica dati cliente"; btn.style.padding = "6px 0 0";
      btn.addEventListener("click", () => { const id = upsertClient(doc.client); saveDoc(); save(); show("clients"); editClient(id, doc.id); });
      box.appendChild(document.createElement("br")); box.appendChild(btn);
    }
    const miss = F.missing(doc, db.profile).filter((m) => !/almeno una voce/.test(m));
    const iss = c.name ? clientIssues(c, doc.kind === "fattura") : [];
    const w = $("#de-client-warn"); const msgs = (miss.length ? ["Mancano: " + miss.join(", ") + "."] : []).concat(iss.filter((x) => !/^Serve/.test(x)));
    w.hidden = !msgs.length; w.textContent = msgs.join(" ");
  }
  function renderDocLines() {
    const box = $("#de-lines"); box.innerHTML = "";
    doc.lines.forEach((l, i) => {
      const row = document.createElement("div"); row.className = "dline";
      row.innerHTML = '<input class="input" placeholder="Descrizione"><label class="price"><input class="input input--price" type="number" inputmode="decimal" min="0" step="0.5" placeholder="0"><span>€</span></label><button class="icon-btn" type="button" aria-label="Elimina voce"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
      const [desc, price] = $$("input", row);
      desc.value = (+l.qty > 1 ? l.qty + " × " : "") + (l.desc || ""); price.value = l.price === "" || l.price == null ? "" : +l.price * (+l.qty > 1 ? +l.qty : 1);
      desc.addEventListener("input", () => { l.desc = desc.value; l.qty = 1; saveDoc(); });
      price.addEventListener("input", () => { l.price = price.value === "" ? "" : +price.value; l.qty = 1; autoFlags(doc); saveDoc(); renderDocAmounts(); });
      $("button", row).addEventListener("click", () => { doc.lines.splice(i, 1); if (!doc.lines.length) doc.lines.push({ desc: "", qty: 1, price: "" }); autoFlags(doc); saveDoc(); renderDocLines(); renderDocAmounts(); });
      box.appendChild(row);
    });
  }
  function renderDocAmounts() {
    const d = doc, k = docCalc(d), soglia = "77,47 €";
    const ritOn = d.kind === "ricevuta" || k.conIva;
    $("#de-rit-row").hidden = !ritOn;
    $("#de-rit").checked = !!d.rit;
    $("#de-rit-hint").textContent = d.kind === "ricevuta" ? (d.client.type === "azienda" ? "Il cliente è un'azienda: la trattiene e la versa lui." : "Solo se il cliente è un'azienda o un professionista.") : "Solo verso clienti sostituti d'imposta.";
    const bolloRow = $("#de-bollo").closest(".check"); bolloRow.hidden = k.conIva;
    $("#de-bollo").checked = !!d.bollo;
    $("#de-bollo-hint").textContent = k.bolloDovuto ? "Dovuto: l'importo supera " + soglia + "." : "Non dovuto sotto " + soglia + ".";
    $("#de-bollo-add").closest(".check").hidden = k.conIva || !d.bollo;
    $("#de-bollo-add").checked = !!d.bolloAdd;
    $("#de-marca-row").hidden = !(d.kind === "ricevuta" && d.bollo);
    const rows = [["Imponibile", eur2(k.imponibile)]];
    if (k.conIva) rows.push(["IVA 22%", eur2(k.iva)]);
    if (k.bolloAdd) rows.push(["Rimborso bollo", eur2(k.bolloAdd)]);
    if (k.rit) rows.push(["Ritenuta 20% (la versa il cliente)", "– " + eur2(k.rit)]);
    const box = $("#de-totals"); box.innerHTML = "";
    rows.concat([["Ti pagano", eur2(k.netto), true]]).forEach(([a, b, big]) => { const r = document.createElement("div"); if (big) r.className = "big"; r.innerHTML = "<span></span><b></b>"; r.firstChild.textContent = a; r.lastChild.textContent = b; box.appendChild(r); });
    if (k.bollo && !k.bolloAdd) { const r = document.createElement("div"); r.innerHTML = "<span></span>"; r.firstChild.textContent = "Il bollo da 2 € resta a tuo carico."; r.firstChild.className = "muted"; box.appendChild(r); }
    renderDocClient();
  }

  $$("[data-dkind]").forEach((b) => b.addEventListener("click", () => {
    const kind = b.dataset.dkind; if (kind === doc.kind) return;
    if (kind === "fattura" && !hasPiva()) { toast("Per la fattura serve la tua partita IVA (Profilo)"); return; }
    const y = +doc.date.slice(0, 4); const nn = nextDocNum(kind, y); db.dseq[kind][y] = nn.n;
    doc.kind = kind; doc.num = nn.num; doc.ritManual = false; autoFlags(doc); saveDoc(); renderDoc();
  }));
  $("#de-num").addEventListener("change", (e) => { doc.num = e.target.value.trim() || doc.num; saveDoc(); renderDoc(); });
  $("#de-date").addEventListener("change", (e) => { if (e.target.value) { doc.date = e.target.value; saveDoc(); renderDoc(); } });
  $("#de-client").addEventListener("change", (e) => { const c = db.clients.find((x) => x.id === e.target.value); if (!c) return; doc.client = Object.assign(blankClient(), clone(c)); doc.ritManual = false; autoFlags(doc); saveDoc(); renderDoc(); });
  $("#de-add").addEventListener("click", () => { doc.lines.push({ desc: "", qty: 1, price: "" }); saveDoc(); renderDocLines(); });
  $("#de-rit").addEventListener("change", (e) => { doc.rit = e.target.checked; doc.ritManual = true; saveDoc(); renderDocAmounts(); });
  $("#de-bollo").addEventListener("change", (e) => { doc.bollo = e.target.checked; doc.bolloManual = true; if (!doc.bollo) doc.bolloAdd = false; saveDoc(); renderDocAmounts(); });
  $("#de-bollo-add").addEventListener("change", (e) => { doc.bolloAdd = e.target.checked; saveDoc(); renderDocAmounts(); });
  $("#de-marca").addEventListener("input", (e) => { doc.marca = e.target.value.trim(); saveDoc(); });
  $("#de-pay").addEventListener("change", (e) => { doc.pay = e.target.value; saveDoc(); });
  $("#de-paid").addEventListener("change", (e) => { doc.paid = e.target.value; saveDoc(); renderDoc(); });
  $("#de-notes").addEventListener("input", (e) => { doc.notes = e.target.value; saveDoc(); });
  $("#de-back").addEventListener("click", () => show("docs"));
  $("#de-del").addEventListener("click", () => {
    if (!window.confirm("Eliminare " + KIND_LABEL[doc.kind].toLowerCase() + " " + doc.num + "? Se l'hai già consegnata o trasmessa, non eliminarla.")) return;
    db.docs = db.docs.filter((x) => x.id !== doc.id); save(); show("docs");
  });

  function docReady(kind) {
    const miss = F.missing(doc, db.profile);
    if (miss.length) { toast("Mancano: " + miss.join(", ")); return false; }
    if (kind === "xml" && doc.kind !== "fattura") return false;
    return true;
  }
  function docPdf() {
    const k = docCalc(doc), me = db.profile;
    const bytes = doc.kind === "ricevuta" ? window.ZPDF.ricevuta(doc, k, me, logoPaths()) : window.ZPDF.fattura(doc, k, me, logoPaths(), F.DICITURA_RF19);
    return new File([bytes], KIND_LABEL[doc.kind] + "-" + safeName(doc.num) + (doc.client.name ? "-" + safeName(doc.client.name) : "") + ".pdf", { type: "application/pdf" });
  }
  function docMailText() {
    const k = docCalc(doc), first = doc.client.type === "azienda" ? "" : (doc.client.name || "").split(" ")[0];
    const L = ["Ciao" + (first ? " " + first : "") + ",", "", "ti mando " + (doc.kind === "ricevuta" ? "la ricevuta" : "la copia di cortesia della fattura") + " n. " + doc.num + ".", "", "Importo: " + eur2(k.netto) + (k.rit ? " (al netto della ritenuta di " + eur2(k.rit) + ", da versare a cura vostra)" : "") + "."];
    if (doc.paid) L.push("Pagamento ricevuto, grazie.");
    else if (doc.pay === "MP05" && db.profile.iban) L.push("Puoi pagare con bonifico su IBAN " + db.profile.iban + ", intestato a " + db.profile.nome + " " + db.profile.cognome + ".");
    if (doc.kind === "fattura") L.push("", "La fattura elettronica ti arriva anche tramite il Sistema di Interscambio.");
    L.push("", "Grazie e a presto,", ME.name + " · " + ME.brand, ME.email + " · " + ME.ig);
    return L.join("\n");
  }
  const docSubject = () => KIND_LABEL[doc.kind] + " " + doc.num + " · " + ME.brand;
  $("#de-share").addEventListener("click", async () => { if (docReady()) await shareOrDownload(docPdf(), docSubject(), docMailText()); });
  $("#de-preview").addEventListener("click", () => { if (docReady()) preview(docPdf()); });
  $("#de-mail").addEventListener("click", () => {
    if (!docReady()) return;
    location.href = "mailto:" + encodeURIComponent(doc.client.email || "") + "?subject=" + encodeURIComponent(docSubject()) + "&body=" + encodeURIComponent(docMailText() + "\n\n(Allega il PDF dal pulsante \"Condividi PDF\".)");
  });
  $("#de-xml").addEventListener("click", async () => {
    if (!docReady("xml")) return;
    const x = F.xml(doc, db.profile);
    doc.xmlAt = new Date().toISOString(); saveDoc();
    await shareOrDownload(new File([x.text], x.name, { type: "application/xml" }), x.name, "");
  });

  function renderDocs() {
    const y = new Date().getFullYear();
    $("#dc-mode").textContent = hasPiva()
      ? "Con partita IVA: fatture elettroniche, regime " + (db.profile.regime === "RF19" ? "forfettario" : "ordinario") + "."
      : "Senza partita IVA: ricevute per prestazione occasionale. Quando la apri, aggiungila nel Profilo.";
    const ofYear = db.docs.filter((d) => d.date.slice(0, 4) === String(y));
    const ric = ofYear.filter((d) => d.kind === "ricevuta").reduce((a, d) => a + docCalc(d).imponibile, 0);
    const fat = ofYear.filter((d) => d.kind === "fattura").reduce((a, d) => a + docCalc(d).imponibile, 0);
    const open = db.docs.filter((d) => !d.paid).reduce((a, d) => a + docCalc(d).netto, 0);
    const pct = Math.min(100, ric / 5000 * 100);
    const dash = $("#dash");
    dash.innerHTML = '<h2 class="label">Il tuo ' + y + '</h2><div class="dash"><div><span>Ricevute</span><b></b></div><div><span>Fatture</span><b></b></div><div><span>Da incassare</span><b></b></div></div><div class="meter"><i></i></div><p class="hint"></p>';
    const bs = $$(".dash b", dash); bs[0].textContent = eur(ric); bs[1].textContent = eur(fat); bs[2].textContent = eur(open);
    $(".meter", dash).classList.toggle("is-high", pct >= 80); $(".meter i", dash).style.width = pct + "%";
    $(".hint", dash).textContent = ric >= 5000 ? "Hai superato 5.000 € di compensi occasionali: sulla parte in più si pagano i contributi INPS (Gestione separata). Parlane con un commercialista." : "Compensi occasionali: " + eur(ric) + " su 5.000 €. Oltre questa soglia scattano i contributi INPS.";
    const box = $("#doc-list"); box.innerHTML = "";
    $("#doc-empty").hidden = db.docs.length > 0;
    for (const d of db.docs) {
      const k = docCalc(d);
      const row = document.createElement("div"); row.className = "qrow";
      row.innerHTML = '<div class="qrow__main"><div class="qrow__t"></div><div class="qrow__s"></div></div><div class="qrow__p"></div>';
      $(".qrow__t", row).textContent = (d.client.name || "Senza cliente") + " · " + (d.lines[0] && d.lines[0].desc ? d.lines[0].desc.replace(/^Stampa 3D: /, "").slice(0, 40) : KIND_LABEL[d.kind]);
      $(".qrow__s", row).textContent = KIND_LABEL[d.kind] + " " + d.num + " · " + new Date(d.date + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" }) + " · ";
      const b = document.createElement("span"); b.className = "badge " + (d.paid ? "b-accettato" : "b-inviato"); b.textContent = d.paid ? "pagato" : "da incassare"; $(".qrow__s", row).appendChild(b);
      $(".qrow__p", row).textContent = eur(k.netto);
      row.addEventListener("click", () => openDoc(d.id));
      box.appendChild(row);
    }
  }
  $("#doc-new").addEventListener("click", () => { const d = newDoc(null, null); openDoc(d.id); });

  /* ---------- Clienti ---------- */
  let returnToDoc = null;
  function renderClients() {
    const box = $("#cl-list"); box.innerHTML = ""; $("#cl-edit").hidden = true;
    $("#cl-empty").hidden = db.clients.length > 0;
    const add = document.createElement("div"); add.className = "actions actions--row";
    add.innerHTML = '<button class="btn btn--primary btn--sm" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Nuovo cliente</button>';
    add.firstChild.addEventListener("click", () => editClient(null)); box.appendChild(add);
    for (const c of db.clients.slice().sort((a, b) => a.name.localeCompare(b.name))) {
      const row = document.createElement("div"); row.className = "qrow";
      row.innerHTML = '<div class="qrow__main"><div class="qrow__t"></div><div class="qrow__s"></div></div>';
      $(".qrow__t", row).textContent = c.name;
      const n = db.quotes.filter((x) => x.client.id === c.id).length, nd = db.docs.filter((x) => x.client.id === c.id).length;
      $(".qrow__s", row).textContent = [c.type === "azienda" ? "Azienda" : "Privato", c.email, n ? n + " preventiv" + (n > 1 ? "i" : "o") : "", nd ? nd + " document" + (nd > 1 ? "i" : "o") : "", clientComplete(c) ? "dati completi" : "dati da completare"].filter(Boolean).join(" · ");
      row.addEventListener("click", () => editClient(c.id));
      box.appendChild(row);
    }
  }
  function editClient(id, fromDocId) {
    returnToDoc = fromDocId || null;
    const orig = id ? db.clients.find((x) => x.id === id) : null;
    const c = Object.assign(blankClient(), clone(orig || {}));
    const card = $("#cl-edit"); card.hidden = false;
    const f = (k, label, attrs) => '<label class="field"' + (["piva", "sdi", "pec"].includes(k) ? ' data-for="azienda"' : "") + "><span>" + label + '</span><input class="input" data-ck="' + k + '" ' + (attrs || "") + "></label>";
    card.innerHTML = '<h2 class="label">' + (orig ? "Modifica cliente" : "Nuovo cliente") + '</h2>' +
      '<div class="seg" role="radiogroup" aria-label="Tipo di cliente"><button type="button" data-t="privato" role="radio">Privato</button><button type="button" data-t="azienda" role="radio">Azienda o P.IVA</button></div>' +
      '<div class="grid2">' + f("name", "Nome") + f("email", "Email", 'type="email" inputmode="email"') + "</div>" +
      '<div class="grid2">' + f("piva", "Partita IVA", 'inputmode="numeric" maxlength="11"') + f("cf", "Codice fiscale", 'maxlength="16" autocapitalize="characters"') + "</div>" +
      f("via", "Indirizzo") + '<div class="grid3">' + f("cap", "CAP", 'inputmode="numeric" maxlength="5"') + f("citta", "Comune") + f("prov", "Prov.", 'maxlength="2" autocapitalize="characters"') + "</div>" +
      '<div class="grid2" data-for="azienda">' + f("sdi", "Codice SDI", 'maxlength="7" autocapitalize="characters"') + f("pec", "PEC", 'type="email" inputmode="email"') + "</div>" +
      '<p class="warn warn--soft" hidden></p><div class="actions actions--row"><button class="btn btn--primary btn--sm" type="button" data-a="save">Salva</button><button class="btn btn--ghost btn--sm" type="button" data-a="cancel">Annulla</button></div>' +
      (orig ? '<div class="center"><button class="link link--danger" type="button" data-a="del">Elimina cliente</button></div>' : "");
    const sync = () => {
      card.classList.toggle("is-privato", c.type !== "azienda");
      $$("[data-t]", card).forEach((b) => b.setAttribute("aria-checked", String(c.type === b.dataset.t)));
      const iss = clientIssues(c, hasPiva()); const w = $(".warn", card); w.hidden = !iss.length || !c.name; w.textContent = iss.join(" ");
    };
    $$("[data-ck]", card).forEach((inp) => { inp.value = c[inp.dataset.ck] || ""; inp.addEventListener("input", () => { let v = inp.value.trim(); if (["cf", "prov", "sdi"].includes(inp.dataset.ck)) v = v.toUpperCase(); c[inp.dataset.ck] = v; sync(); }); });
    $$("[data-t]", card).forEach((b) => b.addEventListener("click", () => { c.type = b.dataset.t; sync(); }));
    $('[data-a="save"]', card).addEventListener("click", () => {
      if (!c.name) { toast("Scrivi il nome del cliente"); return; }
      if (orig) Object.assign(orig, c); else { c.id = uid(); db.clients.unshift(c); }
      // aggiorna i documenti non ancora pagati e il preventivo aperto con i nuovi dati
      db.docs.forEach((d) => { if (d.client.id === c.id && !d.xmlAt) d.client = clone(c); });
      if (q.client.id === c.id) { q.client = clone(c); bindClient(); }
      save(); toast("Cliente salvato");
      if (returnToDoc) { const did = returnToDoc; returnToDoc = null; openDoc(did); } else renderClients();
    });
    $('[data-a="cancel"]', card).addEventListener("click", () => { if (returnToDoc) { const did = returnToDoc; returnToDoc = null; openDoc(did); } else renderClients(); });
    const del = $('[data-a="del"]', card);
    if (del) del.addEventListener("click", () => { if (!window.confirm("Eliminare " + c.name + " dai clienti salvati? Preventivi e documenti restano.")) return; db.clients = db.clients.filter((x) => x.id !== c.id); save(); renderClients(); });
    sync(); card.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------- Profilo ---------- */
  // I dati anagrafici restano fissi: nome, cognome e codice fiscale si bloccano una volta inseriti
  let pfEditing = false;
  const idLocked = () => !!(db.profile.nome && db.profile.cognome && F.cfOk(db.profile.cf));
  const fmtIban = (v) => String(v || "").replace(/\s/g, "").replace(/(.{4})/g, "$1 ").trim();
  function renderProfileView() {
    const p = db.profile, locked = idLocked();
    if (!locked && !pfEditing && !p.nome && !p.cf) pfEditing = true; // primo avvio: si compila
    $("#pf-form").hidden = !pfEditing; $("#pf-view").hidden = pfEditing;
    $("#pf-id").hidden = locked;
    $("#pf-edit span").textContent = pfEditing ? "Fatto" : "Modifica";
    $("#pf-edit").classList.toggle("btn--primary", pfEditing); $("#pf-edit").classList.toggle("btn--ghost", !pfEditing);
    const lock = '<svg class="kv__lock" viewBox="0 0 24 24" aria-label="Fisso"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>';
    const rows = [
      ["Nome e cognome", [p.nome, p.cognome].filter(Boolean).join(" "), locked],
      ["Codice fiscale", p.cf, locked],
      ["Indirizzo", [p.via, [p.cap, p.citta, p.prov ? "(" + p.prov + ")" : ""].filter(Boolean).join(" ")].filter(Boolean).join(", ")],
      ["IBAN", fmtIban(p.iban)],
    ];
    const dl = $("#pf-view"); dl.innerHTML = "";
    for (const [k, v, l] of rows) {
      const d = document.createElement("div"); d.className = "kv__row";
      d.innerHTML = "<dt></dt><dd></dd>"; d.firstChild.textContent = k;
      d.lastChild.textContent = v || "—"; if (!v) d.lastChild.classList.add("is-empty");
      if (l) d.lastChild.insertAdjacentHTML("beforeend", lock);
      dl.appendChild(d);
    }
    if (pfEditing) { const c = $("#pf-form"); c.classList.remove("view-in"); void c.offsetWidth; c.classList.add("view-in"); }
  }
  $("#pf-edit").addEventListener("click", () => {
    if (pfEditing) {
      const p = db.profile;
      if (p.cf && !F.cfOk(p.cf)) { toast("Il codice fiscale non torna: controllalo prima di bloccarlo"); return; }
      pfEditing = false; save(); toast(idLocked() ? "Dati salvati" : "Dati salvati, completa nome, cognome e codice fiscale");
    } else pfEditing = true;
    renderProfileView();
  });
  function renderProfile() {
    const p = db.profile;
    $$("[data-pf]").forEach((inp) => (inp.value = p[inp.dataset.pf] || ""));
    renderProfileView();
    $$("[data-regime]").forEach((b) => b.setAttribute("aria-checked", String(p.regime === b.dataset.regime)));
    checkProfile();
  }
  function checkProfile() {
    const p = db.profile, out = [];
    if (p.cf && !F.cfOk(p.cf)) out.push("Il codice fiscale non torna.");
    if (p.piva && !F.pivaOk(p.piva)) out.push("La partita IVA non torna: controlla le 11 cifre.");
    if (p.cap && !/^\d{5}$/.test(p.cap)) out.push("Il CAP ha 5 cifre.");
    const iban = String(p.iban || "").replace(/\s/g, "").toUpperCase();
    if (iban && !/^IT\d{2}[A-Z]\d{10}[0-9A-Z]{12}$/.test(iban)) out.push("L'IBAN italiano ha 27 caratteri e inizia con IT.");
    if (F.pivaOk(p.piva)) out.push("Partita IVA attiva: i nuovi documenti saranno fatture elettroniche.");
    const w = $("#pf-check"); w.hidden = !out.length; w.textContent = out.join(" ");
  }
  $$("[data-pf]").forEach((inp) => inp.addEventListener("input", () => {
    let v = inp.value.trim(); if (["cf", "prov", "iban"].includes(inp.dataset.pf)) v = v.toUpperCase();
    db.profile[inp.dataset.pf] = v; save(); checkProfile();
  }));
  $$("[data-regime]").forEach((b) => b.addEventListener("click", () => { db.profile.regime = b.dataset.regime; save(); renderProfile(); }));

  $("#act-export").addEventListener("click", () => {
    const file = new File([JSON.stringify(db, null, 2)], "gestionale-zrnstudio-" + today() + ".json", { type: "application/json" });
    shareOrDownload(file, "Backup gestionale", "");
  });
  $("#act-import").addEventListener("change", async (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || !Array.isArray(data.quotes)) throw new Error("formato");
      if (!window.confirm("Sostituire i dati di questo telefono con quelli del backup?")) return;
      localStorage.setItem(STORE, JSON.stringify(data)); db = load(); save(); toast("Backup importato"); renderProfile();
    } catch (err) { toast("Il file non è un backup del gestionale"); }
    e.target.value = "";
  });

  /* ---------- Home ---------- */
  function startNewQuote() {
    if (!q.saved && (q.client.name || q.items.some((i) => i.desc || hoursOf(i)))) { show("editor"); toast("Hai una bozza in corso: finiscila o tocca \"Nuovo preventivo vuoto\""); return; }
    openQuote(blankQuote()); show("editor");
  }
  function homeRow(box, title, sub, right, onClick, badge) {
    const row = document.createElement("button"); row.type = "button"; row.className = "hrow";
    row.innerHTML = '<span class="hrow__main"><span class="hrow__t"></span><span class="hrow__s"></span></span><span class="hrow__p"></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
    $(".hrow__t", row).textContent = title; $(".hrow__s", row).textContent = sub; $(".hrow__p", row).textContent = right || "";
    if (badge) { const b = document.createElement("span"); b.className = "badge " + badge[0]; b.textContent = badge[1]; $(".hrow__s", row).append(" ", b); }
    row.addEventListener("click", onClick); box.appendChild(row);
  }
  function renderHome() {
    const now = new Date(), y = now.getFullYear();
    $("#hm-date").textContent = now.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
    const nome = db.profile.nome || ME.name;
    const h = now.getHours();
    $("#hm-title").innerHTML = '<span class="pieno">' + (h < 13 ? "Buongiorno" : h < 18 ? "Ciao" : "Buonasera") + "</span><br>";
    $("#hm-title").append(nome);
    $("#hm-doc-l").textContent = hasPiva() ? "Nuova fattura" : "Nuova ricevuta";
    // bozza
    let draft = null; try { draft = JSON.parse(localStorage.getItem(STORE + "-draft")); } catch (e) {}
    const hasDraft = !q.saved && (q.client.name || q.items.some((i) => i.desc || hoursOf(i)));
    $("#hm-resume").hidden = !hasDraft;
    if (hasDraft) $("#hm-resume-s").textContent = (q.client.name || "Senza cliente") + " · " + (q.items[0].desc || "Stampa 3D") + " · " + eur(totals().tot);
    // numeri
    const ofYear = db.docs.filter((d) => d.date.slice(0, 4) === String(y));
    const incassato = ofYear.filter((d) => d.paid).reduce((a, d) => a + docCalc(d).netto, 0);
    const daIncassare = db.docs.filter((d) => !d.paid).reduce((a, d) => a + docCalc(d).netto, 0);
    const aperti = db.quotes.filter((x) => x.status === "inviato");
    const valAperti = aperti.reduce((a, x) => a + totalsOf(x).tot, 0);
    const ric = ofYear.filter((d) => d.kind === "ricevuta").reduce((a, d) => a + docCalc(d).imponibile, 0);
    const k = $("#hm-kpi");
    k.innerHTML = '<h2 class="label">Il tuo ' + y + '</h2><div class="kpis">' +
      '<div class="kpi kpi--big"><span>Incassato</span><b></b></div>' +
      '<div class="kpi"><span>Da incassare</span><b></b></div>' +
      '<div class="kpi"><span>Preventivi in attesa</span><b></b><small></small></div></div>' +
      (hasPiva() ? "" : '<div class="meter"><i></i></div><p class="hint"></p>');
    const bs = $$(".kpi b", k); bs[0].textContent = eur(incassato); bs[1].textContent = eur(daIncassare); bs[2].textContent = String(aperti.length);
    $(".kpi small", k).textContent = aperti.length ? "per " + eur(valAperti) : "nessuno";
    if (!hasPiva()) {
      const pct = Math.min(100, ric / 5000 * 100);
      $(".meter", k).classList.toggle("is-high", pct >= 80);
      requestAnimationFrame(() => requestAnimationFrame(() => { $(".meter i", k).style.width = Math.max(pct, ric > 0 ? 2 : 0) + "%"; }));
      $(".hint", k).textContent = "Compensi occasionali: " + eur(ric) + " su 5.000 €";
    }
    // da fare
    const todo = $("#hm-todo"); todo.innerHTML = "";
    const p = db.profile;
    if (!p.nome || !p.cf || !p.via) homeRow(todo, "Completa i tuoi dati", "Servono per ricevute e fatture", "", () => show("profile"), ["b-bozza", "profilo"]);
    db.quotes.filter((x) => x.status === "accettato" && !db.docs.some((d) => d.quoteId === x.id)).slice(0, 4)
      .forEach((x) => homeRow(todo, x.client.name || "Senza nome", "Preventivo " + x.num + " accettato · crea " + (hasPiva() ? "la fattura" : "la ricevuta"), eur(totalsOf(x).tot), () => { openQuote(clone(x)); show("editor"); }, ["b-accettato", "accettato"]));
    db.docs.filter((d) => !d.paid).slice(0, 4)
      .forEach((d) => homeRow(todo, d.client.name || "Senza cliente", KIND_LABEL[d.kind] + " " + d.num + " · da incassare", eur(docCalc(d).netto), () => openDoc(d.id), ["b-inviato", "da incassare"]));
    const scaduti = aperti.filter((x) => (Date.now() - new Date(x.date)) / 864e5 > (+x.validity || 15));
    scaduti.slice(0, 3).forEach((x) => homeRow(todo, x.client.name || "Senza nome", "Preventivo " + x.num + " senza risposta da oltre " + (x.validity || 15) + " giorni", eur(totalsOf(x).tot), () => { openQuote(clone(x)); show("editor"); }, ["b-rifiutato", "scaduto"]));
    if (!todo.children.length) todo.innerHTML = '<p class="empty">Tutto in ordine. Niente da fare per ora.</p>';
    // ultimi movimenti
    const rec = $("#hm-recent"); rec.innerHTML = "";
    const evs = db.quotes.map((x) => ({ t: new Date(x.date).getTime(), x, kind: "q" })).concat(db.docs.map((d) => ({ t: new Date(d.created || d.date).getTime(), d, kind: "d" })))
      .sort((a, b) => b.t - a.t).slice(0, 5);
    for (const e of evs) {
      if (e.kind === "q") homeRow(rec, e.x.client.name || "Senza nome", "Preventivo " + e.x.num + " · " + new Date(e.x.date).toLocaleDateString("it-IT", { day: "numeric", month: "short" }), eur(totalsOf(e.x).tot), () => { openQuote(clone(e.x)); show("editor"); }, ["b-" + e.x.status, e.x.status]);
      else homeRow(rec, e.d.client.name || "Senza cliente", KIND_LABEL[e.d.kind] + " " + e.d.num + " · " + new Date(e.d.date + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" }), eur(docCalc(e.d).netto), () => openDoc(e.d.id), e.d.paid ? ["b-accettato", "pagato"] : ["b-inviato", "da incassare"]);
    }
    $("#hm-recent-card").hidden = !evs.length;
  }
  $("#hm-quote").addEventListener("click", startNewQuote);
  $("#ls-new").addEventListener("click", startNewQuote);
  $("#hm-resume").addEventListener("click", () => show("editor"));
  $("#hm-doc").addEventListener("click", () => { const d = newDoc(null, null); openDoc(d.id); });
  $("#hm-client").addEventListener("click", () => { show("clients"); editClient(null); });
  $("#ed-back").addEventListener("click", () => show("list"));

  /* ---------- Navigazione ---------- */
  let currentView = "";
  function show(view) {
    $$(".view").forEach((v) => {
      const on = v.id === "view-" + view; v.hidden = !on;
      if (on && view !== currentView) { v.classList.remove("view-in"); void v.offsetWidth; v.classList.add("view-in"); }
    });
    currentView = view;
    const tabView = view === "doc" ? "docs" : view === "editor" ? "list" : view;
    $$(".tab").forEach((t) => t.classList.toggle("is-on", t.dataset.view === tabView));
    if (view === "list") renderList();
    if (view === "docs") renderDocs();
    if (view === "clients") renderClients();
    if (view === "profile") renderProfile();
    if (view === "editor") bindClient();
    if (view === "home") renderHome();
    window.scrollTo(0, 0);
  }
  $$(".tab").forEach((t) => t.addEventListener("click", () => show(t.dataset.view)));

  let toastT = 0;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false; t.classList.remove("is-out");
    t.classList.remove("is-in"); void t.offsetWidth; t.classList.add("is-in");
    clearTimeout(toastT); toastT = setTimeout(() => { t.classList.add("is-out"); toastT = setTimeout(() => (t.hidden = true), 260); }, 3000);
  }

  // Avvio: riprende la bozza non salvata, se c'è
  try { const d = JSON.parse(localStorage.getItem(STORE + "-draft")); if (d && d.id) { const nn = nextNum(); d.num = nn.num; d._y = nn.y; d._n = nn.n; q = d; } } catch (e) {}
  openQuote(q);
  show("home");
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
