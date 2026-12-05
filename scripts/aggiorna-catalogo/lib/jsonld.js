// Lettore dei dati strutturati schema.org (JSON-LD) delle pagine prodotto: "ProductGroup" con "hasVariant",
// dove ogni variante ha "color" (e spesso "size", "sku", "image"). Funziona su molti negozi diversi.
import { typeFor } from "./ids.js";
import { finishFor } from "./finish.js";
import { approxHex } from "./color.js";
const nice = (s) => (s === s.toLowerCase() || s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s/-])(\w)/g, (m, a, b) => a + b.toUpperCase()) : s);
export function ldBlocks(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try { const j = JSON.parse(m[1]); out.push(...[].concat(j["@graph"] || j).flat()); } catch { /* blocco non valido */ }
  }
  return out;
}
/** {name, colors:[{name, image, sku}]} dal primo ProductGroup (o Product con varianti) della pagina */
export function ldProductColors(html, { skipVariant = /2[.,]85|3[.,]0\s*mm|sample/i } = {}) {
  const blocks = ldBlocks(html);
  const g = blocks.find((b) => b && b["@type"] === "ProductGroup") || blocks.find((b) => b && b["@type"] === "Product" && b.hasVariant);
  if (!g) return null;
  const colors = [];
  for (const v of [].concat(g.hasVariant || [])) {
    if (!v || !v.color) continue;
    if (skipVariant && skipVariant.test(`${v.name || ""} ${v.size || ""}`)) continue;
    const name = nice(String(v.color).trim());
    if (!colors.some((c) => c.name.toLowerCase() === name.toLowerCase())) colors.push({ name, image: [].concat(v.image || [])[0] || null, sku: v.sku || null });
  }
  return { name: g.name, colors };
}
export async function ldMaterials(http, urls, { lineFrom = (n) => n, weightG = null, knownHex } = {}) {
  const out = [];
  for (const url of urls) {
    let html; try { html = await http.text(url); } catch { continue; }
    const r = ldProductColors(html); if (!r || !r.name || !r.colors.length) continue;
    const line = lineFrom(r.name, url); if (!line) continue;
    const mat = { name: line, type: typeFor(line), weightG, url, colors: [] };
    for (const c of r.colors) {
      if (/\+|random|mixed|cmyk/i.test(c.name)) continue;
      const kn = knownHex ? knownHex(line, c.name) : null;
      const hex = kn ? kn.hex : approxHex(c.name);
      mat.colors.push({ name: c.name, sku: c.sku, hex, hexSource: kn ? kn.hexSource : hex ? "approx" : null, finish: finishFor(c.name, line), imageUrl: c.image, url });
    }
    if (mat.colors.length) out.push(mat);
  }
  return out;
}
