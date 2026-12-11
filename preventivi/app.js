/* ZRNSTUDIO · Preventivi */
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const STORE = "zrn-preventivi-v1";
  const ME = { email: "zirgiangi@gmail.com", ig: "@zironidesign", name: "Gian Gabriele", brand: "ZRNSTUDIO" };

  // Stesso listino del sito
  const PRICE_LISTS = {
    base:  { label: "Base",  note: "materiale incluso", rows: [{ max: 2, p04: 15, p02: 15 }, { max: 4, p04: 20, p02: 25 }, { max: 6, p04: 25, p02: 30 }, { max: 8, p04: 35, p02: 40 }, { max: null, p04: null, p02: null }] },
    extra: { label: "Extra", note: "filamento del cliente", rows: [{ max: 2, p04: 10, p02: 10 }, { max: 4, p04: 15, p02: 18 }, { max: 6, p04: 20, p02: 24 }, { max: 8, p04: 28, p02: 32 }, { max: null, p04: null, p02: null }] },
  };
  const BAND_LABEL = ["fino a 2 h", "2–4 h", "4–6 h", "6–8 h", "oltre 8 h"];

  /* ---------- Dati ---------- */
  const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) || { seq: {}, quotes: [] }; } catch (e) { return { seq: {}, quotes: [] }; } };
  let db = load();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(db)); } catch (e) { toast("Spazio pieno: esporta l'archivio"); } };
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const nextNum = () => { const y = new Date().getFullYear(); const n = (db.seq[y] || 0) + 1; return { y, n, num: y + "-" + String(n).padStart(3, "0") }; };
  const newItem = () => ({ desc: "", material: "PLA", color: "", nozzle: "04", list: "base", h: 0, m: 0, copies: 1, price: null, manual: false });
  function blankQuote() {
    const nn = nextNum();
    return { id: uid(), num: nn.num, _y: nn.y, _n: nn.n, saved: false, date: new Date().toISOString(), status: "bozza", client: { name: "", email: "" }, items: [newItem()], extras: [], depositPct: 20, validity: 15, days: "", notes: "" };
  }
  let q = blankQuote();

  /* ---------- Calcoli ---------- */
  const eur = (v) => { if (v == null || isNaN(v)) return "—"; const r = Math.round(v * 100) / 100; return (Number.isInteger(r) ? r.toString() : r.toFixed(2).replace(".", ",")) + " €"; };
  const hoursOf = (it) => (+it.h || 0) + (+it.m || 0) / 60;
  const timeLabel = (it) => { const h = +it.h || 0, m = +it.m || 0; return (h ? h + " h" : "") + (h && m ? " " : "") + (m ? m + " min" : "") || "—"; };
  function bandOf(it) {
    const hrs = hoursOf(it); const rows = PRICE_LISTS[it.list].rows;
    const i = rows.findIndex((r) => r.max == null || hrs <= r.max);
    return { i, unit: rows[i][it.nozzle === "02" ? "p02" : "p04"] };
  }
  const itemTotal = (it) => { const b = bandOf(it); const unit = it.manual ? (it.price == null || it.price === "" ? null : +it.price) : b.unit; return unit == null ? null : unit * Math.max(1, +it.copies || 1); };
  function totals() {
    let tot = 0, missing = false;
    for (const it of q.items) { const t = itemTotal(it); if (t == null) missing = true; else tot += t; }
    for (const ex of q.extras) tot += +ex.price || 0;
    const pct = Math.max(20, Math.min(100, +q.depositPct || 20));
    const dep = Math.ceil(tot * pct / 100 * 2) / 2; // arrotondato ai 50 cent per eccesso
    return { tot, dep, bal: tot - dep, pct, missing };
  }
  const itemTitle = (it) => (it.desc || "Stampa 3D") + (it.copies > 1 ? " × " + it.copies : "");
  const itemDetail = (it) => [it.material + (it.color ? " " + it.color : ""), "ugello " + (it.nozzle === "02" ? "0,2" : "0,4") + " mm", "listino " + PRICE_LISTS[it.list].label + " (" + PRICE_LISTS[it.list].note + ")"].join(" · ");

  /* ---------- Editor ---------- */
  const itemsBox = $("#items"), extrasBox = $("#extras");
  function renderItems() {
    itemsBox.innerHTML = "";
    q.items.forEach((it, idx) => {
      const el = $("#tpl-item").content.firstElementChild.cloneNode(true);
      $$("[data-k]", el).forEach((inp) => { const k = inp.dataset.k; if (k === "price") return; inp.value = it[k]; inp.addEventListener("input", () => { it[k] = inp.type === "number" ? inp.value : inp.value; if (k === "material" && it.material === "PLA CF") { it.nozzle = "02"; syncSeg(el, it); } updateItem(el, it); persistDraft(); }); });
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
  function bindMeta() {
    const map = { "#c-name": ["client", "name"], "#c-email": ["client", "email"] };
    for (const [sel, [a, b]] of Object.entries(map)) { const el = $(sel); el.value = q[a][b]; el.oninput = () => { q[a][b] = el.value.trim(); persistDraft(); }; }
    const simple = { "#q-dep": "depositPct", "#q-valid": "validity", "#q-days": "days", "#q-notes": "notes" };
    for (const [sel, k] of Object.entries(simple)) { const el = $(sel); el.value = q[k]; el.oninput = () => { q[k] = el.type === "number" ? (+el.value || "") : el.value; updateTotals(); persistDraft(); }; }
    const d = new Date(q.date);
    $("#ed-meta").textContent = "N. " + q.num + " · " + d.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) + (q.saved ? " · " + q.status : "");
    $("#ed-title").innerHTML = q.saved ? '<span class="pieno">Preventivo</span> ' + q.num : '<span class="pieno">Nuovo</span> preventivo';
  }
  function openQuote(obj) { q = obj; bindMeta(); renderItems(); renderExtras(); }

  // Bozza in corso: si salva da sola, così non si perde chiudendo l'app
  let draftTimer = 0;
  function persistDraft() { clearTimeout(draftTimer); draftTimer = setTimeout(() => { if (q.saved) commit(); else { try { localStorage.setItem(STORE + "-draft", JSON.stringify(q)); } catch (e) {} } }, 400); }
  function commit() {
    if (!q.saved) { q.saved = true; db.seq[q._y] = Math.max(db.seq[q._y] || 0, q._n); localStorage.removeItem(STORE + "-draft"); }
    const i = db.quotes.findIndex((x) => x.id === q.id);
    if (i >= 0) db.quotes[i] = q; else db.quotes.unshift(q);
    save(); bindMeta();
  }

  /* ---------- Output ---------- */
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
    const c = calcView(); const first = (q.client.name || "").split(" ")[0];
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
  function pdfFile() {
    const paths = [$("#p1").getAttribute("d"), $("#p2").getAttribute("d")];
    const bytes = window.ZPDF.build(q, calcView(), paths);
    const name = "Preventivo-" + q.num + (q.client.name ? "-" + q.client.name.replace(/[^\p{L}\p{N}]+/gu, "-") : "") + ".pdf";
    return new File([bytes], name, { type: "application/pdf" });
  }
  function markSent() { if (q.status === "bozza") q.status = "inviato"; commit(); }

  $("#act-send").addEventListener("click", () => {
    if (!validate()) return;
    commit();
    const href = "mailto:" + encodeURIComponent(q.client.email || "") + "?subject=" + encodeURIComponent(subject()) + "&body=" + encodeURIComponent(emailText());
    markSent(); location.href = href;
  });
  $("#act-pdf").addEventListener("click", async () => {
    if (!validate()) return;
    commit(); const file = pdfFile();
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: subject(), text: emailText() }); markSent(); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    const url = URL.createObjectURL(file); const a = document.createElement("a"); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000); toast("PDF scaricato");
  });
  $("#act-preview").addEventListener("click", () => {
    if (!validate()) return;
    const url = URL.createObjectURL(pdfFile()); window.open(url, "_blank"); setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
  $("#act-new").addEventListener("click", () => { if (q.saved || confirmEmpty()) { openQuote(blankQuote()); localStorage.removeItem(STORE + "-draft"); window.scrollTo(0, 0); } });
  function confirmEmpty() { return !(q.client.name || q.items.some((i) => i.desc || hoursOf(i))) || window.confirm("Cancellare la bozza in corso?"); }
  $("#add-item").addEventListener("click", () => { const last = q.items[q.items.length - 1]; const it = newItem(); if (last) { it.material = last.material; it.nozzle = last.nozzle; it.list = last.list; } q.items.push(it); renderItems(); persistDraft(); });
  $("#add-extra").addEventListener("click", () => { q.extras.push({ desc: "", price: "" }); renderExtras(); persistDraft(); });

  /* ---------- Archivio ---------- */
  const STATI = ["bozza", "inviato", "accettato", "rifiutato"];
  function renderList() {
    const box = $("#list"); box.innerHTML = "";
    $("#list-empty").hidden = db.quotes.length > 0;
    for (const it of db.quotes) {
      const saveQ = q; q = it; const t = totals(); q = saveQ;
      const row = document.createElement("div"); row.className = "qrow";
      const d = new Date(it.date).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
      row.innerHTML = '<div class="qrow__main"><div class="qrow__t"></div><div class="qrow__s"></div></div><div class="qrow__p"></div>';
      $(".qrow__t", row).textContent = (it.client.name || "Senza nome") + " · " + (it.items[0] && it.items[0].desc || "Stampa 3D");
      $(".qrow__s", row).textContent = "N. " + it.num + " · " + d + " · ";
      const badge = document.createElement("span"); badge.className = "badge b-" + it.status; badge.textContent = it.status; $(".qrow__s", row).appendChild(badge);
      $(".qrow__p", row).textContent = eur(t.tot);
      const sel = document.createElement("select"); sel.className = "input"; sel.setAttribute("aria-label", "Stato del preventivo");
      STATI.forEach((s) => { const o = document.createElement("option"); o.value = s; o.textContent = s; if (s === it.status) o.selected = true; sel.appendChild(o); });
      sel.addEventListener("click", (e) => e.stopPropagation());
      sel.addEventListener("change", () => { it.status = sel.value; save(); renderList(); });
      row.appendChild(sel);
      row.addEventListener("click", () => { openQuote(JSON.parse(JSON.stringify(it))); show("editor"); });
      box.appendChild(row);
    }
  }
  $("#act-export").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const file = new File([blob], "preventivi-zrnstudio.json", { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
    else { const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); }
  });

  /* ---------- Navigazione ---------- */
  function show(view) {
    $$(".view").forEach((v) => (v.hidden = v.id !== "view-" + view));
    $$(".tab").forEach((t) => t.classList.toggle("is-on", t.dataset.view === view));
    if (view === "list") renderList();
    window.scrollTo(0, 0);
  }
  $$(".tab").forEach((t) => t.addEventListener("click", () => show(t.dataset.view)));

  let toastT = 0;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2600); }

  // Avvio: riprende la bozza non salvata, se c'è
  try { const d = JSON.parse(localStorage.getItem(STORE + "-draft")); if (d && d.id) { const nn = nextNum(); d.num = nn.num; d._y = nn.y; d._n = nn.n; q = d; } } catch (e) {}
  openQuote(q);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
