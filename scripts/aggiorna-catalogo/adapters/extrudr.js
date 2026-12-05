/* Extrudr
   METODO (verificato il 5/12/2026 dal browser): extrudr.com è un negozio headless (Saleor). La pagina
   /en/inlt/collection/filament/ elenca ~34 linee (/en/inlt/products/<linea>/); ogni pagina ha i dati
   strutturati schema.org "ProductGroup" con tutte le varianti e il loro "color". Solo 1,75 mm. */
import { ldMaterials } from "../lib/jsonld.js";
const BASE = "https://extrudr.com";
export default {
  id: "extrudr", name: "Extrudr", website: BASE, popularity: 16, enabled: true,
  method: "dati strutturati", source: "extrudr.com pagine prodotto (schema.org ProductGroup)",
  async fetch({ http, knownHex }) {
    const html = await http.text(`${BASE}/en/inlt/collection/filament/`);
    const urls = Array.from(new Set(Array.from(html.matchAll(/href="(\/en\/inlt\/products\/[a-z0-9-]+\/)"/g)).map((m) => BASE + m[1])))
      .filter((u) => !/cmyk|sample|bundle/i.test(u));
    return ldMaterials(http, urls.slice(0, 60), { knownHex, weightG: 1100, lineFrom: (n) => n.replace(/\bextrudr\b/ig, "").trim() || null });
  },
};
