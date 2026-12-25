import { Setting } from "../models/Setting.js";
import { normalizePhone, cleanString, EMAIL_RE } from "../utils/phone.js";
import { INDIAN_STATES } from "../utils/indianStates.js";

// Every setting, its type, and whether the public storefront may see it.
// Anything not listed here is rejected.
export const SETTINGS = {
  // Contact
  whatsappNumber: { type: "phone", public: true },
  supportPhone: { type: "phone", public: true },
  supportEmail: { type: "email", public: true },
  storeHours: { type: "text", max: 120, public: true },
  // Social
  instagramUrl: { type: "url", public: true },
  facebookUrl: { type: "url", public: true },
  pinterestUrl: { type: "url", public: true },
  youtubeUrl: { type: "url", public: true },
  // Business (shown on policy pages and invoices)
  legalName: { type: "text", max: 160, public: true },
  businessAddress: { type: "text", max: 400, public: true },
  gstin: { type: "gstin", public: true },
  // Policies
  returnWindowDays: { type: "int", min: 0, max: 90, public: true },
  dispatchDays: { type: "int", min: 0, max: 30, public: true },
  shippingFee: { type: "int", min: 0, max: 100000, public: true },
  freeShippingAbove: { type: "int", min: 0, max: 10000000, public: true },
  // Checkout
  codEnabled: { type: "bool", public: true },
  codMaxAmount: { type: "int", min: 0, max: 10000000, public: true },
  // GST — prices include GST; invoices show the tax inside them.
  gstRate: { type: "decimal", min: 0, max: 28, public: true },
  hsnCode: { type: "hsn", public: false },
  businessState: { type: "state", public: true },
  invoicePrefix: { type: "prefix", public: false },
  // Exports (orders delivered outside India) are zero-rated under a Letter of Undertaking.
  lutNumber: { type: "text", max: 60, public: false },
  iecCode: { type: "text", max: 20, public: false },
  exportInvoiceNote: { type: "text", max: 200, public: false },
  // Parcel used for courier rates and bookings (per order).
  parcelWeightKg: { type: "decimal", min: 0.1, max: 30, public: false },
  parcelLengthCm: { type: "int", min: 1, max: 200, public: false },
  parcelBreadthCm: { type: "int", min: 1, max: 200, public: false },
  parcelHeightCm: { type: "int", min: 1, max: 200, public: false },
  pickupPincode: { type: "pincode", public: false },
  // Analytics
  gaMeasurementId: { type: "ga", public: true },
};

const URL_RE = /^https:\/\/[^\s]+$/i;
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const GA_RE = /^G-[A-Z0-9]{4,12}$/;

// Returns { value } or { error }. Empty input clears the setting (null).
function coerce(key, raw) {
  const def = SETTINGS[key];
  if (raw === null || raw === undefined || raw === "") return { value: null };
  switch (def.type) {
    case "text":
      return { value: cleanString(String(raw), def.max) };
    case "phone": {
      const v = normalizePhone(String(raw));
      return v === undefined ? { error: "Enter a valid phone number" } : { value: v };
    }
    case "email": {
      const v = cleanString(String(raw), 160)?.toLowerCase();
      return v && EMAIL_RE.test(v) ? { value: v } : { error: "Enter a valid email" };
    }
    case "url": {
      const v = cleanString(String(raw), 300);
      return v && URL_RE.test(v) ? { value: v } : { error: "Enter a full link starting with https://" };
    }
    case "gstin": {
      const v = String(raw).trim().toUpperCase();
      return GSTIN_RE.test(v) ? { value: v } : { error: "GSTIN should be 15 characters, e.g. 27ABCDE1234F1Z5" };
    }
    case "ga": {
      const v = String(raw).trim().toUpperCase();
      return GA_RE.test(v) ? { value: v } : { error: "The Google Analytics ID looks like G-XXXXXXXXXX" };
    }
    case "bool":
      return { value: raw === true || raw === "true" || raw === 1 || raw === "1" };
    case "decimal": {
      const n = Number(raw);
      if (!Number.isFinite(n) || n < def.min || n > def.max) return { error: `Enter a number between ${def.min} and ${def.max}` };
      return { value: Math.round(n * 100) / 100 };
    }
    case "hsn": {
      const v = String(raw).trim();
      return /^\d{4,8}$/.test(v) ? { value: v } : { error: "HSN code is 4–8 digits, e.g. 4202" };
    }
    case "state":
      return INDIAN_STATES.includes(raw) ? { value: raw } : { error: "Choose a state" };
    case "prefix": {
      const v = String(raw).trim().toUpperCase();
      // GST invoice numbers may be at most 16 characters: PREFIX/26-27/00001.
      return /^[A-Z0-9]{1,5}$/.test(v) ? { value: v } : { error: "Up to 5 letters or numbers, e.g. DV" };
    }
    case "pincode": {
      const v = String(raw).replace(/\D/g, "");
      return /^[1-9]\d{5}$/.test(v) ? { value: v } : { error: "Enter a 6-digit PIN code" };
    }
    case "int": {
      const n = Number(raw);
      if (!Number.isInteger(n) || n < def.min || n > def.max) return { error: `Enter a whole number between ${def.min} and ${def.max}` };
      return { value: n };
    }
    default:
      return { error: "Unknown setting" };
  }
}

let cache = null;
let cacheAt = 0;
const TTL_MS = 30 * 1000;

export async function getSettings() {
  if (cache && Date.now() - cacheAt < TTL_MS) return cache;
  const rows = await Setting.findAll();
  const out = Object.fromEntries(Object.keys(SETTINGS).map((k) => [k, null]));
  for (const r of rows) if (r.key in SETTINGS) out[r.key] = r.value;
  cache = out;
  cacheAt = Date.now();
  return out;
}

export async function getPublicSettings() {
  const all = await getSettings();
  return Object.fromEntries(Object.entries(all).filter(([k]) => SETTINGS[k].public));
}

// Validates and saves a partial update. Returns { settings } or { errors }.
export async function updateSettings(patch) {
  const errors = {};
  const values = {};
  for (const [key, raw] of Object.entries(patch || {})) {
    if (!(key in SETTINGS)) {
      errors[key] = "Unknown setting";
      continue;
    }
    const { value, error } = coerce(key, raw);
    if (error) errors[key] = error;
    else values[key] = value;
  }
  if (Object.keys(errors).length) return { errors };
  for (const [key, value] of Object.entries(values)) await Setting.upsert({ key, value });
  cache = null;
  return { settings: await getSettings() };
}
