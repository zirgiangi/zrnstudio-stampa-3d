/* =========================================================
   Aggiornamento automatico del catalogo filamenti
   Uso:  node index.js fetch   → legge i siti delle marche e salva i dati grezzi
         node index.js merge   → unisce i dati in admin/catalogo.json (+ changelog)
   Lo lancia la GitHub Action .github/workflows/aggiorna-catalogo.yml
   ========================================================= */

/* ---------- CONFIGURAZIONE ---------- */
const CONFIG = {
  catalogPath: process.env.CATALOG_PATH || "../../admin/catalogo.json",
  changelogPath: process.env.CHANGELOG_PATH || "../../admin/catalogo-changelog.json",
  scrapedPath: process.env.SCRAPED_PATH || "/tmp/catalogo-scaricato.json",
  commitMsgPath: process.env.COMMIT_MSG_PATH || "/tmp/catalogo-commit-msg.txt",
  delayMs: 1500,               // pausa tra due richieste allo stesso sito
  changelogMax: 100,           // voci di "Novità" conservate
  issueLabel: "catalogo",
};

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { makeHttp } from "./lib/http.js";
import { mergeBrand } from "./lib/merge.js";
import { normKey, colorKey } from "./lib/ids.js";

import bambu from "./adapters/bambu-lab.js";
import esun from "./adapters/esun.js";
import polymaker from "./adapters/polymaker.js";
import prusament from "./adapters/prusament.js";
import elegoo from "./adapters/elegoo.js";
import sunlu from "./adapters/sunlu.js";
import geeetech from "./adapters/geeetech.js";
import creality from "./adapters/creality.js";
import colorfabb from "./adapters/colorfabb.js";
import dasFilament from "./adapters/das-filament.js";
import fiberlogy from "./adapters/fiberlogy.js";
import extrudr from "./adapters/extrudr.js";
import daVerificare from "./adapters/_da-verificare.js";

export const ADAPTERS = [bambu, esun, polymaker, prusament, elegoo, sunlu, geeetech, creality, colorfabb, dasFilament, fiberlogy, extrudr, ...daVerificare];

const here = path.dirname(fileURLToPath(import.meta.url));
const abs = (p) => (path.isAbsolute(p) ? p : path.join(here, p));
const readJson = async (p, d) => { try { return JSON.parse(await readFile(abs(p), "utf8")); } catch { return d; } };
const writeJson = (p, o) => writeFile(abs(p), JSON.stringify(o, null, 1) + "\n");

/* ---------- 1. LETTURA DEI SITI ---------- */
export async function fetchAll({ http = makeHttp({ delayMs: CONFIG.delayMs }), only } = {}) {
  const catalog = await readJson(CONFIG.catalogPath, { brands: [] });
  const out = { fetchedAt: new Date().toISOString(), brands: {} };
  for (const a of ADAPTERS) {
    if (!a.enabled || (only && !only.includes(a.id))) continue;
    const brand = catalog.brands.find((b) => b.id === a.id);
    // hex già noti (non ricalcolo le immagini dei colori che conosco già)
    const knownHex = (line, color) => {
      if (!brand) return null;
      const m = brand.materials.find((x) => normKey(x.name) === normKey(line)); if (!m) return null;
      const c = m.colors.find((x) => colorKey(x.name) === colorKey(color));
      return c && c.hex && c.hexSource !== "approx" ? { hex: c.hex, hexSource: c.hexSource } : null;
    };
    const t0 = Date.now();
    try {
      const limit = new Promise((_, rej) => setTimeout(() => rej(new Error("oltre 8 minuti, salto questa marca")), 8 * 60000).unref());
      const materials = await Promise.race([a.fetch({ http, knownHex }), limit]);
      out.brands[a.id] = { ok: true, materials, seconds: Math.round((Date.now() - t0) / 1000) };
      console.log(`✓ ${a.name}: ${materials.length} linee, ${materials.reduce((n, m) => n + m.colors.length, 0)} colori (${out.brands[a.id].seconds}s)`);
    } catch (e) {
      out.brands[a.id] = { ok: false, error: String(e && e.stack || e) };
      console.log(`✗ ${a.name}: ${e.message}`);
    }
  }
  await writeJson(CONFIG.scrapedPath, out);
  return out;
}

/* ---------- 2. UNIONE NEL CATALOGO ---------- */
export async function mergeAll({ scraped, now = new Date().toISOString() } = {}) {
  scraped = scraped || (await readJson(CONFIG.scrapedPath, null));
  if (!scraped) throw new Error("Mancano i dati scaricati: lancia prima 'node index.js fetch'.");
  const catalog = await readJson(CONFIG.catalogPath, { version: 1, brands: [] });
  const changelog = await readJson(CONFIG.changelogPath, { version: 1, entries: [] });
  // confronto senza le date di sincronizzazione: se cambia solo quella, niente commit
  const strip = (brands) => JSON.stringify(brands, (k, v) => (k === "lastSync" ? undefined : v));
  const before = strip(catalog.brands);
  const oldSync = Object.fromEntries(catalog.brands.map((b) => [b.id, b.lastSync]));
  const problems = []; const added = []; const gone = []; const touched = [];
  for (const a of ADAPTERS) {
    const r = scraped.brands[a.id]; if (!r) continue;
    if (!r.ok) { problems.push({ brand: a.name, adapter: a.id, detail: r.error }); continue; }
    const log = mergeBrand(catalog, a, r.materials, now);
    if (log.problem) { problems.push({ brand: a.name, adapter: a.id, detail: log.problem }); continue; }
    added.push(...log.added); gone.push(...log.discontinued);
    if (log.added.length || log.discontinued.length) touched.push(a.name);
  }
  catalog.brands.sort((x, y) => (x.popularity || 99) - (y.popularity || 99));
  // ogni 4 settimane salvo comunque, così la data "ultimo aggiornamento riuscito" resta vera
  const stale = catalog.brands.some((b) => oldSync[b.id] && b.lastSync !== oldSync[b.id] && Date.parse(now) - Date.parse(oldSync[b.id]) > 28 * 864e5);
  const changed = strip(catalog.brands) !== before || stale;
  if (changed) {
    catalog.updatedAt = now;
    const parts = [];
    if (added.length) parts.push(`+${added.length} colori`);
    if (gone.length) parts.push(`${gone.length} fuori produzione`);
    if (!parts.length) parts.push("dati aggiornati");
    const summary = `Catalogo: ${parts.join(", ")}${touched.length ? ` (${touched.join(", ")})` : ""}`;
    changelog.entries.unshift({ date: now, summary, added: added.length, discontinued: gone.length, brands: touched,
      items: added.slice(0, 60).map((x) => "Nuovo: " + x).concat(gone.slice(0, 40).map((x) => "Fuori produzione: " + x)) });
    changelog.entries = changelog.entries.slice(0, CONFIG.changelogMax);
    await writeJson(CONFIG.catalogPath, catalog);
    await writeJson(CONFIG.changelogPath, changelog);
    await writeFile(CONFIG.commitMsgPath, summary + "\n");
  }
  console.log(changed ? `Catalogo aggiornato: +${added.length}, -${gone.length}` : "Nessuna novità nel catalogo.");
  if (problems.length) await reportProblems(problems);
  return { changed, added, gone, problems };
}

/* ---------- 3. ISSUE IN CASO DI PROBLEMI ---------- */
async function reportProblems(problems) {
  const token = process.env.GITHUB_TOKEN, repo = process.env.GITHUB_REPOSITORY;
  for (const p of problems) console.log(`! ${p.brand}: ${p.detail.split("\n")[0]}`);
  if (!token || !repo) return;
  const api = (u, opts = {}) => fetch(`https://api.github.com/repos/${repo}${u}`, { ...opts, headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" } });
  const open = await (await api(`/issues?state=open&labels=${CONFIG.issueLabel}&per_page=100`)).json().catch(() => []);
  for (const p of problems) {
    const title = `Catalogo: problema con l'adattatore ${p.brand}`;
    const body = `L'aggiornamento automatico del catalogo non ha usato i dati di **${p.brand}** e ha lasciato quelli di prima.\n\n` +
      "```\n" + p.detail.slice(0, 3000) + "\n```\n\n" +
      `File da controllare: \`scripts/aggiorna-catalogo/adapters/${p.adapter}.js\`\n\n` +
      `Run: ${process.env.GITHUB_SERVER_URL || "https://github.com"}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID || ""}`;
    const same = Array.isArray(open) && open.find((i) => i.title === title);
    if (same) await api(`/issues/${same.number}/comments`, { method: "POST", body: JSON.stringify({ body: `Succede ancora (${new Date().toLocaleDateString("it-IT")}).\n\n` + body }) });
    else await api(`/issues`, { method: "POST", body: JSON.stringify({ title, body, labels: [CONFIG.issueLabel] }) });
  }
}

/* ---------- AVVIO DA RIGA DI COMANDO ---------- */
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const mode = process.argv[2];
  const only = process.argv[3] ? process.argv[3].split(",") : undefined;
  const run = mode === "fetch" ? fetchAll({ only }) : mode === "merge" ? mergeAll() : Promise.reject(new Error("Uso: node index.js fetch|merge [marca1,marca2]"));
  run.catch((e) => { console.error(e); process.exit(1); });
}
