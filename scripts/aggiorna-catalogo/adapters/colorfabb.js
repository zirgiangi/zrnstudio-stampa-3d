/* ColorFabb
   METODO (5/12/2026): colorfabb.com è un negozio Magento 2. Le pagine dei prodotti con più colori hanno
   "jsonSwatchConfig" (nome colore + campione). I prodotti venduti colore per colore (senza scelta del colore)
   vengono saltati: non si può separare con certezza linea e colore dal solo titolo. */
import { magentoMaterials } from "../lib/magento.js";
const BASE = "https://colorfabb.com";
const NOT = /^(customer|checkout|cart|catalogsearch|contact|about|blog|faq|filaments|stores|privacy|terms|shipping|returns|wishlist|sales|newsletter|search|brands|news|downloads|support|cms|media|static|careers|resellers|distributors|login|account)$/;
export default {
  id: "colorfabb", name: "ColorFabb", website: BASE, popularity: 14, enabled: true,
  method: "magento", source: "colorfabb.com pagine prodotto (Magento)",
  async fetch({ http }) {
    const list = [`${BASE}/filaments`];
    for (let p = 2; p <= 6; p++) list.push(`${BASE}/filaments?p=${p}`);
    return magentoMaterials(http, {
      base: BASE, listPages: list,
      productUrl: new RegExp("^https://colorfabb\\.com/(?!(?:" + NOT.source.slice(2, -2) + ")(?:/|$))[a-z0-9-]+$"),
      lineFrom: (title) => title.replace(/\bcolorfabb\b/ig, "").replace(/\s+/g, " ").trim() || null,
      weightG: 750, maxProducts: 120,
    });
  },
};
