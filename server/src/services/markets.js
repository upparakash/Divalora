import geoip from "fast-geoip";
import { Setting } from "../models/Setting.js";
import { CURRENCIES, CURRENCY_CODES, ROUNDING_RULES, priceFromInr, amountFromInr, decimalsOf } from "../utils/currencies.js";
import { isCountry, defaultCurrencyFor, COUNTRIES } from "../utils/countries.js";

// Markets: which currencies the shop sells in (rate, markup, rounding —
// Admin → Markets) and the shipping zones. Base prices are INR; the server
// works out every price a shopper sees in their currency.
//
// The shopper's market comes from the X-Country / X-Currency headers the
// storefront sends (chosen in the country selector), else an offline IP
// lookup on the first visit (nothing leaves the server), else India.

const MARKETS_KEY = "markets";
const ZONES_KEY = "shippingZones";

// ---- Currency settings ---------------------------------------------------------------

function defaultCurrencyConfig() {
  return Object.fromEntries(
    CURRENCY_CODES.map((code) => [code, { enabled: true, rate: CURRENCIES[code].rate, markup: 0, rounding: CURRENCIES[code].rounding }])
  );
}

const EURO_ZONE = ["AT", "BE", "BG", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES", "MC", "SM", "VA", "AD"];

// Suggested zones; rates and thresholds are in INR (converted for the shopper).
// India's fee and free-delivery threshold stay in Store settings → Shipping.
export const DEFAULT_ZONES = [
  { id: "india", name: "India", countries: ["IN"], rate: null, freeAbove: null, estimate: "", enabled: true, builtin: true },
  { id: "gulf", name: "Gulf", countries: ["AE", "SA", "QA", "KW", "BH", "OM"], rate: 2500, freeAbove: 100000, estimate: "5–8 business days", enabled: true },
  { id: "uk", name: "United Kingdom", countries: ["GB", "GG", "JE", "IM"], rate: 3500, freeAbove: 150000, estimate: "6–9 business days", enabled: true },
  {
    id: "europe",
    name: "Europe",
    countries: [...EURO_ZONE, "CH", "LI", "NO", "IS", "DK", "SE", "PL", "CZ", "HU", "RO"],
    rate: 4000,
    freeAbove: 150000,
    estimate: "7–10 business days",
    enabled: true,
  },
  { id: "north-america", name: "North America", countries: ["US", "CA"], rate: 4000, freeAbove: 150000, estimate: "7–10 business days", enabled: true },
  {
    id: "asia-pacific",
    name: "Asia-Pacific",
    countries: ["SG", "HK", "AU", "NZ", "JP", "MY", "TH", "KR", "TW", "ID", "PH", "VN", "LK", "MV", "NP", "BD"],
    rate: 3000,
    freeAbove: 120000,
    estimate: "6–10 business days",
    enabled: true,
  },
  { id: "rest", name: "Rest of world", countries: ["*"], rate: 6000, freeAbove: null, estimate: "10–15 business days", enabled: false },
];

let cache = null;
let cacheAt = 0;
const TTL_MS = 30 * 1000;

async function load() {
  if (cache && Date.now() - cacheAt < TTL_MS) return cache;
  const rows = await Setting.findAll({ where: { key: [MARKETS_KEY, ZONES_KEY] } });
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const saved = byKey[MARKETS_KEY]?.currencies || {};
  const currencies = defaultCurrencyConfig();
  for (const code of CURRENCY_CODES) if (saved[code]) currencies[code] = { ...currencies[code], ...saved[code] };
  currencies.INR = { enabled: true, rate: 1, markup: 0, rounding: "none" };
  const zones = Array.isArray(byKey[ZONES_KEY]) && byKey[ZONES_KEY].length ? byKey[ZONES_KEY] : DEFAULT_ZONES;
  cache = { currencies, zones, ratesUpdatedAt: byKey[MARKETS_KEY]?.ratesUpdatedAt || null };
  cacheAt = Date.now();
  return cache;
}

export async function getMarketConfig() {
  return load();
}

// A currency ready for price maths: { code, rate, markup, rounding, decimals, symbol }.
export async function currencyMarket(code) {
  const { currencies } = await load();
  const c = currencies[code] && currencies[code].enabled ? code : "INR";
  return { code: c, ...currencies[c], decimals: decimalsOf(c), symbol: CURRENCIES[c].symbol };
}

export async function enabledCurrencies() {
  const { currencies } = await load();
  return CURRENCY_CODES.filter((c) => currencies[c].enabled);
}

// ---- Saving (admin) ---------------------------------------------------------------------

export async function saveCurrencies(input) {
  const errors = {};
  const out = {};
  for (const code of CURRENCY_CODES) {
    if (code === "INR") continue;
    const v = input?.[code];
    if (!v) continue;
    const rate = Number(v.rate);
    const markup = Number(v.markup ?? 0);
    if (!(rate > 0) || rate > 100000) errors[code] = "Enter the rate (INR for 1 unit)";
    else if (!Number.isFinite(markup) || markup < -50 || markup > 200) errors[code] = "Markup must be between −50% and 200%";
    else if (!(String(v.rounding) in ROUNDING_RULES)) errors[code] = "Choose a rounding rule";
    out[code] = { enabled: v.enabled !== false, rate: Math.round(rate * 1e6) / 1e6, markup: Math.round(markup * 100) / 100, rounding: String(v.rounding) };
  }
  if (Object.keys(errors).length) return { errors };
  const current = await load();
  const value = { currencies: { ...current.currencies, ...out }, ratesUpdatedAt: new Date().toISOString() };
  delete value.currencies.INR;
  await Setting.upsert({ key: MARKETS_KEY, value });
  cache = null;
  return { config: await load() };
}

export async function saveZones(input) {
  if (!Array.isArray(input) || !input.length) return { errors: { zones: "Add at least one zone" } };
  const errors = {};
  const seen = new Set();
  const zones = input.slice(0, 30).map((z, i) => {
    const id = String(z.id || `zone-${i + 1}`).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 32) || `zone-${i + 1}`;
    const builtin = id === "india";
    const countries = builtin ? ["IN"] : [...new Set((Array.isArray(z.countries) ? z.countries : []).map((c) => String(c).toUpperCase()))].filter((c) => c === "*" || (isCountry(c) && c !== "IN"));
    const rate = z.rate === "" || z.rate == null ? null : Number(z.rate);
    const freeAbove = z.freeAbove === "" || z.freeAbove == null ? null : Number(z.freeAbove);
    const name = String(z.name || "").trim().slice(0, 60);
    if (!name) errors[`${i}.name`] = "Name the zone";
    if (!builtin && !countries.length) errors[`${i}.countries`] = "Add at least one country";
    if (!builtin && !(rate >= 0)) errors[`${i}.rate`] = "Enter the shipping rate in ₹ (0 for free)";
    if (freeAbove != null && !(freeAbove >= 0)) errors[`${i}.freeAbove`] = "Enter an amount";
    if (seen.has(id)) errors[`${i}.id`] = "Duplicate zone";
    seen.add(id);
    return {
      id,
      name: builtin ? "India" : name,
      countries,
      rate: builtin ? null : rate,
      freeAbove: builtin ? null : freeAbove,
      estimate: String(z.estimate || "").trim().slice(0, 80),
      enabled: builtin ? true : z.enabled !== false,
      ...(builtin ? { builtin: true } : {}),
    };
  });
  if (!zones.some((z) => z.id === "india")) zones.unshift(DEFAULT_ZONES[0]);
  // A country belongs to one zone: the first that lists it.
  const owner = new Map();
  zones.forEach((z, i) => {
    for (const c of z.countries) {
      if (c === "*") continue;
      if (owner.has(c)) errors[`${i}.countries`] = `${c} is already in ${zones[owner.get(c)].name}`;
      else owner.set(c, i);
    }
  });
  if (Object.keys(errors).length) return { errors };
  await Setting.upsert({ key: ZONES_KEY, value: zones });
  cache = null;
  return { config: await load() };
}

// Optional: today's rates from a public FX service (no shopper data is sent).
export async function fetchLiveRates() {
  const res = await fetch("https://open.er-api.com/v6/latest/INR", { signal: AbortSignal.timeout(10000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.result !== "success" || !data.rates) throw new Error("Couldn't fetch exchange rates right now");
  // The service gives units per 1 INR; we store INR per 1 unit.
  return Object.fromEntries(CURRENCY_CODES.filter((c) => c !== "INR" && data.rates[c] > 0).map((c) => [c, Math.round((1 / data.rates[c]) * 10000) / 10000]));
}

// ---- Shipping zones ---------------------------------------------------------------------

// The enabled zone that delivers to this country, or null.
export async function zoneFor(countryCode) {
  const { zones } = await load();
  const code = String(countryCode || "").toUpperCase();
  return zones.find((z) => z.enabled && z.countries.includes(code)) || zones.find((z) => z.enabled && z.countries.includes("*") && code !== "IN") || null;
}

export async function shipsTo(countryCode) {
  return Boolean(await zoneFor(countryCode));
}

// ---- The shopper's market -------------------------------------------------------------

const PRIVATE_IP = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|fc|fd|fe80)/i;

async function countryFromIp(req) {
  const ip = (req?.ip || "").replace(/^::ffff:/, "");
  if (!ip || PRIVATE_IP.test(ip)) return null;
  try {
    const r = await geoip.lookup(ip);
    return r?.country && isCountry(r.country) ? r.country : null;
  } catch {
    return null;
  }
}

// Express middleware: sets req.market = { country, currency, ...currencyMarket }.
export async function marketMiddleware(req, res, next) {
  try {
    res.vary("X-Country");
    res.vary("X-Currency");
    const headerCountry = String(req.get("x-country") || "").toUpperCase();
    let country = isCountry(headerCountry) ? headerCountry : null;
    let detected = false;
    if (!country) {
      country = (await countryFromIp(req)) || "IN";
      detected = true;
    }
    const enabled = await enabledCurrencies();
    const asked = String(req.get("x-currency") || "").toUpperCase();
    const fallback = defaultCurrencyFor(country);
    const currency = enabled.includes(asked) ? asked : enabled.includes(fallback) ? fallback : enabled.includes("USD") && country !== "IN" ? "USD" : "INR";
    req.market = { country, detected, ...(await currencyMarket(currency)) };
    next();
  } catch (err) {
    next(err);
  }
}

// What the storefront needs to show prices and the country selector.
export async function publicMarkets() {
  const { currencies, zones } = await load();
  const shipCountries = new Set();
  let shipsEverywhere = false;
  for (const z of zones) {
    if (!z.enabled) continue;
    for (const c of z.countries) {
      if (c === "*") shipsEverywhere = true;
      else shipCountries.add(c);
    }
  }
  return {
    currencies: CURRENCY_CODES.filter((c) => currencies[c].enabled).map((code) => ({
      code,
      name: CURRENCIES[code].name,
      symbol: CURRENCIES[code].symbol,
      decimals: decimalsOf(code),
      rate: currencies[code].rate,
      markup: currencies[code].markup,
      rounding: currencies[code].rounding,
    })),
    shipsTo: shipsEverywhere ? COUNTRIES.map((c) => c.code) : [...shipCountries],
    // International zones for the Shipping page (amounts in INR; the page converts them).
    zones: zones
      .filter((z) => z.enabled && z.id !== "india")
      .map((z) => ({ name: z.name, countries: z.countries, rate: z.rate, freeAbove: z.freeAbove, estimate: z.estimate || null })),
  };
}

// ---- Prices ------------------------------------------------------------------------------

// INR per 1 unit of a product's stored currency (old sample products are in USD).
async function toInrRate(code) {
  if (!code || code === "INR") return 1;
  const { currencies } = await load();
  return Number(currencies[code]?.rate || CURRENCIES[code]?.rate || 1);
}

// Product price in the market currency. A variant with its own price is
// converted from that; otherwise a hand-set price for this currency wins.
export async function productPrice(product, market, variantPriceOverride = null) {
  if (!market) return Number(variantPriceOverride ?? product.price);
  const baseRate = await toInrRate(product.currency);
  const hasVariantPrice = variantPriceOverride !== null && variantPriceOverride !== undefined;
  if (!hasVariantPrice && product.currency === market.code) return Number(product.price);
  if (!hasVariantPrice) {
    const o = product.priceOverrides?.[market.code];
    if (o !== undefined && o !== null && Number(o) > 0) return Number(o);
  }
  const inr = Number(hasVariantPrice ? variantPriceOverride : product.price) * baseRate;
  return priceFromInr(inr, market);
}

// "Was" price, keeping the same saving when the price was set by hand.
export async function productCompareAt(product, market) {
  if (product.compareAtPrice === null || product.compareAtPrice === undefined) return null;
  if (!market || product.currency === market.code) return Number(product.compareAtPrice);
  const o = product.priceOverrides?.[market.code];
  if (o !== undefined && o !== null && Number(o) > 0 && Number(product.price) > 0) {
    return priceFromInr((Number(o) * Number(product.compareAtPrice)) / Number(product.price), { ...market, rate: 1, markup: 0 });
  }
  return priceFromInr(Number(product.compareAtPrice) * (await toInrRate(product.currency)), market);
}

// INR amount (offer threshold, coupon value, shipping rate) in the market currency.
export function inrAmount(inr, market) {
  return amountFromInr(inr, market);
}

// Amount in the market currency → INR (for reporting).
export function toInr(amount, market) {
  return Math.round(Number(amount) * (market?.rate || 1) * 100) / 100;
}

export async function marketFor(currencyCode) {
  return currencyMarket(currencyCode);
}
