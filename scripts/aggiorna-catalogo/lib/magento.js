// Lettore per i negozi Magento 2 (eSUN, ColorFabb): nelle pagine prodotto c'è "jsonSwatchConfig",
// con il nome di ogni colore e il suo campione (hex ufficiale oppure immagine).
import { finishFor } from "./finish.js";
import { typeFor } from "./ids.js";

// Estrae l'oggetto JSON che segue una chiave ("jsonSwatchConfig": {...}) contando le parentesi
export function jsonAfter(html, key) {
  const i = html.indexOf(`"${key}"`); if (i < 0) return null;
  const s = html.indexOf("{", i); if (s < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let j = s; j < html.length; j++) {
    const ch = html[j];
    if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true; else if (ch === "{") depth++; else if (ch === "}") { depth--; if (!depth) { try { return JSON.parse(html.slice(s, j + 1)); } catch { return null; } } }
  }
  return null;
}
const decode = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const nice = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()) : s);

/** Colori di una pagina prodotto Magento: [{name, hex, imageUrl}] */
export function magentoColors(html) {
  const sw = jsonAfter(html, "jsonSwatchConfig");
  const sp = jsonAfter(html, "spConfig") || jsonAfter(html, "jsonConfig");
  let attrId = null;
  if (sp && sp.attributes) {
    const attrs = Object.values(sp.attributes);
    const c = attrs.find((a) => /colou?r|farbe|kleur/i.test(`${a.code} ${a.label}`)) || (attrs.length === 1 ? attrs[0] : null);
    if (c) attrId = String(c.id);
  }
  const out = [];
  if (sw) {
    const ids = attrId && sw[attrId] ? [attrId] : Object.keys(sw).filter((k) => /^\d+$/.test(k));
    for (const id of ids.slice(0, attrId ? 1 : 1)) {
      for (const [, o] of Object.entries(sw[id] || {})) {
        if (!o || typeof o !== "object" || !o.label) continue;
        const hex = o.type === "1" && /^#[0-9a-f]{3,8}$/i.test(o.value || "") ? o.value.slice(0, 7).toUpperCase() : null;
        const img = o.type === "2" && o.value ? String(o.value) : null;
        out.push({ name: nice(decode(o.label)), hex, imageUrl: img });
      }
    }
  }
  if (!out.length && sp && attrId && sp.attributes[attrId]) for (const o of sp.attributes[attrId].options || []) out.push({ name: nice(decode(o.label)), hex: null, imageUrl: null });
  return out;
}
export function magentoTitle(html) {
  const h1 = /<h1[^>]*page-title[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  if (h1) return decode(h1[1]);
  const og = /<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i.exec(html);
  return og ? decode(og[1]) : null;
}

/**
 * cfg: { base, listPages:[url], productUrl: RegExp, lineFrom(title,url) → nome linea | null, maxProducts }
 */
export async function magentoMaterials(http, cfg) {
  const urls = new Set();
  for (const lp of cfg.listPages || []) {
    try {
      const html = await http.text(lp);
      for (const m of html.matchAll(/href="([^"#?]+)"/g)) {
        const u = m[1].startsWith("http") ? m[1] : cfg.base + m[1];
        if (u.startsWith(cfg.base) && cfg.productUrl.test(u)) urls.add(u);
      }
    } catch { /* pagina elenco non letta */ }
  }
  if (cfg.sitemap) {
    try {
      const xml = await http.text(cfg.sitemap);
      for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) if (cfg.productUrl.test(m[1])) urls.add(m[1]);
    } catch { /* sitemap non letta */ }
  }
  const byLine = new Map();
  for (const url of Array.from(urls).slice(0, cfg.maxProducts || 150)) {
    let html; try { html = await http.text(url); } catch { continue; }
    const title = magentoTitle(html); if (!title) continue;
    const line = cfg.lineFrom(title, url); if (!line) continue;
    const colors = magentoColors(html); if (!colors.length) continue;
    const key = line.toUpperCase();
    if (!byLine.has(key)) byLine.set(key, { name: line, type: typeFor(line), weightG: cfg.weightG || 1000, url, colors: [] });
    const mat = byLine.get(key);
    for (const c of colors) {
      if (mat.colors.some((x) => x.name.toLowerCase() === c.name.toLowerCase())) continue;
      mat.colors.push({ name: c.name, sku: null, hex: c.hex, hexSource: c.hex ? "official" : null, finish: finishFor(c.name, line), imageUrl: c.imageUrl, url });
    }
  }
  return Array.from(byLine.values()).filter((m) => m.colors.length);
}
