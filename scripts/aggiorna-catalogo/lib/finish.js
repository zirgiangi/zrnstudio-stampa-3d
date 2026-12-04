// Finitura dedotta da nome del colore e della linea (codici usati anche dall'app)
const RULES = [
  [/glow|luminous|fosfor|phosphor/i, "glow"],
  [/thermo|color[\s-]?chang|colour[\s-]?chang|uv[\s-]?chang|photochrom|chameleon/i, "color-change"],
  [/galaxy/i, "galaxy"],
  [/marble|granite|stone|terrazzo|marmo/i, "marble"],
  [/wood|birch|walnut|oak|bamboo|cork/i, "wood"],
  [/sparkle|glitter|shimmer|starry|twinkl/i, "sparkle"],
  [/rainbow|gradient|multi[\s-]?colou?r|ombre|aurora|transition/i, "gradient"],
  [/dual|tri[\s-]?colou?r|bi[\s-]?colou?r|two[\s-]?tone|coextru|tricolor/i, "dual"],
  [/silk|satin|seta/i, "silk"],
  [/metal|metallic|chrome|bronze fill|copper fill|steel/i, "metal"],
  [/transparent|clear|crystal|natural trasparente/i, "transparent"],
  [/translucent|semi[\s-]?trans|glass/i, "translucent"],
  [/\b(cf|carbon)\b|carbon fiber|carbon fibre|-cf\b/i, "cf"],
  [/matte|matt\b|opaco/i, "matte"],
];
export function finishFor(colorName, lineName = "") {
  for (const [re, f] of RULES) if (re.test(colorName)) return f;
  for (const [re, f] of RULES) if (re.test(lineName)) return f;
  return "glossy";
}
