// The shopper's market: delivery country + shopping currency. Chosen in the
// country selector (header / footer) and remembered in this browser; on the
// first visit the server suggests one from an offline IP lookup. Every API
// request sends it as X-Country / X-Currency, and the server prices
// everything (products, bag, offers, checkout) in that currency.
import { siteConfig } from "./siteConfig.js";
import { amountFromInr } from "./currencies.js";
import { defaultCurrencyFor } from "./countries.js";

const KEY = "dv_market";

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    return v && typeof v.country === "string" && typeof v.currency === "string" ? v : null;
  } catch {
    return null;
  }
}

let current = typeof window !== "undefined" ? read() : null;

export function getMarket() {
  return current || { country: "IN", currency: "INR" };
}

export function marketHeaders() {
  return current ? { "X-Country": current.country, "X-Currency": current.currency } : {};
}

function store(m) {
  current = { country: m.country, currency: m.currency };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // private mode: still works for this page view
  }
}

// First visit: adopt what the server worked out (it already priced this page
// view the same way, so nothing needs reloading).
export async function initMarket() {
  if (current) {
    const enabled = enabledCurrencies().map((c) => c.code);
    if (enabled.length && !enabled.includes(current.currency)) store({ country: current.country, currency: defaultCurrency(current.country) });
    return current;
  }
  try {
    const res = await fetch("/api/market", { headers: { Accept: "application/json" } });
    if (res.ok) store(await res.json());
  } catch {
    // offline: the server falls back to its own detection on each request
  }
  return getMarket();
}

// Changes the market and reloads so every price on the page is fetched again.
export function setMarket(country, currency) {
  store({ country, currency: currency || defaultCurrency(country) });
  window.location.reload();
}

export function enabledCurrencies() {
  return siteConfig().markets?.currencies || [{ code: "INR", name: "Indian rupee", symbol: "₹", decimals: 2, rate: 1, markup: 0, rounding: "none" }];
}

export function defaultCurrency(country) {
  const enabled = enabledCurrencies().map((c) => c.code);
  const d = defaultCurrencyFor(country);
  if (enabled.includes(d)) return d;
  return country !== "IN" && enabled.includes("USD") ? "USD" : "INR";
}

export function shipsTo(country) {
  const list = siteConfig().markets?.shipsTo;
  return !list || list.includes(country);
}

// The current currency with its conversion settings (from site config).
export function currencyMarket(code = getMarket().currency) {
  const c = enabledCurrencies().find((x) => x.code === code);
  return c ? { ...c } : { code: "INR", rate: 1, markup: 0, rounding: "none", decimals: 2 };
}

// An INR amount set by the team (offer threshold, free-delivery level) in the
// shopper's currency — the same maths as the server.
export function localAmount(inr, code) {
  return amountFromInr(inr, currencyMarket(code));
}
