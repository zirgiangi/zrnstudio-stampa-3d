// Fabbrica per gli adattatori dei negozi Shopify (la maggior parte delle marche)
import { shopifyProducts, shopifyToMaterials, cleanTitle } from "../lib/shopify.js";
import { approxHex, hexFromImage } from "../lib/color.js";

export function shopifyAdapter(cfg) {
  return {
    method: "shopify",
    source: `${cfg.store.replace(/^https?:\/\//, "")}/products.json (Shopify)`,
    ...cfg,
    async fetch({ http, knownHex }) {
      const products = await shopifyProducts(http, cfg.store);
      const filament = (p) => {
        const t = `${p.title} ${p.product_type} ${(p.tags || []).join(" ")}`;
        if (cfg.exclude && cfg.exclude.test(t)) return false;
        if (/gift|sample|\bkit\b|random|mystery|resin|nozzle|dryer|hotend|spare/i.test(p.title)) return false;
        if (/printer/i.test(p.title) && !/filament/i.test(p.title)) return false;   // "3D Printer Filament" va tenuto
        if (!cfg.allowBundles && /bundle|pack of|\d+\s*rolls|\d+\s*pcs/i.test(p.title)) return false;   // le confezioni multiple ripetono i colori dei singoli
        return cfg.isFilament ? cfg.isFilament(p) : /filament/i.test(t);
      };
      const mats = shopifyToMaterials(products, cfg.store, {
        isFilament: filament,
        lineFrom: (p) => (cfg.lineFrom ? cfg.lineFrom(p) : cleanTitle(p.title, cfg.brandWords || [cfg.name])) || null,
        cleanColor: cfg.cleanColor,
        colorFromTitle: cfg.colorFromTitle,
      });
      // Hex: colore medio dell'immagine, ma al massimo per 3 minuti a marca (il resto si completa le settimane dopo)
      const imgDeadline = Date.now() + (cfg.imageBudgetMs ?? 180000);
      // Hex: colore medio dell'immagine della variante (solo per i colori nuovi), altrimenti indicativo dal nome
      for (const m of mats) for (const c of m.colors) {
        const known = knownHex(m.name, c.name);
        if (known) { c.hex = known.hex; c.hexSource = known.hexSource; continue; }
        const fromImg = c.imageUrl && Date.now() < imgDeadline ? await hexFromImage(c.imageUrl, http) : null;
        if (fromImg) { c.hex = fromImg; c.hexSource = "swatch"; }
        else { c.hex = approxHex(c.name); c.hexSource = c.hex ? "approx" : null; }
      }
      return mats;
    },
  };
}
