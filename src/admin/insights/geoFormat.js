// Shared metric definitions and number formatting for the admin world map.

export const METRICS = [
  { key: "likes", label: "Likes", short: "likes", color: "#e0306f" },
  { key: "wishlist", label: "Wishlist adds", short: "wishlist", color: "#7c3aed" },
  { key: "orders", label: "Orders", short: "orders", color: "#2563eb" },
  { key: "revenue", label: "Revenue", short: "revenue", color: "#059669" },
];

const intIN = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

function trim(x) {
  return x >= 100 ? String(Math.round(x)) : x.toFixed(1).replace(/\.0$/, "");
}

/** 1234 → 1.2K, 123456 → 1.2L, 12345678 → 1.2Cr (Indian units). */
export function compactCount(v) {
  const n = Math.round(Number(v) || 0);
  const a = Math.abs(n);
  if (a >= 1e7) return `${trim(n / 1e7)}Cr`;
  if (a >= 1e5) return `${trim(n / 1e5)}L`;
  if (a >= 1e4) return `${trim(n / 1e3)}K`;
  return intIN.format(n);
}

export function compactINR(v) {
  return `₹${compactCount(v)}`;
}

export function fullCount(v) {
  return intIN.format(Math.round(Number(v) || 0));
}

export function fullINR(v) {
  return `₹${intIN.format(Math.round(Number(v) || 0))}`;
}

export function formatMetric(key, v, compact) {
  if (key === "revenue") return compact ? compactINR(v) : fullINR(v);
  return compact ? compactCount(v) : fullCount(v);
}

export function hasActivity(row) {
  return !!row && (row.likes > 0 || row.wishlist > 0 || row.orders > 0 || row.revenue > 0);
}

let regionNames = null;
try {
  regionNames = new Intl.DisplayNames(["en"], { type: "region" });
} catch {
  regionNames = null;
}

export function countryName(code) {
  if (!code) return "Unknown";
  try {
    return regionNames?.of(code) || code;
  } catch {
    return code;
  }
}

/** Screen-reader summary, e.g. "Maharashtra: 4 likes, 9 wishlist adds, 2 orders, ₹1,20,000 revenue". */
export function ariaSummary(name, row) {
  if (!hasActivity(row)) return `${name}: no activity`;
  const n = (v, one, many) => `${fullCount(v)} ${Number(v) === 1 ? one : many}`;
  return `${name}: ${n(row.likes, "like", "likes")}, ${n(row.wishlist, "wishlist add", "wishlist adds")}, ${n(row.orders, "order", "orders")}, ${fullINR(row.revenue)} revenue`;
}
