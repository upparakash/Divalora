import geoip from "fast-geoip";
import { CustomerAddress, GeoEvent } from "../models/index.js";
import { INDIAN_STATES } from "../utils/indianStates.js";

// Approximate location for the admin world map. Only a country and (for
// India) a state are kept; the IP address itself is never stored.
//
// Order of preference: the order's delivery address → the customer's saved
// default address → an offline IP lookup (GeoLite2 data bundled with
// fast-geoip — no request leaves the server).

// ISO 3166-2:IN subdivision codes (old and new) → state / UT names.
const IN_CODES = {
  AN: "Andaman and Nicobar Islands", AP: "Andhra Pradesh", AR: "Arunachal Pradesh", AS: "Assam", BR: "Bihar",
  CH: "Chandigarh", CT: "Chhattisgarh", CG: "Chhattisgarh", DH: "Dadra and Nagar Haveli and Daman and Diu",
  DN: "Dadra and Nagar Haveli and Daman and Diu", DD: "Dadra and Nagar Haveli and Daman and Diu", DL: "Delhi",
  GA: "Goa", GJ: "Gujarat", HR: "Haryana", HP: "Himachal Pradesh", JK: "Jammu and Kashmir", JH: "Jharkhand",
  KA: "Karnataka", KL: "Kerala", LA: "Ladakh", LD: "Lakshadweep", MP: "Madhya Pradesh", MH: "Maharashtra",
  MN: "Manipur", ML: "Meghalaya", MZ: "Mizoram", NL: "Nagaland", OR: "Odisha", OD: "Odisha", PY: "Puducherry",
  PB: "Punjab", RJ: "Rajasthan", SK: "Sikkim", TN: "Tamil Nadu", TG: "Telangana", TS: "Telangana", TR: "Tripura",
  UP: "Uttar Pradesh", UT: "Uttarakhand", UK: "Uttarakhand", WB: "West Bengal",
};

const PRIVATE_IP = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|fc|fd|fe80)/i;

function clientIp(req) {
  const ip = (req?.ip || "").replace(/^::ffff:/, "");
  return ip && !PRIVATE_IP.test(ip) ? ip : null;
}

async function fromIp(req) {
  const ip = clientIp(req);
  if (!ip) return null;
  try {
    const r = await geoip.lookup(ip);
    if (!r?.country) return null;
    return { country: r.country, region: r.country === "IN" ? IN_CODES[r.region] || null : null, source: "ip" };
  } catch {
    return null;
  }
}

function fromAddress(a) {
  if (!a) return null;
  const country = a.country || "IN";
  if (country !== "IN") return { country, region: null, source: "address" };
  return INDIAN_STATES.includes(a.state) ? { country: "IN", region: a.state, source: "address" } : null;
}

export async function locate({ req, customerId, shipTo } = {}) {
  if (shipTo) {
    const loc = fromAddress(shipTo);
    if (loc) return loc;
  }
  if (customerId) {
    const address = await CustomerAddress.findOne({ where: { customerId }, order: [["isDefault", "DESC"], ["updatedAt", "DESC"]], attributes: ["state", "country"] });
    const loc = fromAddress(address);
    if (loc) return loc;
  }
  return (await fromIp(req)) || { country: null, region: null, source: null };
}

// Never lets a map entry break the action that caused it.
export async function recordGeoEvent(type, { req, customerId, productId = null, orderId = null, amount = 0, shipTo } = {}) {
  try {
    const loc = await locate({ req, customerId, shipTo });
    await GeoEvent.create({ type, customerId, productId, orderId, amount, ...loc });
  } catch (err) {
    console.error("[geo]", err.message);
  }
}

export async function removeGeoEvent(type, { customerId, productId }) {
  // Unliking / removing from the wishlist takes the most recent mark back off the map.
  const last = await GeoEvent.findOne({ where: { type, customerId, productId }, order: [["id", "DESC"]] }).catch(() => null);
  if (last) await last.destroy().catch(() => {});
}
