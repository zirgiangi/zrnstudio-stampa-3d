// ID stabili: devono restare identici a quelli usati dall'app (admin/app.js) e dal catalogo iniziale
export const slug = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
// "PLA-CF" = "PLA CF" = "pla cf"
export const normKey = (s) => String(s || "").toUpperCase().replace(/[-_/]/g, " ").replace(/\s+/g, " ").trim();
export const materialId = (brandId, name) => `${brandId}/${slug(normKey(name))}`;
export const colorId = (matId, { sku, name }) => `${matId}/${sku ? slug(sku) : slug(name)}`;
// Nome colore confrontabile ("Matte Black" ≠ "Black", ma "BLACK " = "Black")
export const colorKey = (name) => String(name || "").toLowerCase().replace(/[™®]/g, "").replace(/\s+/g, " ").trim();
// Tipo per i filtri del sito
export function typeFor(name) {
  const u = normKey(name);
  const map = [["PLA CF", "PLA CF"], ["PETG CF", "PETG CF"], ["ASA CF", "ASA CF"], ["PLA PLUS", "PLA+"], ["PLA+", "PLA+"], ["PLA PRO", "PLA+"],
    ["PLA", "PLA"], ["PETG", "PETG"], ["ABS", "ABS"], ["ASA", "ASA"], ["TPU", "TPU"], ["TPE", "TPU"], ["PA", "PA"], ["NYLON", "PA"], ["PC", "PC"]];
  for (const [pre, t] of map) if (u === pre || u.startsWith(pre + " ") || u.includes(" " + pre + " ") || u.endsWith(" " + pre)) return t;
  return u.split(" ")[0] || "PLA";
}
