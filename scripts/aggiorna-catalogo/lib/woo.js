// Lettore per i negozi WooCommerce: la "Store API" (/wp-json/wc/store/v1/products) è pubblica
// e per ogni prodotto variabile elenca gli attributi, tra cui il colore.
import { finishFor } from "./finish.js";
import { typeFor } from "./ids.js";
const decode = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&#8211;|&#8212;/g, "-").replace(/&#0?39;|&#8217;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

export async function wooProducts(http, base, { maxPages = 20, perPage = 100 } = {}) {
  // perPage: null → niente "per_page" nell'indirizzo (alcuni robots.txt lo vietano): pagine da 10
  const all = []; const size = perPage || 10;
  for (let page = 1; page <= maxPages; page++) {
    const list = await http.json(`${base}/wp-json/wc/store/v1/products?${perPage ? `per_page=${perPage}&` : ""}page=${page}`);
    if (!Array.isArray(list) || !list.length) break;
    all.push(...list);
    if (list.length < size) break;
  }
  return all;
}
/** cfg: { isFilament(p), lineFrom(name,p), colorAttr: RegExp } */
export function wooToMaterials(products, cfg) {
  const byLine = new Map();
  const colorAttr = cfg.colorAttr || /colou?r|farbe|kolor|barva|colore|couleur/i;
  for (const p of products) {
    const name = decode(p.name);
    if (cfg.isFilament && !cfg.isFilament(p, name)) continue;
    const line = cfg.lineFrom(name, p); if (!line) continue;
    const attr = (p.attributes || []).find((a) => colorAttr.test(`${a.name} ${a.taxonomy || ""}`));
    let colors = [];
    if (attr && Array.isArray(p.variations) && p.variations.length) {
      // colori davvero in vendita: quelli delle varianti (gli attributi globali possono elencare tutti i colori del negozio)
      const bySlug = new Map((attr.terms || []).map((t) => [t.slug, decode(t.name)]));
      for (const v of p.variations) {
        const a = (v.attributes || []).find((x) => x.name === attr.name || colorAttr.test(x.name));
        if (a && a.value) colors.push(bySlug.get(a.value) || decode(a.value.replace(/-/g, " ")));
      }
    } else if (attr) colors = (attr.terms || []).map((t) => decode(t.name));
    if (cfg.cleanColor) colors = colors.map((c) => cfg.cleanColor(c, p)).filter(Boolean);
    colors = Array.from(new Set(colors));
    if (!colors.length && cfg.colorFromName) { const c = cfg.colorFromName(name, p); if (c) colors = [c]; }
    if (!colors.length) continue;
    const key = line.toUpperCase();
    if (!byLine.has(key)) byLine.set(key, { name: line, type: typeFor(line), weightG: null, url: p.permalink, colors: [] });
    const mat = byLine.get(key);
    const img = p.images && p.images[0] ? p.images[0].src : null;
    for (const c of colors) {
      if (mat.colors.some((x) => x.name.toLowerCase() === c.toLowerCase())) continue;
      mat.colors.push({ name: c, sku: null, hex: null, hexSource: null, finish: finishFor(c, line), imageUrl: colors.length === 1 ? img : null, url: p.permalink });
    }
  }
  return Array.from(byLine.values()).filter((m) => m.colors.length);
}
