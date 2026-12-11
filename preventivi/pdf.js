/* ZRNSTUDIO · generatore di PDF senza librerie esterne.
   A4, Helvetica (font standard del PDF), logo vettoriale dal SVG del sito. */
(function () {
  "use strict";
  const W = 595.28, H = 841.89, M = 48;
  // Larghezze Helvetica / Helvetica-Bold (AFM) per i caratteri 32–126
  const WR = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const WB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  // Caratteri fuori ASCII → codice WinAnsi + carattere base per la larghezza
  const MAP = { "€": [0x80, "0"], "à": [0xE0, "a"], "á": [0xE1, "a"], "è": [0xE8, "e"], "é": [0xE9, "e"], "ì": [0xEC, "i"], "í": [0xED, "i"], "ò": [0xF2, "o"], "ó": [0xF3, "o"], "ù": [0xF9, "u"], "ú": [0xFA, "u"],
    "À": [0xC0, "A"], "È": [0xC8, "E"], "É": [0xC9, "E"], "Ì": [0xCC, "I"], "Ò": [0xD2, "O"], "Ù": [0xD9, "U"], "·": [0xB7, "."], "–": [0x96, "n"], "—": [0x97, "m"], "’": [0x92, "'"], "‘": [0x91, "'"], "“": [0x93, "\""], "”": [0x94, "\""], "×": [0xD7, "x"], "°": [0xB0, "o"], "ç": [0xE7, "c"], "ñ": [0xF1, "n"], "ü": [0xFC, "u"], "ö": [0xF6, "o"], "ä": [0xE4, "a"] };

  function widthOf(str, size, bold) {
    const T = bold ? WB : WR; let w = 0;
    for (const ch of str) {
      let c = ch.charCodeAt(0);
      if (MAP[ch]) c = MAP[ch][1].charCodeAt(0);
      if (ch === "€") { w += 556; continue; }
      if (ch === "·") { w += 278; continue; }
      if (ch === "–") { w += 556; continue; }
      w += (c >= 32 && c <= 126) ? T[c - 32] : 556;
    }
    return w / 1000 * size;
  }
  function enc(str) {
    let out = "";
    for (const ch of str) {
      let c = ch.charCodeAt(0);
      if (MAP[ch]) c = MAP[ch][0];
      else if (c > 126 || c < 32) c = 63; // "?"
      const s = String.fromCharCode(c);
      out += (s === "(" || s === ")" || s === "\\") ? "\\" + s : s;
    }
    return out;
  }
  const n2 = (v) => (Math.round(v * 100) / 100).toString();
  const rgb = (hex) => { const h = hex.replace("#", ""); return [0, 2, 4].map((i) => n2(parseInt(h.slice(i, i + 2), 16) / 255)).join(" "); };

  function wrap(text, size, bold, maxW) {
    const words = String(text).split(/\s+/); const lines = []; let cur = "";
    for (const w of words) {
      const t = cur ? cur + " " + w : w;
      if (widthOf(t, size, bold) <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  }

  // Path SVG (comandi assoluti M L H V C Z) → operatori PDF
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

  function build(q, c, logoPaths) {
    const pages = []; let s = ""; let y = 0;
    const INK = "#14171C", INK2 = "#5E6672", PIA = "#2E5E91", LINE = "#DEE1E7";
    const text = (str, x, yy, size, bold, color, align) => {
      let xx = x; if (align === "right") xx = x - widthOf(str, size, bold); else if (align === "center") xx = x - widthOf(str, size, bold) / 2;
      s += "BT /" + (bold ? "F2" : "F1") + " " + size + " Tf " + rgb(color || INK) + " rg " + n2(xx) + " " + n2(yy) + " Td (" + enc(str) + ") Tj ET\n";
    };
    const line = (x1, y1, x2, y2, color, w) => { s += rgb(color || LINE) + " RG " + (w || 0.75) + " w " + n2(x1) + " " + n2(y1) + " m " + n2(x2) + " " + n2(y2) + " l S\n"; };
    const rect = (x, yy, w, h, color) => { s += rgb(color) + " rg " + n2(x) + " " + n2(yy) + " " + n2(w) + " " + n2(h) + " re f\n"; };
    const footer = (pi) => { line(M, 44, W - M, 44, LINE); text("zirgiangi@gmail.com  ·  @zironidesign", M, 30, 8.5, false, INK2); text("Preventivo " + q.num + "  ·  pagina " + pi, W - M, 30, 8.5, false, INK2, "right"); };
    const newPage = () => { if (s) pages.push(s); s = ""; y = H - M; };
    const ensure = (h) => { if (y - h < 70) { footer(pages.length + 1); newPage(); y -= 10; } };

    newPage();
    // Fascia superiore
    rect(0, H - 150, W, 150, "#F4F5F8");
    // Logo
    const lw = 180, ls = lw / 2602; s += rgb(INK) + " rg\n" + pathOps(logoPaths[0], M - 28.67 * ls, H - 56, ls) + "f\n" + pathOps(logoPaths[1], M - 28.67 * ls, H - 56, ls) + "f\n";
    text("Stampa 3D", M, H - 102, 9.5, false, INK2);
    // Dati preventivo
    text("PREVENTIVO", W - M, H - 66, 9, true, PIA, "right");
    text("N. " + q.num, W - M, H - 84, 14, true, INK, "right");
    text(c.dateLabel + "  ·  valido " + q.validity + " giorni", W - M, H - 100, 8.5, false, INK2, "right");
    y = H - 190;
    text("PER", M, y, 8, true, INK2); y -= 16;
    text(q.client.name || "—", M, y, 12.5, true, INK); y -= 14;
    if (q.client.email) { text(q.client.email, M, y, 9.5, false, INK2); y -= 14; }
    y -= 18;
    // Tabella
    const colH = W - M - 150, colP = W - M;
    const head = () => { text("Descrizione", M, y, 8.5, false, INK2); text("Tempo", colH, y, 8.5, false, INK2, "right"); text("Prezzo", colP, y, 8.5, false, INK2, "right"); y -= 8; line(M, y, W - M, y, "#C9CED6", 1); y -= 16; };
    head();
    for (const it of c.items) {
      const dl = wrap(it.title, 10.5, true, colH - M - 70);
      const det = wrap(it.detail, 8.5, false, colH - M - 70);
      ensure(14 * dl.length + 12 * det.length + 18);
      const y0 = y;
      dl.forEach((l, k) => text(l, M, y - k * 14, 10.5, true, INK));
      let yy = y - dl.length * 14 + 2;
      det.forEach((l, k) => text(l, M, yy - k * 12, 8.5, false, INK2));
      text(it.time, colH, y0, 9.5, false, INK, "right");
      text(it.priceLabel, colP, y0, 10.5, true, INK, "right");
      y = yy - det.length * 12 - 8; line(M, y + 2, W - M, y + 2); y -= 14;
    }
    for (const ex of c.extras) {
      const dl = wrap(ex.desc, 10, false, colH - M - 70);
      ensure(14 * dl.length + 14);
      dl.forEach((l, k) => text(l, M, y - k * 14, 10, false, INK));
      text(ex.priceLabel, colP, y, 10.5, true, INK, "right");
      y -= dl.length * 14 + 2; line(M, y + 4, W - M, y + 4); y -= 14;
    }
    // Totali
    ensure(90); y -= 6;
    text("Totale", colP - 110, y, 11, true, INK, "right"); text(c.totalLabel, colP, y, 16, true, INK, "right"); y -= 20;
    text("Acconto per partire (" + q.depositPct + "%)", colP - 110, y, 9.5, false, INK2, "right"); text(c.depLabel, colP, y, 10.5, true, INK, "right"); y -= 16;
    text("Saldo al ritiro", colP - 110, y, 9.5, false, INK2, "right"); text(c.balLabel, colP, y, 10.5, true, INK, "right"); y -= 26;
    if (q.days) { ensure(20); text("Pronto in: " + q.days, M, y, 9.5, false, INK); y -= 18; }
    if (q.notes) { const nl = wrap(q.notes, 9.5, false, W - 2 * M); ensure(nl.length * 13 + 8); nl.forEach((l) => { text(l, M, y, 9.5, false, INK); y -= 13; }); y -= 8; }
    // Regole
    const rules = ["1. Ogni lavoro parte solo dopo la tua conferma via email.", "2. Per iniziare chiedo un acconto minimo del 20%.", "3. Progettazione, finiture e spedizioni sono escluse e si concordano a parte.", "4. Se il pezzo non è conforme, lo rifaccio gratis."];
    ensure(112);
    const bh = 26 + rules.length * 14 + 10;
    rect(M, y - bh + 12, W - 2 * M, bh, "#E6EFF9");
    text("LE QUATTRO REGOLE", M + 16, y - 6, 8, true, PIA); let ry = y - 24;
    rules.forEach((r) => { text(r, M + 16, ry, 9.5, false, INK); ry -= 14; });
    y = y - bh - 8;
    ensure(20); text("Per confermare rispondi a questa email con \"confermo\".", M, y, 9.5, false, INK2);
    footer(pages.length + 1); pages.push(s);

    // Assemblaggio
    const objs = []; const add = (o) => { objs.push(o); return objs.length; };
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
    objs.forEach((o, i) => { offs.push(out.length); out += (i + 1) + " 0 obj\n" + o + "\nendobj\n"; });
    const xref = out.length;
    out += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
    out += "trailer\n<< /Size " + (objs.length + 1) + " /Root " + catalog + " 0 R /Info << /Title (" + enc("Preventivo " + q.num + " - ZRNSTUDIO") + ") /Producer (ZRNSTUDIO Preventivi) >> >>\nstartxref\n" + xref + "\n%%EOF";
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }
  window.ZPDF = { build };
})();
