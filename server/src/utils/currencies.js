// Shopping currencies and the maths that turns an INR price into a clean
// local price. Base prices are INR; each currency has an exchange rate
// (INR per 1 unit), an optional markup and a rounding rule (Admin → Markets).
//
// SAME FILE on the server: server/src/utils/currencies.js — keep both in sync
// (copy this file over the other one).

// decimals = Razorpay's minor-unit exponent for the currency.
export const CURRENCIES = {
  INR: { symbol: "₹", name: "Indian rupee", decimals: 2, rate: 1, rounding: "none" },
  USD: { symbol: "$", name: "US dollar", decimals: 2, rate: 86, rounding: "5" },
  EUR: { symbol: "€", name: "Euro", decimals: 2, rate: 97, rounding: "5" },
  GBP: { symbol: "£", name: "British pound", decimals: 2, rate: 113, rounding: "5" },
  AED: { symbol: "AED ", name: "UAE dirham", decimals: 2, rate: 23.4, rounding: "10" },
  SGD: { symbol: "S$", name: "Singapore dollar", decimals: 2, rate: 66, rounding: "5" },
  AUD: { symbol: "A$", name: "Australian dollar", decimals: 2, rate: 56, rounding: "5" },
  CAD: { symbol: "C$", name: "Canadian dollar", decimals: 2, rate: 61, rounding: "5" },
  CHF: { symbol: "CHF ", name: "Swiss franc", decimals: 2, rate: 104, rounding: "5" },
  HKD: { symbol: "HK$", name: "Hong Kong dollar", decimals: 2, rate: 11, rounding: "10" },
  SAR: { symbol: "SAR ", name: "Saudi riyal", decimals: 2, rate: 22.9, rounding: "10" },
  QAR: { symbol: "QAR ", name: "Qatari riyal", decimals: 2, rate: 23.6, rounding: "10" },
  NZD: { symbol: "NZ$", name: "New Zealand dollar", decimals: 2, rate: 50, rounding: "5" },
  JPY: { symbol: "¥", name: "Japanese yen", decimals: 0, rate: 0.57, rounding: "100" },
};

export const CURRENCY_CODES = Object.keys(CURRENCIES);

export const ROUNDING_RULES = {
  none: "Exact (to the cent)",
  whole: "Whole units (1,234)",
  5: "Nearest 5 (1,235)",
  10: "Nearest 10 (1,230)",
  50: "Nearest 50 (1,250)",
  100: "Nearest 100 (1,200)",
  end9: "Ending in 9 (1,239)",
  end99: "Ending in 99 (1,299)",
};

export const decimalsOf = (code) => CURRENCIES[code]?.decimals ?? 2;

function toMinor(amount, decimals) {
  const f = 10 ** decimals;
  return Math.round(amount * f) / f;
}

// Applies a rounding rule to an amount already in the target currency.
export function roundPrice(amount, rule, decimals = 2) {
  const x = Number(amount) || 0;
  if (x <= 0) return 0;
  switch (String(rule || "none")) {
    case "whole":
      return Math.max(1, Math.round(x));
    case "5":
    case "10":
    case "50":
    case "100": {
      const step = Number(rule);
      return Math.max(step, Math.round(x / step) * step);
    }
    case "end9":
      // Up to the next whole number ending in 9 (1,231 → 1,239).
      return Math.ceil((x + 1) / 10) * 10 - 1;
    case "end99":
      return Math.ceil((x + 1) / 100) * 100 - 1;
    default:
      return toMinor(x, decimals);
  }
}

// A tidy figure for thresholds and fixed amounts (bag offer, coupon value,
// shipping rate): no markup rounding rule, just a sensible step for its size.
export function niceAmount(amount, decimals = 2) {
  const x = Number(amount) || 0;
  if (x <= 0) return 0;
  if (x >= 1000) return Math.round(x / 50) * 50;
  if (x >= 100) return Math.round(x / 10) * 10;
  if (x >= 10) return Math.round(x);
  return toMinor(x, decimals);
}

// `market` = { code, rate, markup, rounding, decimals } (see services/markets.js).
// Converts an INR price into the market's currency with markup and rounding.
export function priceFromInr(inr, market) {
  if (inr === null || inr === undefined || inr === "") return null;
  if (!market || market.code === "INR") return toMinor(Number(inr), 2);
  const raw = (Number(inr) / market.rate) * (1 + (Number(market.markup) || 0) / 100);
  return roundPrice(raw, market.rounding, market.decimals);
}

// INR amount → market currency, tidied (for thresholds and fixed discounts).
export function amountFromInr(inr, market) {
  if (inr === null || inr === undefined || inr === "") return null;
  if (!market || market.code === "INR") return toMinor(Number(inr), 2);
  const raw = (Number(inr) / market.rate) * (1 + (Number(market.markup) || 0) / 100);
  return niceAmount(raw, market.decimals);
}
