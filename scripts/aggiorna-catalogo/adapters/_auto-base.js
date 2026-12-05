// Adattatore "prova tu": prima Shopify (/products.json o sitemap), poi WooCommerce (Store API).
// Serve per le marche di cui non conosco con certezza il negozio: usa il primo metodo che risponde.
import { shopifyAdapter } from "./_shopify-base.js";
import { wooProducts, wooToMaterials } from "../lib/woo.js";
import { cleanTitle } from "../lib/shopify.js";
const MAT = /\b(pla|petg|pet|abs|asa|tpu|tpe|nylon|pa|pa6|pa11|pa12|pc|pvb|pp|hips|pva|pctg|cpe|copa|flex)\b/i;
export function autoAdapter(cfg) {
  const shop = shopifyAdapter(cfg);
  const words = cfg.brandWords || [cfg.name];
  return {
    ...shop, method: "auto", source: `${cfg.store.replace(/^https?:\/\//, "")} (Shopify o WooCommerce)`,
    async fetch(ctx) {
      let firstErr = null;
      try { const m = await shop.fetch(ctx); if (m.length) return m; } catch (e) { firstErr = e; }
      try {
        const products = await wooProducts(ctx.http, cfg.store);
        const mats = wooToMaterials(products, {
          isFilament: (p, name) => (cfg.isFilamentName ? cfg.isFilamentName(name) : MAT.test(name)) && !/sample|muster|probe|bundle|set\b|pack|refill|2[.,]85/i.test(name),
          lineFrom: (name) => (cfg.lineFromName ? cfg.lineFromName(name) : cleanTitle(name, words)) || null,
        });
        if (mats.length) return mats;
      } catch (e) { firstErr = firstErr || e; }
      if (firstErr) throw firstErr;
      return [];
    },
  };
}
