/* Geeetech
   METODO (verificato il 4/12/2026): il sito www.geeetech.com è un negozio Shopify → /products.json.
   I filamenti singoli hanno l'opzione "Color" (es. PLA: Black, White, Grey, Blue, …, Bone White, Warm White).
   Esclusi i bundle da 50/100 rotoli. */
import { shopifyAdapter } from "./_shopify-base.js";
import { cleanTitle } from "../lib/shopify.js";
export default shopifyAdapter({
  id: "geeetech", name: "Geeetech", website: "https://www.geeetech.com", store: "https://www.geeetech.com", popularity: 7, enabled: true,
  exclude: /MOQ|rolls bundle|special bundle|christmas|\bbundle\b|\b\d+\s*rolls?\b/i,
  isFilament: (p) => /filament/i.test(p.title),
  lineFrom: (p) => cleanTitle(p.title, ["GEEETECH", "Geeetech"]) || null,
  cleanColor: (c) => c.replace(/\b\w/g, (m) => m.toUpperCase()),
});
