// Prova senza rete: dati finti al posto dei siti, catalogo copiato in una cartella temporanea
import { copyFile, readFile, mkdtemp } from "node:fs/promises";
import os from "node:os"; import path from "node:path"; import assert from "node:assert/strict";
const tmp = await mkdtemp(path.join(os.tmpdir(), "cat-"));
process.env.CATALOG_PATH = path.join(tmp, "catalogo.json");
process.env.CHANGELOG_PATH = path.join(tmp, "changelog.json");
process.env.SCRAPED_PATH = path.join(tmp, "scraped.json");
process.env.COMMIT_MSG_PATH = path.join(tmp, "msg.txt");
const here = path.dirname(new URL(import.meta.url).pathname);
await copyFile(path.join(here, "../../../admin/catalogo.json"), process.env.CATALOG_PATH);
await copyFile(path.join(here, "../../../admin/catalogo-changelog.json"), process.env.CHANGELOG_PATH);
const { fetchAll, mergeAll } = await import("../index.js");

// Bambu: tutto il catalogo attuale, meno "PLA Basic Black" (sparito) e più "Nuovo Verde" (nuovo)
const cur = JSON.parse(await readFile(process.env.CATALOG_PATH, "utf8")).brands.find((b) => b.id === "bambu-lab");
const back = { "PLA CF": "PLA-CF", "PETG CF": "PETG-CF", "ASA CF": "ASA-CF" };
const fullBambu = cur.materials.flatMap((m) => m.colors.filter((c) => !(m.name === "PLA Basic" && c.name === "Black")).map((c) => ({
  fila_color_code: c.sku, fila_type: back[m.name] || m.name, fila_color_type: c.hexes ? "渐变色" : "单色", fila_color_name: { en: c.name },
  fila_color: (c.hexes || [c.hex]).map((h) => h + (c.finish === "transparent" ? "00" : "FF")) })));
const bambuJson = { data: fullBambu.concat([
  { fila_color_code: "10300", fila_type: "PLA Basic", fila_color_type: "单色", fila_color_name: { en: "Orange" }, fila_color: ["#FF6A13FF"] },
  { fila_color_code: "10999", fila_type: "PLA Basic", fila_color_type: "单色", fila_color_name: { en: "Nuovo Verde" }, fila_color: ["#11AA33FF"] },
  { fila_color_code: "10900", fila_type: "PLA Basic", fila_color_type: "渐变色", fila_color_name: { en: "Arctic Whisper" }, fila_color: ["#9CDBD9FF", "#FFFFFFFF"] },
  { fila_color_code: "32101", fila_type: "PETG Translucent", fila_color_type: "单色", fila_color_name: { en: "Clear" }, fila_color: ["#00000000"] },
  { fila_color_code: "14601", fila_type: "PLA-CF", fila_color_type: "单色", fila_color_name: { en: "Royal Blue" }, fila_color: ["#2842ADFF"] },
  { fila_color_code: "99999", fila_type: "Support for PLA", fila_color_type: "单色", fila_color_name: { en: "White" }, fila_color: ["#FFFFFFFF"] },
].filter((e) => !fullBambu.some((x) => x.fila_color_code === e.fila_color_code))) };
const shop = (title, ptype, colors, opts = ["Color"]) => ({ title, handle: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"), product_type: ptype, tags: [], options: opts.map((name) => ({ name })),
  images: [], variants: colors.map((c, i) => ({ id: i + 1, title: c, option1: c, sku: "SKU-" + c.replace(/\s/g, ""), grams: 1200 })) });
const fixtures = (url) => {
  if (url.includes("filaments_color_codes")) return bambuJson;
  if (url.includes("eu.store.bambulab.com")) return { products: [{ title: "PLA Basic Filament", handle: "pla-basic-filament" }] };
  if (url.startsWith("https://www.geeetech.com/products.json")) return url.includes("page=1") ? { products: [
    shop("GEEETECH PLA Filament 1.75mm 1kg", "Filament", ["Black", "White", "Silk Gold"]),
    shop("GEEETECH PLA 3D Printer Filament 1.75mm, 1kg Spool,50 Rolls Bundle【The MOQ is 50 rolls.】", "Filament", ["Black"]),
    shop("GEEETECH 3D Printer A10", "Printer", ["Default Title"]) ] } : { products: [] };
  if (url.startsWith("https://us.elegoo.com/products.json")) return { products: [] };   // zero prodotti → sospetto
  throw new Error("HTTP 403 per " + url);
};
const http = { json: async (u) => fixtures(u), text: async (u) => fixtures(u), buffer: async () => { throw new Error("no img"); } };
const scraped = await fetchAll({ http, only: ["bambu-lab", "geeetech", "elegoo", "creality"] });
assert.equal(scraped.brands["bambu-lab"].ok, true);
assert.equal(scraped.brands.creality.ok, false);
const bm = scraped.brands["bambu-lab"].materials;
assert.ok(bm.find((m) => m.name === "PLA CF"), "PLA-CF → PLA CF");
assert.ok(!bm.find((m) => /Support/.test(m.name)), "supporti esclusi");
assert.equal(bm.find((m) => m.name === "PETG Translucent").colors.find((c) => c.name === "Clear").finish, "transparent");
assert.equal(bm.find((m) => m.name === "PLA Basic").colors.find((c) => c.name === "Arctic Whisper").finish, "gradient");
const gm = scraped.brands.geeetech.materials;
console.log("geeetech:", JSON.stringify(gm.map((m) => [m.name, m.colors.map((c) => c.name + ":" + c.finish + ":" + c.hex)])));
assert.ok(!gm.some((m) => /MOQ|Rolls/.test(m.name)), "bundle esclusi");

const before = JSON.parse(await readFile(process.env.CATALOG_PATH, "utf8"));
const r = await mergeAll({ scraped, now: "2026-12-07T06:00:00Z" });
const after = JSON.parse(await readFile(process.env.CATALOG_PATH, "utf8"));
const bb = after.brands.find((b) => b.id === "bambu-lab");
const basic = bb.materials.find((m) => m.id === "bambu-lab/pla-basic");
assert.ok(basic.colors.find((c) => c.name === "Nuovo Verde" && c.source === "auto"), "colore nuovo aggiunto");
assert.equal(basic.colors.find((c) => c.name === "Orange").discontinued, false);
assert.equal(basic.colors.find((c) => c.name === "Black").discontinued, true, "spariti = fuori produzione");
assert.equal(bb.materials.find((m) => m.id === "bambu-lab/pla-cf").colors.find((c) => c.sku === "14601").id, "bambu-lab/pla-cf/14601", "ID stabile");
// Elegoo: zero prodotti → non tocco nulla, problema segnalato
assert.deepEqual(after.brands.find((b) => b.id === "elegoo"), before.brands.find((b) => b.id === "elegoo"));
assert.ok(r.problems.find((p) => p.adapter === "elegoo") && r.problems.find((p) => p.adapter === "creality"));
// Geeetech: calo sospetto (da 34 a 3 colori) → dati lasciati com'erano
assert.ok(r.problems.find((p) => p.adapter === "geeetech"), "calo sospetto segnalato");
assert.deepEqual(after.brands.find((b) => b.id === "geeetech"), before.brands.find((b) => b.id === "geeetech"));
// voci manuali intoccabili
const cat2 = JSON.parse(await readFile(process.env.CATALOG_PATH, "utf8"));
console.log("commit:", (await readFile(process.env.COMMIT_MSG_PATH, "utf8")).trim());
console.log("problemi:", r.problems.map((p) => p.brand + " → " + p.detail.split("\n")[0]).join(" | "));
// secondo giro identico: nessuna modifica
const { writeFile } = await import("node:fs/promises");
await writeFile(process.env.COMMIT_MSG_PATH, "");
const r2 = await mergeAll({ scraped, now: "2026-12-14T06:00:00Z" });
assert.equal(r2.added.length, 0); assert.equal(r2.gone.length, 0);
// manuale: aggiungo un colore manuale e controllo che sopravviva
basic.colors.push({ id: "bambu-lab/pla-basic/mio", name: "Mio colore", source: "manual", hex: "#123456", discontinued: false });
await writeFile(process.env.CATALOG_PATH, JSON.stringify(after));
await mergeAll({ scraped, now: "2026-12-21T06:00:00Z" });
const after3 = JSON.parse(await readFile(process.env.CATALOG_PATH, "utf8"));
const mine = after3.brands.find((b) => b.id === "bambu-lab").materials.find((m) => m.id === "bambu-lab/pla-basic").colors.find((c) => c.id === "bambu-lab/pla-basic/mio");
assert.ok(mine && !mine.discontinued, "colore manuale intatto");
console.log("TUTTI I TEST PASSATI ✓");
