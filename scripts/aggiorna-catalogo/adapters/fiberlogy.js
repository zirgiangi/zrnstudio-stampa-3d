/* Fiberlogy
   METODO (verificato il 5/12/2026 dal browser): fiberlogy.com è WooCommerce; la Store API pubblica
   /wp-json/wc/store/v1/products restituisce i prodotti in 3 lingue: tengo solo quelli in inglese (/en/).
   I colori sono nelle varianti (attributo "Kolor"), con nomi tecnici tipo "PCTG_CF10-BLACK" → "Black".
   robots.txt vieta i parametri "per_page": leggo le pagine da 10 senza quel parametro.
   Esclusi refill, set, outlet. */
import { wooProducts, wooToMaterials } from "../lib/woo.js";
const BASE = "https://fiberlogy.com";
const nice = (s) => s.toLowerCase().replace(/(^|[\s/-])(\w)/g, (m, a, b) => a + b.toUpperCase());
export default {
  id: "fiberlogy", name: "Fiberlogy", website: BASE, popularity: 15, enabled: true,
  method: "woocommerce", source: "fiberlogy.com Store API (WooCommerce)",
  async fetch({ http }) {
    const products = await wooProducts(http, BASE, { maxPages: 120, perPage: null });   // robots.txt vieta "per_page"
    return wooToMaterials(products, {
      isFilament: (p, name) => /\/en\//.test(p.permalink || "") && /filament/i.test(name) && !/refill|set\b|outlet|sample|cmyk/i.test(name),
      lineFrom: (name) => name.replace(/\bfilament\b/ig, "").replace(/\bfiberlogy\b/ig, "").replace(/,.*$/, "").replace(/\s+/g, " ").trim() || null,
      colorAttr: /kolor|colou?r/i,
      cleanColor: (c) => { const t = c.includes("-") ? c.split("-").slice(1).join(" ") : c; return t ? nice(t.replace(/_/g, " ").trim()) : null; },
    });
  },
};
