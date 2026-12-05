/* Marche minori (aggiornate il 5/12/2026).
   - Overture, Eryone, Kingroon, Anycubic, Jayo: negozi Shopify verificati (/products.json pubblico).
   - Spectrum, Formfutura, Fiberlogy, Extrudr, Filamentum: negozio non verificabile da qui → "auto":
     prova Shopify e poi WooCommerce; se nessuno risponde si apre una issue e restano i dati di prima.
   - 3DJake: è un rivenditore enorme (niceshops) senza API pubblica → spento. */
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
  autoAdapter({ id: "fiberlogy", name: "Fiberlogy", website: "https://fiberlogy.com", store: "https://fiberlogy.com", popularity: 15, enabled: true, brandWords: ["Fiberlogy", "FIBERLOGY"] }),
  autoAdapter({ id: "extrudr", name: "Extrudr", website: "https://www.extrudr.com", store: "https://www.extrudr.com", popularity: 16, enabled: true, brandWords: ["Extrudr", "EXTRUDR"] }),
  autoAdapter({ id: "filamentum", name: "Filamentum", website: "https://filamentum.eu", store: "https://filamentum.eu", popularity: 17, enabled: true, brandWords: ["Filamentum"] }),
  autoAdapter({ id: "spectrum", name: "Spectrum", website: "https://spectrumfilaments.com", store: "https://shop.spectrumfilaments.com", popularity: 18, enabled: true, brandWords: ["Spectrum"] }),
  autoAdapter({ id: "formfutura", name: "Formfutura", website: "https://formfutura.com", store: "https://formfutura.com", popularity: 19, enabled: true, brandWords: ["Formfutura", "FormFutura"] }),
];
