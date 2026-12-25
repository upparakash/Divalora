import { env } from "../../config/env.js";

// Shiprocket external API (https://apidocs.shiprocket.in). Built to the
// published API; verify against a real account before relying on it.
// Manual shipping (typing courier + AWB in the admin) never depends on this.

const API = "https://apiv2.shiprocket.in/v1/external";

export function shiprocketConfigured() {
  return Boolean(env.shiprocket.email && env.shiprocket.password);
}

let token = null;
let tokenAt = 0;
const TOKEN_TTL = 8 * 24 * 60 * 60 * 1000; // tokens last 10 days; refresh early

async function getToken(force = false) {
  if (!force && token && Date.now() - tokenAt < TOKEN_TTL) return token;
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: env.shiprocket.email, password: env.shiprocket.password }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) throw new Error(data.message || "Shiprocket login failed — check SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD");
  token = data.token;
  tokenAt = Date.now();
  return token;
}

async function call(method, path, body, retried = false) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await getToken()}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 401 && !retried) {
    await getToken(true);
    return call(method, path, body, true);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.errors ? Object.values(data.errors).flat().join("; ") : "";
    throw new Error(`Shiprocket: ${data.message || res.status}${detail ? ` — ${detail}` : ""}`);
  }
  return data;
}

// Can a courier deliver to this PIN, and roughly when?
export async function checkServiceability({ pickupPincode, deliveryPincode, weightKg, cod }) {
  const q = new URLSearchParams({ pickup_postcode: pickupPincode, delivery_postcode: deliveryPincode, weight: String(weightKg), cod: cod ? "1" : "0" });
  const data = await call("GET", `/courier/serviceability/?${q}`);
  const couriers = data?.data?.available_courier_companies || [];
  if (!couriers.length) return { serviceable: false };
  const fastest = couriers.reduce((a, b) => (Number(a.estimated_delivery_days || 99) <= Number(b.estimated_delivery_days || 99) ? a : b));
  return {
    serviceable: true,
    etd: fastest.etd || null,
    days: Number(fastest.estimated_delivery_days) || null,
    codAvailable: couriers.some((c) => c.cod === 1),
  };
}

// Creates the shipment in Shiprocket from our order.
export async function createShipment(order, items, parcel) {
  const a = order.shipTo;
  const date = new Date(order.placedAt || order.createdAt);
  const body = {
    order_id: order.number,
    order_date: date.toISOString().slice(0, 16).replace("T", " "),
    pickup_location: env.shiprocket.pickupLocation,
    billing_customer_name: a.fullName.split(" ")[0],
    billing_last_name: a.fullName.split(" ").slice(1).join(" ") || ".",
    billing_address: a.line1,
    billing_address_2: [a.line2, a.landmark].filter(Boolean).join(", "),
    billing_city: a.city,
    billing_pincode: a.pincode,
    billing_state: a.state,
    billing_country: "India",
    billing_email: order.contactEmail || "",
    billing_phone: (a.phone || order.contactPhone || "").replace(/\D/g, "").slice(-10),
    shipping_is_billing: true,
    order_items: items.map((i) => ({
      name: `${i.name}${i.colorway ? ` (${i.colorway})` : ""}`.slice(0, 100),
      sku: i.sku,
      units: i.quantity,
      selling_price: Number(i.unitPrice),
      hsn: i.hsn || "",
    })),
    payment_method: order.paymentMethod === "cod" ? "COD" : "Prepaid",
    shipping_charges: Number(order.shippingFee),
    sub_total: Number(order.total) - Number(order.shippingFee),
    length: parcel.lengthCm,
    breadth: parcel.breadthCm,
    height: parcel.heightCm,
    weight: parcel.weightKg,
  };
  const data = await call("POST", "/orders/create/adhoc", body);
  return { shiprocketOrderId: String(data.order_id), shipmentId: String(data.shipment_id) };
}

// Picks a courier and issues the AWB (tracking number).
export async function assignAwb(shipmentId) {
  const data = await call("POST", "/courier/assign/awb", { shipment_id: shipmentId });
  const r = data?.response?.data || {};
  if (!r.awb_code) throw new Error("Shiprocket: no courier could be assigned for this shipment");
  return { awb: r.awb_code, courier: r.courier_name || "Courier" };
}

export async function requestPickup(shipmentId) {
  return call("POST", "/courier/generate/pickup", { shipment_id: [shipmentId] });
}

export async function getLabelUrl(shipmentId) {
  const data = await call("POST", "/courier/generate/label", { shipment_id: [shipmentId] });
  return data.label_url || null;
}

export async function cancelShipment(shiprocketOrderId) {
  return call("POST", "/orders/cancel", { ids: [Number(shiprocketOrderId)] });
}

export function trackingUrlFor(awb) {
  return `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;
}
