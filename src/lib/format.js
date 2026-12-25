import { CURRENCIES } from "./currencies.js";

// Prices: "₹1,25,000" (Indian digit grouping), "$1,250", "€1,250.50",
// "AED 4,600", "¥98,000". Cents are shown only when there are any.
export function formatPrice(price, currency = "INR") {
  const n = Number(price) || 0;
  if (currency === "INR") {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
  }
  const meta = CURRENCIES[currency];
  if (!meta) {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(n);
  }
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  const digits = whole ? 0 : meta.decimals;
  const body = new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(n));
  return `${n < 0 ? "−" : ""}${meta.symbol}${body}`;
}
