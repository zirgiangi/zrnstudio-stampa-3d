/* Creality
   METODO (verificato il 5/12/2026 dal browser): store.creality.com è un negozio "headless" (Next.js sopra Shopify):
   /products.json e /products/<handle>.js rispondono 404. Leggo la sitemap /sitemap_products.xml, tengo i filamenti
   e da ogni pagina prendo il nome (dati strutturati "Product") e i colori, che stanno nei dati della pagina come
   "selectedOptions":[{"name":"Color","value":"Red"}]. Hex indicativo dal nome del colore. */
import { cleanTitle } from "../lib/shopify.js";
import { typeFor } from "../lib/ids.js";
import { finishFor } from "../lib/finish.js";
import { approxHex } from "../lib/color.js";
const BASE = "https://store.creality.com";
export function crealityPage(html) {
  const plain = html.replace(/\\\\"/g, '"').replace(/\\"/g, '"');
  let name = null;
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { const p = [].concat(JSON.parse(m[1])).flat().find((x) => x && x["@type"] === "Product"); if (p && p.name) { name = p.name; break; } } catch { /* non JSON */ }
  }
  if (!name) { const og = /<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i.exec(html); if (og) name = og[1]; }
  const colors = [];
  for (const m of plain.matchAll(/"selectedOptions":\[([^\]]*)\]/g)) {
    const c = /"name":"(?:Colou?r|Color Name|颜色|Options|Style)[^"]*","value":"([^"]+)"/i.exec(m[1]);
    if (c && !colors.includes(c[1].trim())) colors.push(c[1].trim());
  }
  return { name, colors };
}
export default {
  id: "creality", name: "Creality", website: "https://www.creality.com", popularity: 8, enabled: true,
  method: "pagine prodotto", source: "store.creality.com sitemap + pagine prodotto",
  async fetch({ http, knownHex }) {
    const xml = await http.text(`${BASE}/sitemap_products.xml`);
    const urls = Array.from(new Set(Array.from(xml.matchAll(/<loc>([^<]+\/products\/[^<]+)<\/loc>/g)).map((m) => m[1])))
      .filter((u) => /(^|[-/])(pla|petg|abs|asa|tpu|pa6|pa12|pa|pc|pet|ppa|nylon|filament)([-/]|$)/i.test(u.split("/products/")[1] || "") && !/printer|dryer|plate|platform|board|kit|nozzle|hotend|value-pack|\d+kg-|bundle|combo|sample|detector|box|cfs|holder|rack|glue|resin|laser|lens|filter|pack|cutter|\/live-|mega/i.test(u));
    const byLine = new Map();
    for (const url of urls.slice(0, 200)) {
      let html; try { html = await http.text(url); } catch { continue; }
      const { name, colors } = crealityPage(html);
      if (!name || !colors.length) continue;
      const line = cleanTitle(name, ["Creality", "CREALITY"]); if (!line) continue;
      const key = line.toUpperCase();
      if (!byLine.has(key)) byLine.set(key, { name: line, type: typeFor(line), weightG: 1000, url, colors: [] });
      const mat = byLine.get(key);
      for (const c of colors) {
        if (/\+|random|mixed|\d+\s*colou?rs/i.test(c) || mat.colors.some((x) => x.name.toLowerCase() === c.toLowerCase())) continue;
        const kn = knownHex ? knownHex(line, c) : null;
        const hex = kn ? kn.hex : approxHex(c);
        mat.colors.push({ name: c, sku: null, hex, hexSource: kn ? kn.hexSource : hex ? "approx" : null, finish: finishFor(c, line), imageUrl: null, url });
      }
    }
    return Array.from(byLine.values()).filter((m) => m.colors.length);
  },
};
