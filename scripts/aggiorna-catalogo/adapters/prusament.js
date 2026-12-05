/* Prusament
   METODO (verificato il 5/12/2026 dal browser): il negozio prusa3d.com carica i colori solo nel browser,
   quindi uso il sito del marchio, prusament.com (WordPress). La pagina /materials/ elenca le linee;
   ogni pagina /materials/<linea>/ mostra i colori come schede con <strong class="title">Nome</strong>
   e la foto della bobina (da cui, se c'è sharp, ricavo il colore medio). */
import { typeFor } from "../lib/ids.js";
import { finishFor } from "../lib/finish.js";
import { approxHex, hexFromImage } from "../lib/color.js";
const BASE = "https://prusament.com";
const decode = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&#8211;|&#8212;/g, "-").replace(/&#0?39;|&#8217;/g, "'").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
export function parseMaterialPage(html) {
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const line = h1 ? decode(h1[1]).replace(/^Prusament\s+/i, "").trim() : null;
  const colors = [];
  const re = /<img[^>]+src="([^"]+)"[^>]*>(?:(?!<img)[\s\S]){0,400}?<strong class="title">([\s\S]*?)<\/strong>/g;
  for (const m of html.matchAll(re)) {
    const name = decode(m[2]).replace(/^Prusament\s+\S+\s+/i, (x) => (line && x.toLowerCase().includes(line.toLowerCase().split(" ")[0]) ? "" : x)).trim();
    if (name && !colors.some((c) => c.name === name)) colors.push({ name, imageUrl: m[1] });
  }
  return { line, colors };
}
export default {
  id: "prusament", name: "Prusament", website: "https://www.prusa3d.com", popularity: 4, enabled: true,
  method: "sito del marchio", source: "prusament.com/materials (pagine delle linee)",
  async fetch({ http, knownHex }) {
    const idx = await http.text(`${BASE}/materials/`);
    const links = Array.from(new Set(Array.from(idx.matchAll(/href="(https:\/\/prusament\.com\/materials\/[a-z0-9-]+\/)"/g)).map((m) => m[1])));
    const out = []; const deadline = Date.now() + 180000;
    for (const url of links.slice(0, 40)) {
      let html; try { html = await http.text(url); } catch { continue; }
      const { line, colors } = parseMaterialPage(html);
      if (!line || !colors.length) continue;
      const mat = { name: line, type: typeFor(line), weightG: /pc|pei|pa11|pp\b/i.test(line) ? 800 : 1000, url, colors: [] };
      for (const c of colors) {
        const kn = knownHex ? knownHex(line, c.name) : null;
        let hex = kn ? kn.hex : null, src = kn ? kn.hexSource : null;
        if (!hex && Date.now() < deadline) { hex = await hexFromImage(c.imageUrl, http); if (hex) src = "swatch"; }
        if (!hex) { hex = approxHex(c.name); src = hex ? "approx" : null; }
        mat.colors.push({ name: c.name, sku: null, hex, hexSource: src, finish: finishFor(c.name, line), imageUrl: c.imageUrl, url });
      }
      out.push(mat);
    }
    return out;
  },
};
