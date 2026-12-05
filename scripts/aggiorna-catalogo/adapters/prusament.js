/* Prusament (Prusa Research)
   METODO (verificato il 4/12/2026): il sito prusa3d.com NON è Shopify. Si usa la sitemap pubblica
   (https://www.prusa3d.com/sitemapindex.xml) per trovare le pagine /product/prusament-…, e da ogni pagina
   si leggono nome (og:title) e immagine (og:image). Linea e colore si ricavano dall'indirizzo,
   es. /product/prusament-petg-matte-black-1kg-nfc/ → linea "PETG", colore "Matte Black".
   robots.txt: le pagine prodotto sono permesse. Pausa di 1,5 s tra le pagine. */
import { approxHex, hexFromImage } from "../lib/color.js";
import { finishFor } from "../lib/finish.js";
import { typeFor } from "../lib/ids.js";

const LINES = [ // dal più specifico al più generico: [prefisso nell'indirizzo, nome linea]
  ["pla-blend", "PLA Blend"], ["premium-pla", "Premium PLA"], ["rpla", "rPLA"], ["pla-colormix", "PLA ColorMix"], ["pla", "PLA"],
  ["petg-tungsten-75", "PETG Tungsten 75%"], ["petg-carbon-fiber", "PETG Carbon Fiber"], ["petg-v0", "PETG V0"], ["petg", "PETG"],
  ["asa", "ASA"], ["pc-blend-carbon-fiber", "PC Blend Carbon Fiber"], ["pc-blend", "PC Blend"], ["pvb", "PVB"],
  ["pa11-carbon-fiber", "PA11 Carbon Fiber"], ["pa-nylon", "PA Nylon"], ["pp", "PP"], ["tpu-95a", "TPU 95A"], ["woodfill", "Woodfill"],
];
const title = (s) => s.split("-").map((w) => (w.length <= 3 && /\d/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");

export default {
  id: "prusament", name: "Prusament", website: "https://www.prusa3d.com", popularity: 4, enabled: true,
  method: "sitemap+html", source: "prusa3d.com sitemap + pagine prodotto",
  async fetch({ http, knownHex }) {
    const index = await http.text("https://www.prusa3d.com/sitemapindex.xml");
    let maps = Array.from(index.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]).filter((u) => !/image/i.test(u));
    const prod = maps.filter((u) => /product/i.test(u)); if (prod.length) maps = prod;   // se nessuna si chiama "product", le leggo tutte
    const urls = new Set();
    for (const sm of maps.slice(0, 25)) {
      const xml = await http.text(sm);
      for (const m of xml.matchAll(/<loc>(https:\/\/www\.prusa3d\.com\/(?:[a-z]{2}\/)?product\/prusament-[^<]+?)<\/loc>/g)) if (!/\/(?:[a-z]{2})\/product\//.test(m[1])) urls.add(m[1]);
    }
    const byLine = new Map();
    for (const url of Array.from(urls).slice(0, 600)) {
      const m = /\/product\/prusament-(.+?)\/?$/.exec(url); if (!m) continue;
      const rest = m[1].replace(/-nfc$/, "").replace(/-\d+(?:-\d+)?(?:kg|g)$/, "");
      const wMatch = /-(\d+(?:-\d+)?)(kg|g)(?:-nfc)?\/?$/.exec(m[1]);
      const weightG = wMatch ? Math.round(parseFloat(wMatch[1].replace("-", ".")) * (wMatch[2] === "kg" ? 1000 : 1)) : null;
      if (/sample|multi-pack|bundle|pellet|refill|set-|-set|kit/.test(rest)) continue;
      const line = LINES.find(([p]) => rest === p || rest.startsWith(p + "-")); if (!line) continue;
      const colorSlug = rest.slice(line[0].length + 1); if (!colorSlug) continue;
      const colorName = title(colorSlug);
      if (!byLine.has(line[1])) byLine.set(line[1], { name: line[1], type: typeFor(line[1]), weightG, url: "https://www.prusa3d.com/category/prusament/", colors: [] });
      const mat = byLine.get(line[1]);
      if (mat.colors.some((c) => c.name.toLowerCase() === colorName.toLowerCase())) continue;
      const known = knownHex(line[1], colorName);
      let hex = known ? known.hex : null, hexSource = known ? known.hexSource : null, imageUrl = null;
      if (!known) {
        try {
          const html = await http.text(url);
          const og = /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i.exec(html) || /<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i.exec(html);
          imageUrl = og ? og[1] : null;
          hex = imageUrl ? await hexFromImage(imageUrl, http) : null; hexSource = hex ? "swatch" : null;
        } catch { /* pagina non letta */ }
        if (!hex) { hex = approxHex(colorName); hexSource = hex ? "approx" : null; }
      }
      mat.colors.push({ name: colorName, sku: null, hex, hexSource, finish: finishFor(colorName, line[1]), imageUrl, url });
    }
    return Array.from(byLine.values());
  },
};
