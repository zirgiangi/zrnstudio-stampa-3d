/* Elegoo
   METODO (verificato il 4/12/2026): negozio Shopify us.elegoo.com → /products.json, filtro product_type "3D Filaments".
   Esempi verificati: "PA612-CF", "PA6-CF" (opzione Color). */
import { shopifyAdapter } from "./_shopify-base.js";
import { cleanTitle } from "../lib/shopify.js";
export default shopifyAdapter({
  id: "elegoo", name: "Elegoo", website: "https://us.elegoo.com", store: "https://us.elegoo.com", popularity: 5, enabled: true,
  isFilament: (p) => /3d filaments?/i.test(p.product_type || ""),
  exclude: /\b\d+\s*-?\s*packs?\b|bundle|combo|\b(?:5|10|20)\s*kg\b|\bkg\s*deal|sample|mystery/i,
  lineFrom: (p) => cleanTitle(p.title, ["ELEGOO", "Elegoo"]) || null,
});
