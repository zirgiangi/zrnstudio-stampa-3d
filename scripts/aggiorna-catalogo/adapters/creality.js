/* Creality
   METODO (verificato il 4/12/2026): negozio Shopify store.creality.com (robots.txt permette /products.json).
   Nota: il mio strumento di verifica è stato bloccato dal sito (probabile protezione anti-bot):
   se succede anche dai server di GitHub, si apre una issue e restano i dati di prima. */
import { shopifyAdapter } from "./_shopify-base.js";
import { cleanTitle } from "../lib/shopify.js";
export default shopifyAdapter({
  id: "creality", name: "Creality", website: "https://store.creality.com", store: "https://store.creality.com", popularity: 8, enabled: true,
  isFilament: (p) => /filament/i.test(`${p.product_type} ${p.title}`),
  lineFrom: (p) => cleanTitle(p.title, ["Creality", "CR"]).split(" ").slice(0, 3).join(" ") || null,
});
