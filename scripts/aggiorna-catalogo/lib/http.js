// Richieste educate: user-agent chiaro, pausa tra le richieste, rispetto di robots.txt, qualche nuovo tentativo
export const USER_AGENT = "ZRNSTUDIO-catalogo-filamenti/1.0 (+https://github.com/zirgiangi/zrnstudio-stampa-3d)";
const robotsCache = new Map();
const lastHit = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseRobots(txt) {
  // Prende le regole del gruppo "*" (e di un eventuale gruppo col nostro nome)
  const groups = []; let cur = null;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim(); if (!line) continue;
    const [k, ...rest] = line.split(":"); const v = rest.join(":").trim(); const key = k.toLowerCase();
    if (key === "user-agent") { if (!cur || cur.rules.length) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); }
    else if ((key === "disallow" || key === "allow") && cur) cur.rules.push({ allow: key === "allow", path: v });
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && USER_AGENT.toLowerCase().includes(a)));
  return (mine.length ? mine : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
}
const toRe = (p) => new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
async function allowed(url) {
  const u = new URL(url);
  if (!robotsCache.has(u.origin)) {
    let rules = [];
    try { const r = await fetch(u.origin + "/robots.txt", { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(15000) }); if (r.ok) rules = parseRobots(await r.text()); } catch { /* senza robots.txt: permesso */ }
    robotsCache.set(u.origin, rules);
  }
  const path = u.pathname + u.search; let best = null;
  for (const rule of robotsCache.get(u.origin)) {
    if (!rule.path) continue;
    if (toRe(rule.path).test(path) && (!best || rule.path.length >= best.path.length)) best = rule;
  }
  return !best || best.allow;
}
async function polite(url, delayMs) {
  const host = new URL(url).host; const t = lastHit.get(host) || 0; const wait = t + delayMs - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
}
export function makeHttp({ delayMs = 1200, fixtures = null } = {}) {
  async function get(url, type) {
    if (fixtures) return fixtures(url, type);
    if (!(await allowed(url))) throw new Error(`robots.txt non permette di leggere ${url}`);
    for (let attempt = 0; attempt < 3; attempt++) {
      await polite(url, delayMs);
      try {
        const r = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: type === "json" ? "application/json" : "*/*" }, signal: AbortSignal.timeout(45000) });
        if (r.status === 429 || r.status >= 500) { await sleep(3000 * (attempt + 1)); continue; }
        if (!r.ok) throw new Error(`HTTP ${r.status} per ${url}`);
        if (type === "json") return await r.json();
        if (type === "buffer") return Buffer.from(await r.arrayBuffer());
        return await r.text();
      } catch (e) { if (attempt === 2) throw e; await sleep(2000); }
    }
    throw new Error(`Nessuna risposta da ${url}`);
  }
  return { json: (u) => get(u, "json"), text: (u) => get(u, "text"), buffer: (u) => get(u, "buffer") };
}
