/* Marche con adattatore preparato ma SPENTO (enabled: false): non sono riuscito a verificarne
   il metodo il 4/12/2026. Per accenderne una:
   1. apri <sito>/products.json nel browser: se vedi un elenco di prodotti in JSON è uno Shopify;
   2. metti enabled: true qui sotto e lancia "Aggiorna catalogo ora";
   3. se l'aggiornamento apre una issue, leggi l'errore e correggi lineFrom/isFilament.
   Le marche non Shopify (es. ColorFabb, Fiberlogy, Extrudr, 3DJake, Das Filament) servono di un
   adattatore dedicato come quello di Prusament: copialo e adattalo. */
import { shopifyAdapter } from "./_shopify-base.js";
const off = (id, name, store, popularity, extra = {}) => shopifyAdapter({ id, name, website: store, store, popularity, enabled: false, ...extra });
export default [
  off("overture", "Overture", "https://overture3d.com", 9),
  off("eryone", "Eryone", "https://eryone3d.com", 10),
  off("kingroon", "Kingroon", "https://kingroon.com", 11),
  off("anycubic", "Anycubic", "https://store.anycubic.com", 12),
  off("jayo", "Jayo", "https://jayo3d.com", 13),
  off("spectrum", "Spectrum", "https://shop.spectrumfilaments.com", 18),
  off("formfutura", "Formfutura", "https://formfutura.com", 19),
];
