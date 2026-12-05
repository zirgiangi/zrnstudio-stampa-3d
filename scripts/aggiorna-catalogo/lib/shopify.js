// Lettore generico per i negozi Shopify: /products.json è pubblico e paginato (250 prodotti per pagina)
import { finishFor } from "./finish.js";
import { typeFor, colorKey } from "./ids.js";

const COLOR_OPT = /^(colou?re?s?|farbe|couleur|color name|colour name|颜色|颜色分类)$/i;
const DIAM_OPT = /diamet|diametro|size|dimension/i;
const WEIGHT_OPT = /weight|peso|gewicht|net|spool/i;

export async function shopifyProducts(http, base, { maxPages = 30 } = {}) {
  let all = [];
  try {
    for (let page = 1; page <= maxPages; page++) {
      const d = await http.json(`${base}/products.json?limit=250&page=${page}`);
      const list = (d && d.products) || [];
      if (!list.length) break;                        // alcuni negozi ignorano limit=250: vado avanti finché la pagina non è vuota
      const fresh = list.filter((p) => !all.some((x) => x.id === p.id));
      if (!fresh.length) break;                       // stessa pagina ripetuta: fine
      all.push(...fresh);
    }
    if (all.length) return all;
  } catch (e) { if (!/HTTP (401|403|404)/.test(String(e && e.message))) throw e; }
  // /products.json chiuso: leggo la sitemap dei prodotti e ogni /products/<handle>.js (pubblico in tutti i negozi Shopify)
  return shopifyFromSitemap(http, base);
}
async function shopifyFromSitemap(http, base, { maxProducts = 400 } = {}) {
  const idx = await http.text(`${base}/sitemap.xml`);
  const maps = Array.from(idx.matchAll(/<loc>([^<]+sitemap_products[^<]*)<\/loc>/g)).map((m) => m[1].replace(/&amp;/g, "&"));
  const handles = new Set();
  for (const sm of maps.slice(0, 6)) {
    const xml = await http.text(sm);
    for (const m of xml.matchAll(/<loc>[^<]*\/products\/([^<\/?#]+)<\/loc>/g)) handles.add(m[1]);
  }
  const want = Array.from(handles).filter((h) => /pla|petg|abs|asa|tpu|filament|nylon|\bpa\b|pa6|pa12|\bpc\b|silk|matte|hyper|cf/i.test(h) && !/printer|nozzle|hotend|dryer|bundle|kit|resin|plate|bed|enclosure/i.test(h));
  const out = [];
  for (const h of want.slice(0, maxProducts)) {
    try {
      const p = await http.json(`${base}/products/${h}.js`);
      out.push({
        id: p.id, title: p.title, handle: p.handle || h, product_type: p.type || "", tags: p.tags || [],
        options: (p.options || []).map((o) => (typeof o === "string" ? { name: o } : { name: o.name })),
        images: (p.images || []).map((src, i) => ({ id: i, src: String(src).replace(/^\/\//, "https://") })),
        variants: (p.variants || []).map((v) => ({ ...v, featured_image: v.featured_image ? { src: String(v.featured_image.src || "").replace(/^\/\//, "https://") } : null })),
      });
    } catch { /* prodotto non leggibile: salto */ }
  }
  return out;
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
      let colorName = ci >= 0 ? opt(ci) : (opts.colorFromTitle ? opts.colorFromTitle(p) : (p.variants.length === 1 ? null : v.title));
      if (!colorName || /default title/i.test(colorName)) colorName = opts.colorFromTitle ? opts.colorFromTitle(p) : null;
      if (!colorName) continue;
      colorName = (opts.cleanColor ? opts.cleanColor(colorName, p) : colorName).replace(/\s+/g, " ").trim();
      if (!colorName || /\+|\brandom\b|\bmixed?\b|\bassorted\b|\d+\s*colou?rs?\b/i.test(colorName)) continue;   // combinazioni di più colori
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
  brandWords.forEach((w) => { t = t.replace(new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "ig"), " "); });
  t = t.replace(/\(.*?\)|\[.*?\]|【.*?】/g, " ");
  t = t.replace(/±\s*0[.,]\d+\s*mm/ig, " ");
  t = t.replace(/\b3d\s*printer\b|\b3d\s*printing\b|\b3d\b|\bfilaments?\b|\b1[.,]75\s*mm\b|\b2[.,]85\s*mm\b|\b\d+(?:[.,]\d+)?\s*(kg|g)\b|\bspools?\b|\broll\b|\brefill\b|\bofficial\b|\bseries\b|\bnew\b|\bfor\b.*$|\bwith\b.*$/ig, " ");
  t = t.replace(/\s[-–—|,]\s.*$/, " ");               // "PLA Matte - qualcosa" → "PLA Matte"
  t = t.replace(/[,|()\[\]–—]+/g, " ").replace(/\s+/g, " ").trim();
  return t;
}
