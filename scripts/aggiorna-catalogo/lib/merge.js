// Unione intelligente del catalogo: aggiunge, segna i prodotti spariti, non tocca le voci manuali
import { slug, normKey, materialId, colorId, colorKey } from "./ids.js";

export const SUSPICIOUS_DROP = 0.5;   // se i colori trovati calano di più del 50%: dati sospetti, non sovrascrivo

const liveAutoColors = (brand) => brand.materials.filter((m) => m.source !== "manual").reduce((n, m) => n + m.colors.filter((c) => c.source !== "manual" && !c.discontinued).length, 0);

export function mergeBrand(catalog, adapter, materials, now) {
  const log = { added: [], discontinued: [], revived: [], updated: 0, problem: null };
  let brand = catalog.brands.find((b) => b.id === adapter.id);
  if (brand && brand.source === "manual") { log.problem = null; log.skipped = "marca inserita a mano: non la tocco"; return log; }
  const total = materials.reduce((n, m) => n + m.colors.length, 0);
  if (!total) { log.problem = "L'adattatore non ha trovato nessun prodotto."; return log; }
  if (brand) {
    const before = liveAutoColors(brand);
    if (before >= 10 && total < before * (1 - SUSPICIOUS_DROP)) { log.problem = `Trovati solo ${total} colori contro ${before} dell'ultima volta (calo oltre il ${SUSPICIOUS_DROP * 100}%).`; return log; }
  } else {
    brand = { id: adapter.id, name: adapter.name, website: adapter.website, source: "auto", lastSync: null, popularity: adapter.popularity || 50, materials: [] };
    catalog.brands.push(brand);
  }
  const seenMat = new Set();
  for (const sm of materials) {
    const mid = materialId(brand.id, sm.name);
    let mat = brand.materials.find((m) => m.id === mid) || brand.materials.find((m) => normKey(m.name) === normKey(sm.name));
    if (mat && mat.source === "manual") { seenMat.add(mat.id); continue; }
    if (!mat) {
      mat = { id: mid, name: sm.name, type: sm.type, weightG: sm.weightG || null, url: sm.url || null, discontinued: false, source: "auto", colors: [] };
      brand.materials.push(mat);
    } else if (!mat.userEdited) {
      mat.name = sm.name; mat.type = sm.type || mat.type; if (sm.weightG) mat.weightG = sm.weightG; if (sm.url) mat.url = sm.url;
    }
    if (mat.discontinued) { mat.discontinued = false; delete mat.discontinuedAt; }
    seenMat.add(mat.id);
    const seenCol = new Set();
    for (const sc of sm.colors) {
      let col = mat.colors.find((c) => sc.sku && c.sku && slug(c.sku) === slug(sc.sku)) || mat.colors.find((c) => colorKey(c.name) === colorKey(sc.name));
      if (!col) {
        let id = colorId(mat.id, sc); if (mat.colors.some((c) => c.id === id)) id = colorId(mat.id, { name: sc.name + " " + (sc.sku || "") });
        col = { id, name: sc.name, sku: sc.sku || null, hex: sc.hex || null, hexSource: sc.hexSource || (sc.hex ? "approx" : null), finish: sc.finish || "glossy",
          imageUrl: sc.imageUrl || null, url: sc.url || null, discontinued: false, verified: true, source: "auto", addedAt: now };
        if (sc.hexes && sc.hexes.length > 1) col.hexes = sc.hexes;
        mat.colors.push(col); log.added.push(`${brand.name} ${mat.name}: ${sc.name}`);
      } else if (col.source !== "manual" && !col.userEdited) {
        const rank = { official: 3, swatch: 2, approx: 1, manual: 4 };
        if (sc.hex && (rank[sc.hexSource] || 0) >= (rank[col.hexSource] || 0)) { col.hex = sc.hex; col.hexSource = sc.hexSource; }
        if (sc.hexes && sc.hexes.length > 1) col.hexes = sc.hexes;
        if (sc.sku) col.sku = sc.sku; if (sc.imageUrl) col.imageUrl = sc.imageUrl; if (sc.url) col.url = sc.url;
        if (sc.finish && sc.finish !== "glossy") col.finish = sc.finish;
        col.verified = true; log.updated++;
      }
      if (col.discontinued) { col.discontinued = false; delete col.discontinuedAt; log.revived.push(`${brand.name} ${mat.name}: ${col.name}`); }
      seenCol.add(col.id);
    }
    for (const c of mat.colors) if (!seenCol.has(c.id) && c.source !== "manual" && !c.discontinued) { c.discontinued = true; c.discontinuedAt = now; log.discontinued.push(`${brand.name} ${mat.name}: ${c.name}`); }
  }
  for (const m of brand.materials) if (!seenMat.has(m.id) && m.source !== "manual" && !m.discontinued) {
    m.discontinued = true; m.discontinuedAt = now;
    for (const c of m.colors) if (c.source !== "manual" && !c.discontinued) { c.discontinued = true; c.discontinuedAt = now; log.discontinued.push(`${brand.name} ${m.name}: ${c.name}`); }
  }
  brand.lastSync = now; brand.syncSource = adapter.source;
  if (!brand.userEdited) { brand.name = adapter.name; brand.website = adapter.website; }
  return log;
}
