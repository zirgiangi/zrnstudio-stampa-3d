/* Das Filament
   METODO (verificato il 5/12/2026 dal browser): dasfilament.de è WooCommerce; la Store API pubblica
   /wp-json/wc/store/v1/products elenca ~370 prodotti semplici, uno per colore, con nome
   "PLA Filament – 1,75 mm – Super Pink – 1 kg" e spesso l'attributo HEX_Code con il colore ufficiale.
   Tengo solo le bobine 1,75 mm: esclusi refill, campioni, 2,85 mm e buoni regalo. */
import { wooProducts } from "../lib/woo.js";
import { typeFor } from "../lib/ids.js";
import { finishFor } from "../lib/finish.js";
import { approxHex } from "../lib/color.js";
const BASE = "https://dasfilament.de";
const decode = (s) => String(s || "").replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "–").replace(/&amp;/g, "&").replace(/&#0?39;|&#8217;/g, "'").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
export function splitName(name) {
  const parts = decode(name).split(/\s+–\s+/);
  if (parts.length < 3) return null;
  if (!/1[.,]75\s*mm/i.test(parts[1])) return null;
  const line = parts[0].replace(/\bFilament\b/ig, "").replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
  const color = parts[2].trim();
  const weight = parts[3] && /(\d+(?:[.,]\d+)?)\s*(kg|g)/i.exec(parts[3]);
  const grams = weight ? Math.round(parseFloat(weight[1].replace(",", ".")) * (weight[2].toLowerCase() === "kg" ? 1000 : 1)) : null;
  return line && color ? { line, color, grams } : null;
}
export default {
  id: "das-filament", name: "Das Filament", website: BASE, popularity: 21, enabled: true,
  method: "woocommerce", source: "dasfilament.de Store API (WooCommerce, hex ufficiale quando c'è)",
  async fetch({ http }) {
    const products = await wooProducts(http, BASE);
    const byLine = new Map();
    for (const p of products) {
      const n = decode(p.name);
      if (/sample|refill|muster|gutschein|adapter|masterspool|farbpl|set\b|2[.,]85/i.test(n)) continue;
      const sp = splitName(n); if (!sp) continue;
      const key = sp.line.toUpperCase();
      if (!byLine.has(key)) byLine.set(key, { name: sp.line, type: typeFor(sp.line), weightG: sp.grams, url: p.permalink, colors: [] });
      const mat = byLine.get(key);
      if (mat.colors.some((c) => c.name.toLowerCase() === sp.color.toLowerCase())) continue;
      const hexAttr = (p.attributes || []).find((a) => /hex/i.test(a.name));
      const term = hexAttr && hexAttr.terms && hexAttr.terms[0] ? decode(hexAttr.terms[0].name) : "";
      const off = /#?([0-9a-f]{6})\b/i.exec(term);
      const hex = off ? "#" + off[1].toUpperCase() : approxHex(sp.color);
      mat.colors.push({ name: sp.color, sku: p.sku || null, hex, hexSource: off ? "official" : hex ? "approx" : null, finish: finishFor(sp.color, sp.line),
        imageUrl: p.images && p.images[0] ? p.images[0].src : null, url: p.permalink });
    }
    return Array.from(byLine.values()).filter((m) => m.colors.length);
  },
};
