/* eSUN
   METODO (verificato il 4/12/2026): negozio Shopify ufficiale esun3dstore.com → /products.json
   robots.txt: "Allow: /". Nota: il mio strumento di verifica è stato bloccato dal sito; i server di
   GitHub di solito no. Se fallisce, si apre una issue e restano i dati di prima.
   Colori ufficiali controllati anche su esun3d.com (pagine PLA+ e PLA Basic). */
import { shopifyAdapter } from "./_shopify-base.js";
import { cleanTitle } from "../lib/shopify.js";
export default shopifyAdapter({
  id: "esun", name: "eSUN", website: "https://www.esun3d.com", store: "https://esun3dstore.com", popularity: 2, enabled: true,
  lineFrom: (p) => {
    let t = cleanTitle(p.title, ["eSUN"]);
    t = t.replace(/\bPLA\s*PRO\b/i, "PLA+").replace(/\bPLA\s*Plus\b/i, "PLA+").replace(/\bePLA\b/i, "ePLA");
    return t.split(" ").slice(0, 3).join(" ") || null;
  },
});
