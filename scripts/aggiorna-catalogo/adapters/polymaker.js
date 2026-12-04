/* Polymaker (comprende la linea Panchroma)
   METODO (verificato il 4/12/2026): negozio Shopify shop.polymaker.com → /products.json
   (us.polymaker.com reindirizza qui). robots.txt permette /products.json.
   Esempi verificati: "Polymaker™ PETG Transparent", "Polymaker™ G-Flex PETG", "Polymaker™ TPU95 Matte". */
import { shopifyAdapter } from "./_shopify-base.js";
export default shopifyAdapter({
  id: "polymaker", name: "Polymaker", website: "https://shop.polymaker.com", store: "https://shop.polymaker.com", popularity: 3, enabled: true,
  exclude: /bundle packs|bundle|starter pack/i,
  isFilament: (p) => /polymaker|panchroma|fiberon|polylite|polyterra/i.test(p.title) && !/dryer|spool|sample/i.test(p.title),
  lineFrom: (p) => String(p.title).replace(/[™®]/g, "").replace(/^Polymaker\s*/i, "").replace(/\s*Filament.*$/i, "").trim() || null,
  cleanColor: (c) => c.replace(/^\s*1[.,]75\s*mm\s*\/?\s*/i, "").trim(),
});
