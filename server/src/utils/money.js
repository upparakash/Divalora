import { CURRENCIES } from "./currencies.js";

export function formatInr(amount) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(amount));
}

// "₹1,25,000", "$1,250", "€1,250.50", "AED 4,600". Cents only when there are any.
export function formatMoney(amount, currency = "INR") {
  if (currency === "INR") return formatInr(amount);
  const n = Number(amount) || 0;
  const decimals = CURRENCIES[currency]?.decimals ?? 2;
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  const digits = whole ? 0 : decimals;
  const body = new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(n));
  const symbol = CURRENCIES[currency]?.symbol ?? `${currency} `;
  return `${n < 0 ? "−" : ""}${symbol}${body}`;
}

// Order amounts: the order's own currency.
export const formatOrderMoney = (order, amount) => formatMoney(amount, order?.currency || "INR");
