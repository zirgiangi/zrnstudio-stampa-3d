/* ZRNSTUDIO · generatore di PDF senza librerie esterne.
   A4, Helvetica (font standard del PDF), logo vettoriale dal SVG del sito.
   Tre impaginazioni: preventivo, ricevuta per prestazione occasionale, copia di cortesia della fattura. */
(function () {
  "use strict";
  const W = 595.28, H = 841.89, M = 48;
  const INK = "#14171C", INK2 = "#5E6672", PIA = "#2E5E91", LINE = "#DEE1E7", NEB = "#F4F5F8", TINT = "#E6EFF9";
  const WR = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const WB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  const MAP = { "€": [0x80, 556], "à": [0xE0], "á": [0xE1], "è": [0xE8], "é": [0xE9], "ì": [0xEC, 278], "í": [0xED, 278], "ò": [0xF2], "ó": [0xF3], "ù": [0xF9], "ú": [0xFA],
    "À": [0xC0, 667], "È": [0xC8, 667], "É": [0xC9, 667], "Ì": [0xCC, 278], "Ò": [0xD2, 778], "Ù": [0xD9, 722], "·": [0xB7, 278], "–": [0x96, 556], "—": [0x97, 1000], "’": [0x92, 222], "‘": [0x91, 222], "“": [0x93, 333], "”": [0x94, 333], "×": [0xD7, 584], "°": [0xB0, 400], "ç": [0xE7], "ñ": [0xF1], "ü": [0xFC], "ö": [0xF6], "ä": [0xE4], "←": [0x3C, 584], "→": [0x3E, 584] };

  function widthOf(str, size, bold) {
    const T = bold ? WB : WR; let w = 0;
    for (const ch of String(str)) {
      const c = ch.charCodeAt(0);
      if (c >= 32 && c <= 126) w += T[c - 32];
      else if (MAP[ch]) w += MAP[ch][1] || 556;
      else w += 556;
    }
    return w / 1000 * size;
  }
  function enc(str) {
    let out = "";
    for (const ch of String(str)) {
      let c = ch.charCodeAt(0);
      if (MAP[ch]) c = MAP[ch][0];
      else if (c > 126 || c < 32) c = 63;
      const s = String.fromCharCode(c);
      out += (s === "(" || s === ")" || s === "\\") ? "\\" + s : s;
    }
    return out;
  }
  const n2 = (v) => (Math.round(v * 100) / 100).toString();
  const rgb = (hex) => { const h = hex.replace("#", ""); return [0, 2, 4].map((i) => n2(parseInt(h.slice(i, i + 2), 16) / 255)).join(" "); };
  function wrap(text, size, bold, maxW) {
    const out = [];
    for (const para of String(text).split("\n")) {
      const words = para.split(/\s+/); let cur = "";
      for (const w of words) { const t = cur ? cur + " " + w : w; if (widthOf(t, size, bold) <= maxW || !cur) cur = t; else { out.push(cur); cur = w; } }
      out.push(cur);
    }
    return out;
  }
  function pathOps(d, x0, yTop, s) {
    const tk = d.match(/[MLHVCZ]|-?\d*\.?\d+(?:e-?\d+)?/g); let i = 0, cmd = "", cx = 0, cy = 0, out = "";
    const X = (x) => n2(x0 + x * s), Y = (y) => n2(yTop - y * s), num = () => parseFloat(tk[i++]);
    while (i < tk.length) {
      if (/[MLHVCZ]/.test(tk[i])) cmd = tk[i++];
      if (cmd === "M") { cx = num(); cy = num(); out += X(cx) + " " + Y(cy) + " m\n"; cmd = "L"; }
      else if (cmd === "L") { cx = num(); cy = num(); out += X(cx) + " " + Y(cy) + " l\n"; }
      else if (cmd === "H") { cx = num(); out += X(cx) + " " + Y(cy) + " l\n"; }
      else if (cmd === "V") { cy = num(); out += X(cx) + " " + Y(cy) + " l\n"; }
      else if (cmd === "C") { const a = [num(), num(), num(), num(), num(), num()]; cx = a[4]; cy = a[5]; out += X(a[0]) + " " + Y(a[1]) + " " + X(a[2]) + " " + Y(a[3]) + " " + X(a[4]) + " " + Y(a[5]) + " c\n"; }
      else if (cmd === "Z") { out += "h\n"; }
      else i++;
    }
    return out;
  }

  // Motore di pagina
  function Doc(title, footLeft, footRight) {
    const pages = []; let s = ""; const o = { y: 0 };
    o.text = (str, x, yy, size, bold, color, align) => {
      let xx = x; if (align === "right") xx = x - widthOf(str, size, bold); else if (align === "center") xx = x - widthOf(str, size, bold) / 2;
      s += "BT /" + (bold ? "F2" : "F1") + " " + size + " Tf " + rgb(color || INK) + " rg " + n2(xx) + " " + n2(yy) + " Td (" + enc(str) + ") Tj ET\n";
    };
    o.line = (x1, y1, x2, y2, color, w) => { s += rgb(color || LINE) + " RG " + (w || 0.75) + " w " + n2(x1) + " " + n2(y1) + " m " + n2(x2) + " " + n2(y2) + " l S\n"; };
    o.rect = (x, yy, w, h, color) => { s += rgb(color) + " rg " + n2(x) + " " + n2(yy) + " " + n2(w) + " " + n2(h) + " re f\n"; };
    o.box = (x, yy, w, h, color) => { s += rgb(color || LINE) + " RG 0.75 w " + n2(x) + " " + n2(yy) + " " + n2(w) + " " + n2(h) + " re S\n"; };
    o.raw = (str) => { s += str; };
    o.footer = () => { o.line(M, 44, W - M, 44); o.text(footLeft, M, 30, 8.5, false, INK2); o.text(footRight + "  ·  pagina " + (pages.length + 1), W - M, 30, 8.5, false, INK2, "right"); };
    o.newPage = () => { if (s) pages.push(s); s = ""; o.y = H - M; };
    o.ensure = (h) => { if (o.y - h < 70) { o.footer(); o.newPage(); o.y -= 10; } };
    o.para = (txt, x, size, bold, color, maxW, lh) => { const ls = wrap(txt, size, bold, maxW); o.ensure(ls.length * lh); ls.forEach((l) => { o.text(l, x, o.y, size, bold, color); o.y -= lh; }); };
    o.header = (logoPaths, kindLabel, numLabel, dateLabel) => {
      o.rect(0, H - 150, W, 150, NEB);
      const ls = 180 / 2602; o.raw(rgb(INK) + " rg\n" + pathOps(logoPaths[0], M - 28.67 * ls, H - 56, ls) + "f\n" + pathOps(logoPaths[1], M - 28.67 * ls, H - 56, ls) + "f\n");
      o.text("Stampa 3D", M, H - 102, 9.5, false, INK2);
      o.text(kindLabel, W - M, H - 66, 9, true, PIA, "right");
      o.text(numLabel, W - M, H - 84, 14, true, INK, "right");
      o.text(dateLabel, W - M, H - 100, 8.5, false, INK2, "right");
      o.y = H - 190;
    };
    o.finish = () => {
      o.footer(); pages.push(s);
      const objs = []; const add = (x) => { objs.push(x); return objs.length; };
      const catalog = add(null), pagesId = add(null);
      const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
      const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      const kids = [];
      for (const ps of pages) {
        const cs = add("<< /Length " + ps.length + " >>\nstream\n" + ps + "endstream");
        kids.push(add("<< /Type /Page /Parent " + pagesId + " 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /Font << /F1 " + f1 + " 0 R /F2 " + f2 + " 0 R >> >> /Contents " + cs + " 0 R >>"));
      }
      objs[catalog - 1] = "<< /Type /Catalog /Pages " + pagesId + " 0 R >>";
      objs[pagesId - 1] = "<< /Type /Pages /Kids [" + kids.map((k) => k + " 0 R").join(" ") + "] /Count " + kids.length + " >>";
      let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"; const offs = [];
      objs.forEach((x, i) => { offs.push(out.length); out += (i + 1) + " 0 obj\n" + x + "\nendobj\n"; });
      const xref = out.length;
      out += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" + offs.map((x) => String(x).padStart(10, "0") + " 00000 n \n").join("");
      out += "trailer\n<< /Size " + (objs.length + 1) + " /Root " + catalog + " 0 R /Info << /Title (" + enc(title) + ") /Producer (ZRNSTUDIO Gestionale) >> >>\nstartxref\n" + xref + "\n%%EOF";
      const bytes = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
      return bytes;
    };
    return o;
  }

  const CONTATTI = "zirgiangi@gmail.com  ·  @zrnstudio.bo";
  const RULES = ["1. Ogni lavoro parte solo dopo la tua conferma via email.", "2. Per iniziare chiedo un acconto minimo del 20%.", "3. Progettazione, finiture e spedizioni sono escluse e si concordano a parte.", "4. Se il pezzo non è conforme, lo rifaccio gratis."];

  /* ---------- Preventivo ---------- */
  function quote(q, c, logoPaths) {
    const d = Doc("Preventivo " + q.num + " - ZRNSTUDIO", CONTATTI, "Preventivo " + q.num);
    d.newPage(); d.header(logoPaths, "PREVENTIVO", "N. " + q.num, c.dateLabel + "  ·  valido " + q.validity + " giorni");
    d.text("PER", M, d.y, 8, true, INK2); d.y -= 16;
    d.text(q.client.name || "—", M, d.y, 12.5, true, INK); d.y -= 14;
    if (q.client.email) { d.text(q.client.email, M, d.y, 9.5, false, INK2); d.y -= 14; }
    d.y -= 18;
    const colH = W - M - 150, colP = W - M;
    d.text("Descrizione", M, d.y, 8.5, false, INK2); d.text("Tempo", colH, d.y, 8.5, false, INK2, "right"); d.text("Prezzo", colP, d.y, 8.5, false, INK2, "right"); d.y -= 8; d.line(M, d.y, W - M, d.y, "#C9CED6", 1); d.y -= 16;
    for (const it of c.items) {
      const dl = wrap(it.title, 10.5, true, colH - M - 70), det = wrap(it.detail, 8.5, false, colH - M - 70);
      d.ensure(14 * dl.length + 12 * det.length + 18);
      const y0 = d.y; dl.forEach((l, k) => d.text(l, M, d.y - k * 14, 10.5, true, INK));
      const yy = d.y - dl.length * 14 + 2; det.forEach((l, k) => d.text(l, M, yy - k * 12, 8.5, false, INK2));
      d.text(it.time, colH, y0, 9.5, false, INK, "right"); d.text(it.priceLabel, colP, y0, 10.5, true, INK, "right");
      d.y = yy - det.length * 12 - 8; d.line(M, d.y + 2, W - M, d.y + 2); d.y -= 14;
    }
    for (const ex of c.extras) {
      const dl = wrap(ex.desc, 10, false, colH - M - 70); d.ensure(14 * dl.length + 14);
      dl.forEach((l, k) => d.text(l, M, d.y - k * 14, 10, false, INK)); d.text(ex.priceLabel, colP, d.y, 10.5, true, INK, "right");
      d.y -= dl.length * 14 + 2; d.line(M, d.y + 4, W - M, d.y + 4); d.y -= 14;
    }
    d.ensure(90); d.y -= 6;
    d.text("Totale", colP - 110, d.y, 11, true, INK, "right"); d.text(c.totalLabel, colP, d.y, 16, true, INK, "right"); d.y -= 20;
    d.text("Acconto per partire (" + q.depositPct + "%)", colP - 110, d.y, 9.5, false, INK2, "right"); d.text(c.depLabel, colP, d.y, 10.5, true, INK, "right"); d.y -= 16;
    d.text("Saldo al ritiro", colP - 110, d.y, 9.5, false, INK2, "right"); d.text(c.balLabel, colP, d.y, 10.5, true, INK, "right"); d.y -= 26;
    if (q.days) { d.ensure(20); d.text("Pronto in: " + q.days, M, d.y, 9.5, false, INK); d.y -= 18; }
    if (q.notes) { d.para(q.notes, M, 9.5, false, INK, W - 2 * M, 13); d.y -= 8; }
    d.ensure(112); const bh = 26 + RULES.length * 14 + 10;
    d.rect(M, d.y - bh + 12, W - 2 * M, bh, TINT); d.text("LE QUATTRO REGOLE", M + 16, d.y - 6, 8, true, PIA);
    let ry = d.y - 24; RULES.forEach((r) => { d.text(r, M + 16, ry, 9.5, false, INK); ry -= 14; }); d.y -= bh + 8;
    d.ensure(20); d.text("Per confermare rispondi a questa email con \"confermo\".", M, d.y, 9.5, false, INK2);
    return d.finish();
  }

  /* ---------- Parti comuni di ricevuta e fattura ---------- */
  const eur = (v) => (Math.round(v * 100) / 100).toFixed(2).replace(".", ",") + " €";
  function parties(d, me, cli, meTitle, cliTitle) {
    const colW = (W - 2 * M - 20) / 2, x2 = M + colW + 20;
    const meL = [me.nome + " " + me.cognome, "C.F. " + (me.cf || "—")]; if (me.piva) meL.push("P.IVA " + me.piva);
    meL.push(me.via || "", [me.cap, me.citta, me.prov ? "(" + me.prov + ")" : ""].filter(Boolean).join(" "));
    const cL = [cli.name || "—"]; if (cli.piva) cL.push("P.IVA " + cli.piva); if (cli.cf) cL.push("C.F. " + String(cli.cf).toUpperCase());
    cL.push(cli.via || "", [cli.cap, cli.citta, cli.prov ? "(" + cli.prov + ")" : ""].filter(Boolean).join(" "));
    if (cli.sdi && cli.sdi !== "0000000") cL.push("Cod. destinatario " + cli.sdi); else if (cli.pec) cL.push("PEC " + cli.pec);
    d.text(meTitle, M, d.y, 8, true, INK2); d.text(cliTitle, x2, d.y, 8, true, INK2); d.y -= 16;
    const n = Math.max(meL.length, cL.length);
    for (let i = 0; i < n; i++) { if (meL[i]) d.text(meL[i], M, d.y, i ? 9.5 : 11, !i, i ? INK2 : INK); if (cL[i]) d.text(cL[i], x2, d.y, i ? 9.5 : 11, !i, i ? INK2 : INK); d.y -= i ? 13 : 16; }
    d.y -= 16;
  }
  function linesTable(d, k) {
    const colP = W - M;
    d.text("Descrizione", M, d.y, 8.5, false, INK2); d.text("Importo", colP, d.y, 8.5, false, INK2, "right"); d.y -= 8; d.line(M, d.y, W - M, d.y, "#C9CED6", 1); d.y -= 16;
    for (const l of k.lines) {
      const label = (+l.qty > 1 ? l.qty + " × " : "") + (l.desc || "Servizio di stampa 3D");
      const dl = wrap(label, 10, false, W - 2 * M - 110); d.ensure(dl.length * 14 + 14);
      dl.forEach((t, i) => d.text(t, M, d.y - i * 14, 10, false, INK)); d.text(eur(l.tot), colP, d.y, 10.5, true, INK, "right");
      d.y -= dl.length * 14 + 2; d.line(M, d.y + 4, W - M, d.y + 4); d.y -= 14;
    }
  }
  function totalsBlock(d, rows) {
    const colP = W - M; d.ensure(rows.length * 18 + 20); d.y -= 4;
    for (const [label, val, big] of rows) { d.text(label, colP - 110, d.y, big ? 11 : 9.5, !!big, big ? INK : INK2, "right"); d.text(val, colP, d.y, big ? 15 : 10.5, true, INK, "right"); d.y -= big ? 22 : 16; }
    d.y -= 10;
  }
  const payLabel = { MP05: "bonifico", MP01: "contanti", MP08: "carta", MP02: "assegno" };

  /* ---------- Ricevuta per prestazione occasionale ---------- */
  function ricevuta(doc, k, me, logoPaths) {
    const dt = new Date(doc.date + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
    const d = Doc("Ricevuta " + doc.num + " - " + me.nome + " " + me.cognome, CONTATTI, "Ricevuta " + doc.num);
    d.newPage(); d.header(logoPaths, "RICEVUTA PER PRESTAZIONE OCCASIONALE", "N. " + doc.num, dt);
    parties(d, me, doc.client || {}, "PRESTATORE", "COMMITTENTE");
    linesTable(d, k);
    const rows = [["Compenso lordo", eur(k.imponibile)]];
    if (k.rit) rows.push(["Ritenuta d'acconto 20%", "– " + eur(k.rit)]);
    if (k.bolloAdd) rows.push(["Rimborso marca da bollo", eur(k.bolloAdd)]);
    rows.push(["Netto a pagare", eur(k.netto), true]);
    totalsBlock(d, rows);
    const decl = ["Prestazione di lavoro autonomo occasionale ai sensi dell'art. 2222 del Codice Civile, svolta senza vincolo di subordinazione e in modo non abituale.",
      "Operazione fuori dal campo di applicazione dell'IVA ai sensi dell'art. 5 del DPR 633/1972 per mancanza del requisito dell'abitualità."];
    if (k.rit) decl.push("La ritenuta d'acconto del 20% viene versata dal committente in qualità di sostituto d'imposta (art. 25 DPR 600/1973).");
    else decl.push("Ritenuta d'acconto non applicata: il committente non è sostituto d'imposta.");
    if (k.bollo) decl.push("Imposta di bollo di 2 € assolta sull'originale" + (doc.marca ? ", marca n. " + doc.marca : "") + ".");
    if (doc.paid) decl.push("Pagato il " + new Date(doc.paid + "T12:00:00").toLocaleDateString("it-IT") + " tramite " + (payLabel[doc.pay] || "bonifico") + ".");
    else if ((doc.pay || "MP05") === "MP05" && me.iban) decl.push("Pagamento con bonifico su IBAN " + me.iban + ".");
    if (doc.notes) decl.push(doc.notes);
    d.ensure(40); d.y -= 4;
    for (const t of decl) { d.para(t, M, 9, false, INK2, W - 2 * M, 12.5); d.y -= 4; }
    d.ensure(k.bollo ? 120 : 70); d.y -= k.bollo ? 34 : 20;
    d.text((me.citta || "") + ", " + dt, M, d.y, 9.5, false, INK);
    d.text("Firma", W - M - 170, d.y, 8.5, false, INK2); d.line(W - M - 170, d.y - 26, W - M, d.y - 26, "#8A919C", 0.75);
    if (k.bollo) { const bx = W - M - 170 - 100; d.box(bx, d.y - 60, 70, 82, "#C9CED6"); d.text("Marca da bollo", bx + 35, d.y - 8, 7.5, false, INK2, "center"); d.text("2 €", bx + 35, d.y - 22, 9, true, INK2, "center"); }
    return d.finish();
  }

  /* ---------- Fattura: copia di cortesia ---------- */
  function fattura(doc, k, me, logoPaths, dicitura) {
    const dt = new Date(doc.date + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
    const d = Doc("Fattura " + doc.num + " - " + me.nome + " " + me.cognome, CONTATTI, "Fattura " + doc.num);
    d.newPage(); d.header(logoPaths, "FATTURA · COPIA DI CORTESIA", "N. " + doc.num, dt);
    parties(d, me, doc.client || {}, "CEDENTE / PRESTATORE", "CESSIONARIO / COMMITTENTE");
    linesTable(d, k);
    const rows = [["Imponibile", eur(k.imponibile)]];
    if (k.conIva) rows.push(["IVA 22%", eur(k.iva)]);
    if (k.bolloAdd) rows.push(["Rimborso imposta di bollo", eur(k.bolloAdd)]);
    rows.push(["Totale documento", eur(k.totaleDoc), true]);
    if (k.rit) rows.push(["Ritenuta d'acconto 20%", "– " + eur(k.rit)], ["Netto a pagare", eur(k.netto), true]);
    totalsBlock(d, rows);
    const notes = [];
    if (!k.conIva) notes.push(dicitura);
    if (k.bollo) notes.push("Imposta di bollo assolta in modo virtuale ai sensi del D.M. 17/06/2014.");
    const iban = String(me.iban || "").trim();
    notes.push("Pagamento: " + (payLabel[doc.pay] || "bonifico") + ((doc.pay || "MP05") === "MP05" && iban ? " su IBAN " + iban : "") + (doc.paid ? ", ricevuto il " + new Date(doc.paid + "T12:00:00").toLocaleDateString("it-IT") : "") + ".");
    if (doc.notes) notes.push(doc.notes);
    notes.push("Copia di cortesia: il documento fiscale valido è la fattura elettronica trasmessa tramite il Sistema di Interscambio.");
    for (const t of notes) { d.para(t, M, 9, false, INK2, W - 2 * M, 12.5); d.y -= 4; }
    return d.finish();
  }

  window.ZPDF = { build: quote, quote, ricevuta, fattura };
})();
