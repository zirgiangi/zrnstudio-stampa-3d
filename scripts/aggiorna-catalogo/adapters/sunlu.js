/* Sunlu
   METODO (verificato il 4/12/2026): negozio Shopify store.sunlu.com → /products.json,
   filtro product_type "3D Printer Filaments" (esclusi gift box e confezioni casuali). */
import { shopifyAdapter } from "./_shopify-base.js";
import { cleanTitle } from "../lib/shopify.js";
export default shopifyAdapter({
  id: "sunlu", name: "Sunlu", website: "https://store.sunlu.com", store: "https://store.sunlu.com", popularity: 6, enabled: true,
  isFilament: (p) => /filament/i.test(p.product_type || "") && !/box|random|protection/i.test(p.title),
  lineFrom: (p) => cleanTitle(p.title, ["SUNLU", "Official"]).split(" ").slice(0, 3).join(" ") || null,
});
