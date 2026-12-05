/* Das Filament
   METODO (5/12/2026): dasfilament.de è WordPress + WooCommerce (plugin Germanized). La Store API pubblica
   /wp-json/wc/store/v1/products elenca i prodotti con l'attributo "Farbe" (colore). Solo bobine 1,75 mm:
   esclusi refill, campioni, XXL e 2,85 mm. */
import { wooProducts, wooToMaterials } from "../lib/woo.js";
const BASE = "https://www.dasfilament.de";
export default {
  id: "das-filament", name: "Das Filament", website: BASE, popularity: 21, enabled: true,
  method: "woocommerce", source: "dasfilament.de Store API (WooCommerce)",
  async fetch({ http }) {
    const products = await wooProducts(http, BASE);
    return wooToMaterials(products, {
      isFilament: (p, name) => /\b(pla|petg|abs|asa|tpu|tpe|pc|pa|hips|pva|pctg)\b/i.test(name) && !/refill|sample|muster|probe|xxl|2[.,]85|set\b|paket/i.test(name),
      lineFrom: (name) => name.replace(/\bdas\s*filament\b/ig, "").replace(/\b1[.,]75\s*mm\b|\bspule\b|\bfilament\b|\b\d+(?:[.,]\d+)?\s*(kg|g)\b/ig, " ").replace(/[–—|,-]+/g, " ").replace(/\s+/g, " ").trim() || null,
      colorAttr: /farbe|colou?r/i,
    });
  },
};
