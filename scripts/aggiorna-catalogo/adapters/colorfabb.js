/* ColorFabb
   METODO (verificato il 5/12/2026 dal browser): colorfabb.com vende ogni colore come prodotto a sé
   ("VARIOSHORE TPU 75A JET BLACK", "rPETG Burnt Amber"). Leggo l'elenco /filaments pagina per pagina
   (12 prodotti a pagina, ~550 in tutto) e separo linea e colore alla prima parola che indica un colore.
   Esclusi value pack, campioni e i colori RAL senza nome della linea. Hex indicativo dal nome. */
import { typeFor } from "../lib/ids.js";
import { finishFor } from "../lib/finish.js";
import { approxHex } from "../lib/color.js";
const BASE = "https://colorfabb.com";
const COLORWORDS = new Set(("black white grey gray silver gold red orange yellow green blue purple pink brown beige cyan magenta navy olive teal ivory copper bronze " +
  "violet lavender mint lime tan cream khaki turquoise aqua coral peach burgundy natural clear transparent translucent jet light dark deep moon burnt pastel signal " +
  "traffic sky ocean forest sand stone concrete anthracite amber ruby sapphire emerald graphite charcoal chalk snow pearl champagne crimson scarlet cherry " +
  "lemon apple mango salmon rose dusty warm cool bright neon fluo fluorescent glow off pure cobalt royal electric army military khaki terracotta brick wine " +
  "plum lilac mauve aubergine petrol jade mustard ochre caramel chocolate coffee espresso mocha hazelnut walnut nordic arctic polar ice smoke smokey").split(" "));
const decode = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const nice = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s/-])(\w)/g, (m, a, b) => a + b.toUpperCase()) : s);
export function splitLineColor(name) {
  const t = name.split(" ");
  const i = t.findIndex((w, k) => k > 0 && COLORWORDS.has(w.toLowerCase().replace(/[^a-z]/g, "")));
  if (i <= 0) return null;
  const line = t.slice(0, i).join(" "), color = t.slice(i).join(" ");
  return { line: line.replace(/\bPla\b/g, "PLA"), color: nice(color) };
}
export default {
  id: "colorfabb", name: "ColorFabb", website: BASE, popularity: 14, enabled: true,
  method: "elenco prodotti", source: "colorfabb.com/filaments (un prodotto per colore)",
  async fetch({ http, knownHex }) {
    const byLine = new Map();
    for (let p = 1; p <= 70; p++) {
      const html = await http.text(`${BASE}/filaments${p > 1 ? `?p=${p}` : ""}`);
      const items = Array.from(html.matchAll(/<a\b([^>]*\bproduct-item-link\b[^>]*)>([\s\S]*?)<\/a>/g))
        .map((m) => ({ url: (/href="([^"]+)"/.exec(m[1]) || [])[1], name: decode(m[2]) })).filter((x) => x.url && x.name);
      if (!items.length) break;
      for (const it of items) {
        if (/value pack|sample|bundle|\bkit\b|gift|\bpack\b|\bRAL\b/i.test(it.name)) continue;
        const sp = splitLineColor(it.name); if (!sp) continue;
        const key = sp.line.toUpperCase();
        if (!byLine.has(key)) byLine.set(key, { name: sp.line, type: typeFor(sp.line), weightG: 750, url: it.url, colors: [] });
        const mat = byLine.get(key);
        if (mat.colors.some((c) => c.name.toLowerCase() === sp.color.toLowerCase())) continue;
        const kn = knownHex ? knownHex(sp.line, sp.color) : null;
        const hex = kn ? kn.hex : approxHex(sp.color);
        mat.colors.push({ name: sp.color, sku: null, hex, hexSource: kn ? kn.hexSource : hex ? "approx" : null, finish: finishFor(sp.color, sp.line), imageUrl: null, url: it.url });
      }
      if (items.length < 12) break;
    }
    return Array.from(byLine.values()).filter((m) => m.colors.length);
  },
};
