/* Marche minori (verificate dal browser il 5/12/2026).
   - Overture, Eryone, Kingroon, Anycubic, Jayo, Fillamentum, Spectrum (negozio USA): Shopify, /products.json pubblico.
   - Fiberlogy, Extrudr, Das Filament, ColorFabb: adattatori a parte.
   - Formfutura (Odoo, elenco costruito nel browser) e 3DJake (rivenditore senza API): spenti. */
import { shopifyAdapter } from "./_shopify-base.js";
import { autoAdapter } from "./_auto-base.js";
import { cleanTitle } from "../lib/shopify.js";
const PACKS = /\b\d+\s*-?\s*packs?\b|\bpack of\b|\bdeals?\b|mix\s*&\s*match|\bbundle|\bcombo\b|\b\d+\s*rolls?\b|\brolls?\s*\/|\*\s*\d+\s*rolls|\bclearance\b|\b(?:5|10|20|50|100)\s*kg\b|\bsample/i;
const MAT = /\b(pla|petg|pet|abs|asa|tpu|tpe|nylon|pa\d*|pc|pvb|pp|hips|pva|pctg|ppa|silk|matte|wood)\b/i;
export default [
  shopifyAdapter({ id: "overture", name: "Overture", website: "https://overture3d.com", store: "https://overture3d.com", popularity: 9, enabled: true,
    exclude: PACKS, isFilament: (p) => /filament/i.test(`${p.title} ${p.product_type}`),
    lineFrom: (p) => cleanTitle(p.title, ["Overture"]) || null }),
  shopifyAdapter({ id: "eryone", name: "Eryone", website: "https://eryone3d.com", store: "https://eryone3d.com", popularity: 10, enabled: true,
    exclude: PACKS, isFilament: (p) => /filament/i.test(p.title) && MAT.test(p.title),
    lineFrom: (p) => cleanTitle(p.title.replace(/^\(.*?\)/, ""), ["Eryone", "ERYONE"]).replace(/\s*-\s*\w+$/, "") || null }),
  shopifyAdapter({ id: "kingroon", name: "Kingroon", website: "https://kingroon.com", store: "https://kingroon.com", popularity: 11, enabled: true,
    exclude: PACKS, isFilament: (p) => MAT.test(p.product_type || "") || (/filament/i.test(p.title) && MAT.test(p.title)),
    lineFrom: (p) => (MAT.test(p.product_type || "") ? p.product_type.trim() : cleanTitle(p.title, ["KINGROON", "Kingroon"])) || null,
    cleanColor: (c) => c.replace(/^\s*(us|eu|uk)\s*[-/]\s*/i, "") }),
  shopifyAdapter({ id: "anycubic", name: "Anycubic", website: "https://www.anycubic.com", store: "https://store.anycubic.com", popularity: 12, enabled: true,
    exclude: PACKS, isFilament: (p) => MAT.test(p.title) && /filament|pla|petg|abs|asa|tpu/i.test(`${p.title} ${p.product_type}`) && !/kobra|printer|photon|resin|ace|dryer/i.test(p.title),
    lineFrom: (p) => cleanTitle(p.title, ["Anycubic", "ANYCUBIC"]) || null }),
  shopifyAdapter({ id: "jayo", name: "Jayo", website: "https://jayo3d.com", store: "https://jayo3d.com", popularity: 13, enabled: true,
    exclude: PACKS, isFilament: (p) => /filament/i.test(p.title),
    lineFrom: (p) => cleanTitle(p.title.replace(/\b1[.,]1\s*kg(?:\/1kg)?\b/i, ""), ["JAYO", "Jayo"]).replace(/\b(cardboard|reusable)\b.*$/i, "").trim() || null }),
  // Fillamentum (con due L: il vecchio "Filamentum" era un errore): negozio Shopify shop.fillamentum.com, un prodotto per colore,
  // titolo tipo  PLA Extrafill "Cobalt Blue" | 1 KG  → linea prima delle virgolette, colore tra le virgolette.
  shopifyAdapter({ id: "filamentum", name: "Fillamentum", website: "https://fillamentum.com", store: "https://shop.fillamentum.com", popularity: 17, enabled: true,
    exclude: PACKS, isFilament: (p) => /filament/i.test(p.product_type || "") && /"[^"]+"/.test(p.title) && !/custom color/i.test(p.title),
    lineFrom: (p) => p.title.split('"')[0].replace(/®|™/g, "").trim() || null,
    colorFromTitle: (p) => (/"([^"]+)"/.exec(p.title) || [])[1] || null }),
  // Spectrum: il negozio europeo è IdoSell (niente API), ma us.spectrumfilaments.com è Shopify con lo stesso catalogo.
  // Un prodotto per colore: "Filament Spectrum PLA Huracan 1.75mm ROYAL BLUE 1kg".
  shopifyAdapter({ id: "spectrum", name: "Spectrum", website: "https://spectrumfilaments.com", store: "https://us.spectrumfilaments.com", popularity: 18, enabled: true,
    exclude: /\b\d+\s*pack\b|5pack|material mix|sample|2[.,]85/i, isFilament: (p) => /1[.,]75\s*mm/i.test(p.title) && /spectrum/i.test(p.title),
    lineFrom: (p) => { const m = /Spectrum\s+(.+?)\s+1[.,]75\s*mm/i.exec(p.title); return m ? m[1].replace(/\bRe-?Fill\b/i, "").replace(/\s+/g, " ").trim() : null; },
    colorFromTitle: (p) => { const m = /1[.,]75\s*mm\s+(.+?)(?:\s+\d+(?:[.,]\d+)?\s*k?g?)?\s*$/i.exec(p.title); return m ? m[1].trim().toLowerCase().replace(/(^|\s)(\w)/g, (x, a, b) => a + b.toUpperCase()) : null; } }),
  // Formfutura: negozio Odoo che costruisce l'elenco nel browser (niente API, niente prodotti nella sitemap) → spento.
  autoAdapter({ id: "formfutura", name: "Formfutura", website: "https://formfutura.com", store: "https://www.formfutura.com", popularity: 19, enabled: false, brandWords: ["Formfutura", "FormFutura"] }),
];
