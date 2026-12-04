// Lettore generico per i negozi Shopify: /products.json è pubblico e paginato (250 prodotti per pagina)
import { finishFor } from "./finish.js";
import { typeFor, colorKey } from "./ids.js";

const COLOR_OPT = /^(colou?re?s?|farbe|couleur|color name|colour name)$/i;
const DIAM_OPT = /diamet|diametro|size|dimension/i;
const WEIGHT_OPT = /weight|peso|gewicht|net|spool/i;

export async function shopifyProducts(http, base, { maxPages = 30 } = {}) {
  const all = [];
  for (let page = 1; page <= maxPages; page++) {
    const d = await http.json(`${base}/products.json?limit=250&page=${page}`);
    const list = (d && d.products) || [];
    all.push(...list);
    if (list.length < 250) break;
  }
  return all;
}
const gramsOf = (txt) => { const m = /(\d+(?:[.,]\d+)?)\s*(kg|g)\b/i.exec(txt || ""); if (!m) return null; const n = parseFloat(m[1].replace(",", ".")); return Math.round(m[2].toLowerCase() === "kg" ? n * 1000 : n); };

/**
 * Converte i prodotti Shopify in linee di materiale con i loro colori.
 * opts.isFilament(product) → true/false
 * opts.lineFrom(product)   → nome della linea come lo vogliamo ("PLA Matte", "PETG HF"…) oppure null per scartarlo
 * opts.cleanColor(name)    → nome del colore ripulito (facoltativo)
 */
export function shopifyToMaterials(products, base, opts) {
  const byLine = new Map();
  for (const p of products) {
    if (!opts.isFilament(p)) continue;
    const line = opts.lineFrom(p); if (!line) continue;
    const options = (p.options || []).map((o) => o.name);
    let ci = options.findIndex((n) => COLOR_OPT.test(n.trim()));
    if (ci < 0 && options.length === 1 && !DIAM_OPT.test(options[0]) && !WEIGHT_OPT.test(options[0])) ci = 0;   // unica opzione = colore
    const di = options.findIndex((n) => DIAM_OPT.test(n));
    const wi = options.findIndex((n) => WEIGHT_OPT.test(n));
    const key = line.toUpperCase();
    if (!byLine.has(key)) byLine.set(key, { name: line, type: opts.typeFor ? opts.typeFor(line) : typeFor(line), weightG: null, url: `${base}/products/${p.handle}`, colors: new Map() });
    const mat = byLine.get(key);
    const images = new Map((p.images || []).map((im) => [im.id, im.src]));
    for (const v of p.variants || []) {
      const opt = (i) => (i >= 0 ? v["option" + (i + 1)] : null);
      const diam = opt(di); if (diam && /2[.,]85|3[.,]0?0?\s*mm/i.test(diam)) continue;   // solo 1,75 mm
      let colorName = ci >= 0 ? opt(ci) : (p.variants.length === 1 ? (opts.colorFromTitle ? opts.colorFromTitle(p) : null) : v.title);
      if (!colorName || /default title/i.test(colorName)) colorName = opts.colorFromTitle ? opts.colorFromTitle(p) : null;
      if (!colorName) continue;
      colorName = (opts.cleanColor ? opts.cleanColor(colorName, p) : colorName).replace(/\s+/g, " ").trim();
      if (!colorName) continue;
      const w = gramsOf(opt(wi)) || (v.grams > 150 && v.grams < 6000 ? null : null) || gramsOf(p.title);
      if (w && !mat.weightG) mat.weightG = w;
      const k = colorKey(colorName);
      if (mat.colors.has(k)) continue;
      const img = (v.featured_image && v.featured_image.src) || images.get(v.image_id) || null;
      mat.colors.set(k, {
        name: colorName, sku: v.sku || null, hex: null, hexSource: null,
        finish: finishFor(colorName, line), imageUrl: img, url: `${base}/products/${p.handle}?variant=${v.id}`,
      });
    }
  }
  return Array.from(byLine.values()).map((m) => ({ ...m, colors: Array.from(m.colors.values()) })).filter((m) => m.colors.length);
}
/* Ripulisce il titolo di un prodotto per ricavare il nome della linea */
export function cleanTitle(title, brandWords = []) {
  let t = String(title || "").replace(/[™®]/g, "");
  brandWords.forEach((w) => { t = t.replace(new RegExp("\\b" + w + "\\b", "ig"), " "); });
  t = t.replace(/\b3d\s*printer\b|\b3d\s*printing\b|\bfilaments?\b|\b1[.,]75\s*mm\b|\b2[.,]85\s*mm\b|\b\d+(?:[.,]\d+)?\s*(kg|g)\b|\bspool\b|\broll\b|\brefill\b|\bfor\b.*$/ig, " ");
  t = t.replace(/[,|()\[\]–—-]+/g, " ").replace(/\s+/g, " ").trim();
  return t;
}
