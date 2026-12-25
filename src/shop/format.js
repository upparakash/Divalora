import { formatPrice } from "../lib/format.js";

// Bag totals: while sample products are still in USD a bag can mix
// currencies — show the total per currency rather than a wrong sum.
export function formatBagTotal(bag) {
  if (bag.currency !== "MIXED") return formatPrice(bag.subtotal, bag.currency);
  const sums = {};
  for (const l of bag.lines) {
    if (l.variant.availability === "sold_out") continue;
    sums[l.product.currency] = (sums[l.product.currency] || 0) + Number(l.lineTotal);
  }
  return Object.entries(sums)
    .map(([cur, v]) => formatPrice(v, cur))
    .join(" + ");
}

export function optionLabel(variant) {
  return [variant.colorway, variant.size].filter(Boolean).join(" · ");
}

// "+919876543210" -> "+91 98765 43210"
export function formatPhone(phone) {
  const m = phone && /^\+91(\d{5})(\d{5})$/.exec(phone);
  return m ? `+91 ${m[1]} ${m[2]}` : phone || "";
}
