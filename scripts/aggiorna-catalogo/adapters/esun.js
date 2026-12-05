/* eSUN
   METODO (verificato il 5/12/2026 dal browser): il vecchio negozio esun3dstore.com ora porta a www.esun3d.com,
   che è un negozio Magento 2. Ogni pagina prodotto (…-product) contiene "jsonSwatchConfig" con i nomi dei colori
   e il loro hex ufficiale. Le pagine si trovano nelle pagine di categoria dei filamenti.
   robots.txt: "Allow: /" (Content-Signal: search=yes, ai-train=no, use=reference): qui si legge solo per un catalogo personale. */
import { magentoMaterials } from "../lib/magento.js";
const BASE = "https://www.esun3d.com";
const TOK = { pla: "PLA", petg: "PETG", abs: "ABS", asa: "ASA", tpu: "TPU", pa: "PA", pc: "PC", hs: "HS", hf: "HF", cf: "CF", lw: "LW", peba: "PEBA", epla: "ePLA", epetg: "ePETG", eabs: "eABS", eplahs: "ePLA-HS", eabshs: "eABS-HS", st: "ST" };
export function lineFromSlug(slug) {
  let s = slug.replace(/-product(?:-r)?\/?$/, "");
  if (/resin|ebox|dryer|refil|meshy|eresin|s\d{3}|w\d{3}|pm\d{3}|dm\d{3}|ph\d{3}/.test(s)) return null;
  const parts = s.split("-").filter(Boolean);
  let name = parts.map((w) => TOK[w] || (w === "pro" ? "+" : w.charAt(0).toUpperCase() + w.slice(1))).join(" ").replace(/\s\+/g, "+");
  name = name.replace(/^PLA Basic$/, "PLA Basic");
  return name || null;
}
export default {
  id: "esun", name: "eSUN", website: "https://www.esun3d.com", popularity: 2, enabled: true,
  method: "magento", source: "esun3d.com pagine prodotto (Magento, colori e hex ufficiali)",
  async fetch({ http }) {
    return magentoMaterials(http, {
      base: BASE,
      listPages: [`${BASE}/filaments`, `${BASE}/filaments/general-filament`, `${BASE}/filaments/general-filament/basic-series`, `${BASE}/filaments/general-filament/plus-series`,
        `${BASE}/filaments/general-filament/high-speed-series`, `${BASE}/filaments/special-filament`, `${BASE}/filaments/engineering-filament`, `${BASE}/`],
      sitemap: `${BASE}/media/sitemap/sitemap.xml`,
      productUrl: /^https:\/\/www\.esun3d\.com\/[a-z0-9-]+-product(?:-r)?\/?$/,
      lineFrom: (title, url) => lineFromSlug(url.split("/").filter(Boolean).pop()),
      maxProducts: 120,
    });
  },
};
