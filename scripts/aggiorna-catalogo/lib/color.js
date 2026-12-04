// Colore hex: dal campione ufficiale (immagine) oppure, in mancanza, indicativo dal nome
const NAMES = {
  black: "#1D1D1F", white: "#F5F5F5", grey: "#8E8E93", gray: "#8E8E93", silver: "#C0C0C0", gold: "#D4AF37", red: "#C62828",
  orange: "#F47A20", yellow: "#F6D32D", green: "#2E8B3D", blue: "#1F5FBF", purple: "#6A3FA0", pink: "#F48FB1", brown: "#7B4A2A",
  beige: "#E7D8C1", cyan: "#00A3D9", magenta: "#D0218A", navy: "#1B2F6B", olive: "#6B7A3A", teal: "#00897B", ivory: "#F4F1EA",
  copper: "#B87333", bronze: "#8C6A3A", violet: "#7F5AB5", lavender: "#B9A7C9", mint: "#9ED9B8", lime: "#B5D334", tan: "#C8A97E",
  cream: "#F3E9D2", khaki: "#C3B091", turquoise: "#30C2C0", aqua: "#36C5D0", coral: "#F27B5A", peach: "#F6B8A4", burgundy: "#7A1F2B",
};
export function approxHex(name) {
  const n = String(name || "").toLowerCase();
  if (/clear|transparent|natural/.test(n)) return "#FFFFFF";
  let best = null;
  for (const [k, v] of Object.entries(NAMES)) if (new RegExp("\\b" + k + "\\b").test(n)) best = v;   // l'ultima parola-colore vince ("Light Blue" → blue)
  if (best && /\b(light|pastel|soft|baby)\b/.test(n)) best = mix(best, "#FFFFFF", 0.4);
  if (best && /\b(dark|deep)\b/.test(n)) best = mix(best, "#000000", 0.35);
  return best;
}
function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const c = [16, 8, 0].map((s) => Math.round(ch(pa, s) * (1 - t) + ch(pb, s) * t));
  return "#" + c.map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
}
let sharpMod = undefined;
async function getSharp() {
  if (sharpMod !== undefined) return sharpMod;
  try { sharpMod = (await import("sharp")).default; } catch { sharpMod = null; }
  return sharpMod;
}
// Colore medio della zona centrale dell'immagine del campione (bobina/variante)
export async function hexFromImage(url, http) {
  const sharp = await getSharp(); if (!sharp || !url) return null;
  try {
    const buf = await http.buffer(url.replace(/^\/\//, "https://") + (url.includes("?") ? "&" : "?") + "width=200");
    const img = sharp(buf).resize(120, 120, { fit: "cover" });
    // ritaglio centrale ad anello: evita il foro e lo sfondo bianco del prodotto
    const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      const dx = x - info.width / 2, dy = y - info.height / 2, d = Math.hypot(dx, dy) / (info.width / 2);
      if (d < 0.35 || d > 0.8) continue;
      const i = (y * info.width + x) * 3, R = data[i], G = data[i + 1], B = data[i + 2];
      if (R > 245 && G > 245 && B > 245) continue;   // sfondo bianco
      r += R; g += G; b += B; n++;
    }
    if (!n) return null;
    return "#" + [r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join("").toUpperCase();
  } catch { return null; }
}
