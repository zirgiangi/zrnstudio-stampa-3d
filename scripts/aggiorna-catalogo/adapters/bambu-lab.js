/* Bambu Lab
   METODO (verificato il 4/12/2026): file ufficiale dei colori pubblicato da Bambu Lab nel repository
   di Bambu Studio → resources/profiles/BBL/filament/filaments_color_codes.json
   Contiene per ogni colore: linea (fila_type), nome in più lingue, codice prodotto e hex ufficiale.
   È la fonte più affidabile: niente scraping dello store.
   Le pagine prodotto vengono cercate (se possibile) nel negozio Shopify europeo. */
import { typeFor, normKey } from "../lib/ids.js";

const SOURCE_URL = "https://raw.githubusercontent.com/bambulab/BambuStudio/master/resources/profiles/BBL/filament/filaments_color_codes.json";
const STORE = "https://eu.store.bambulab.com";
const DISPLAY = { "PLA-CF": "PLA CF", "PETG-CF": "PETG CF", "ASA-CF": "ASA CF", "PA6-CF": "PA6 CF", "PA6-GF": "PA6 GF", "PAHT-CF": "PAHT CF", "PPA-CF": "PPA CF", "PET-CF": "PET CF", "PPS-CF": "PPS CF", "ABS-GF": "ABS GF" };
const FINISH_BY_LINE = {
  "PLA Matte": "matte", "PLA Silk": "silk", "PLA Silk+": "silk", "PLA Marble": "marble", "PLA Sparkle": "sparkle", "PLA Aero": "matte",
  "PLA Glow": "glow", "PLA Dynamic": "color-change", "PLA Galaxy": "galaxy", "PLA Wood": "wood", "PLA Metal": "metal", "PLA Translucent": "translucent",
  "PETG Matte": "matte", "PETG Translucent": "translucent", "ASA": "matte", "ASA Aero": "matte",
};
const ONE_KG = /^(PLA Basic|PLA Matte|PLA Silk\+?|PLA Tough\+?|PLA-CF|PETG HF|PETG Basic|PETG Matte|PETG Translucent|PETG-CF|ABS|ASA|PLA Lite|PLA Translucent|PLA Pure|PLA Marble|PLA Sparkle|PLA Metal|PLA Galaxy|PLA Glow)$/;
const SKIP = /^Support for|^PVA$/i;   // materiali di supporto: non sono filamenti da vetrina

export default {
  id: "bambu-lab", name: "Bambu Lab", website: "https://bambulab.com", popularity: 1, enabled: true,
  method: "official-json", source: "github.com/bambulab/BambuStudio · filaments_color_codes.json (colori e hex ufficiali)",
  async fetch({ http }) {
    const data = await http.json(SOURCE_URL);
    const list = Array.isArray(data) ? data : data.data || data.filaments || Object.values(data).find(Array.isArray) || [];
    // pagine dello store (facoltativo: se non risponde, i materiali restano senza link)
    let products = [];
    try { const d = await http.json(`${STORE}/products.json?limit=250`); products = d.products || []; } catch { /* niente link */ }
    const byLine = new Map();
    for (const e of list) {
      const line = String(e.fila_type || "").trim(); if (!line || SKIP.test(line)) continue;
      const names = e.fila_color_name || {}; const name = (names.en || names.it || Object.values(names)[0] || "").trim(); if (!name) continue;
      const raw = (e.fila_color || []).map((h) => String(h).replace(/^#/, "").toUpperCase());
      const alpha = raw[0] && raw[0].length === 8 ? raw[0].slice(6) : "FF";
      const hexes = raw.map((h) => "#" + h.slice(0, 6));
      const ctype = String(e.fila_color_type || "");
      let finish = FINISH_BY_LINE[line] || (/-CF$|-GF$/.test(line) ? "cf" : "glossy");
      if (ctype.includes("渐变")) finish = "gradient"; else if (ctype.includes("多拼") || hexes.length > 1 && !ctype.includes("单")) finish = "dual";
      if (alpha === "00") finish = "transparent"; else if (alpha !== "FF" && finish === "glossy") finish = "translucent";
      const disp = DISPLAY[line] || line;
      if (!byLine.has(disp)) {
        const p = products.find((x) => normKey(x.title).includes(normKey(disp)) || normKey(x.title).includes(normKey(line)));
        byLine.set(disp, { name: disp, type: typeFor(disp), weightG: ONE_KG.test(line) ? 1000 : null, url: p ? `${STORE}/products/${p.handle}` : null, colors: [] });
      }
      byLine.get(disp).colors.push({ name, sku: String(e.fila_color_code || "") || null, hex: hexes[0] || null, hexes: hexes.length > 1 ? hexes : undefined, hexSource: "official", finish, imageUrl: null, url: byLine.get(disp).url });
    }
    return Array.from(byLine.values());
  },
};
