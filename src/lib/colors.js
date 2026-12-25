// Swatch colours for colourway names ("Cognac", "Black Saffiano"…). Matches
// on any known word in the name; unknown names get a neutral leather tone.
const COLORS = {
  black: "#111111", noir: "#111111", ebony: "#2a2420", nero: "#111111",
  white: "#f7f5f0", ivory: "#efe7d6", cream: "#efe5d0", chalk: "#ece8df", bianco: "#f7f5f0",
  beige: "#d9c6a5", sand: "#d4bf9a", camel: "#b98a55", taupe: "#a08f7d", stone: "#b8afa1", greige: "#b5aa9a",
  tan: "#b07a47", cognac: "#9a5a2c", caramel: "#b7773d", brown: "#6b4426", chocolate: "#4a2e1f", mocha: "#6d4c3a", chestnut: "#7a4527",
  red: "#a3201d", burgundy: "#6b1d2a", bordeaux: "#5e1a26", wine: "#6a1f2f", cherry: "#8f1c26",
  pink: "#e3b3b8", blush: "#e8c3bd", rose: "#d7a2a2", nude: "#d8b49c",
  green: "#3d5a3c", olive: "#6b6b3a", sage: "#9aa58a", khaki: "#8b8558", forest: "#2e4632", emerald: "#1f5c45",
  blue: "#2d4a74", navy: "#1d2a44", denim: "#4f6a8c", sky: "#9cb9d6", cobalt: "#2347a0",
  grey: "#8a8a8a", gray: "#8a8a8a", silver: "#c9c9c9", charcoal: "#3a3a3a", anthracite: "#3a3a3a",
  yellow: "#d9b440", mustard: "#c59a2b", gold: "#c5a253", orange: "#c8642a", rust: "#9b4524", terracotta: "#b25c3c",
  purple: "#5b3a6b", lilac: "#b9a3c9", lavender: "#b5a7cf",
  coral: "#fa5f4f", sunflower: "#fdcd4f", violet: "#a339fa", turquoise: "#1fd3dc", apricot: "#fd9f65",
  raspberry: "#fb3460", cornflower: "#6c91e6", lime: "#c2da40", dusty: "#d2968a", fuchsia: "#e8246c",
  watermelon: "#fc424a", tangerine: "#fc6a10", teal: "#017b81", oxblood: "#751d21", peach: "#fb9d77",
  azure: "#0395d0", aqua: "#06bdb7", neon: "#f2f230", hot: "#fb3e61", sunlit: "#f6b804", burnt: "#b93906",
};

function single(name) {
  const words = String(name || "").toLowerCase().split(/[^a-z]+/);
  for (const w of words) if (COLORS[w]) return COLORS[w];
  return "#a88b6a";
}

// A CSS background for a colour dot; two-tone names ("Cobalt & White") get a split dot.
export function swatchColor(name) {
  const parts = String(name || "").split(/\s*(?:&|\/|\+)\s*/).filter(Boolean);
  if (parts.length > 1) return `linear-gradient(135deg, ${single(parts[0])} 50%, ${single(parts[1])} 50%)`;
  return single(name);
}

// Distinct colourways of a product, in variant order.
export function colorways(product) {
  const seen = new Set();
  const out = [];
  for (const v of product?.variants || []) {
    const c = v.colorway || product.colorway;
    if (c && !seen.has(c)) {
      seen.add(c);
      out.push(c);
    }
  }
  if (!out.length && product?.colorway) out.push(product.colorway);
  return out;
}
