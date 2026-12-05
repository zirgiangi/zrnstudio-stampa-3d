/* Geeetech
   METODO (verificato il 4/12/2026): il sito www.geeetech.com è un negozio Shopify → /products.json.
   I filamenti singoli hanno l'opzione "Color" (es. PLA: Black, White, Grey, Blue, …, Bone White, Warm White).
   Aggiornato il 5/12/2026: quasi tutti i filamenti sono venduti in confezioni da più rotoli; i colori delle
   confezioni sono gli stessi dei singoli, quindi le leggo anch'io (la linea è la parte del titolo prima di "3D Printer"). */
import { shopifyAdapter } from "./_shopify-base.js";
import { cleanTitle } from "../lib/shopify.js";
export default shopifyAdapter({
  id: "geeetech", name: "Geeetech", website: "https://www.geeetech.com", store: "https://www.geeetech.com", popularity: 7, enabled: true,
  allowBundles: true, exclude: /christmas|special bundle|dryer/i,
  isFilament: (p) => /filament/i.test(p.title),
  lineFrom: (p) => p.title.replace(/^\s*GEEETECH\s+/i, "").split(/\s+3D\s*Printer|\s+Filament/i)[0].replace(/\s+/g, " ").trim() || null,
  cleanColor: (c) => c.replace(/\b\w/g, (m) => m.toUpperCase()),
});
