/* Creality
   METODO (5/12/2026): store.creality.com è Shopify ma /products.json risponde 404. Il lettore Shopify
   passa allora alla sitemap dei prodotti (/sitemap.xml → sitemap_products_…) e legge ogni /products/<handle>.js,
   pubblico. Le linee sono "Hyper PLA", "Hyper PETG", "Soleyin Ultra PLA", "CR-PLA"… */
import { shopifyAdapter } from "./_shopify-base.js";
import { cleanTitle } from "../lib/shopify.js";
export default shopifyAdapter({
  id: "creality", name: "Creality", website: "https://www.creality.com", store: "https://store.creality.com", popularity: 8, enabled: true,
  exclude: /\b\d+\s*-?\s*packs?\b|bundle|combo|\b(?:5|10|20)\s*kg\b|sample|tiered/i,
  isFilament: (p) => /filament/i.test(`${p.product_type} ${p.title}`) && !/printer|dryer|cfs|box/i.test(p.title),
  lineFrom: (p) => cleanTitle(p.title, ["Creality"]) || null,
});
