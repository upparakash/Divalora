import crypto from "crypto";
import { env } from "../../config/env.js";
import { decimalsOf } from "../../utils/currencies.js";

// Razorpay Orders API (https://razorpay.com/docs/api/). No SDK — plain HTTPS
// with Basic auth. Amounts are in the currency's smallest unit (paise, cents;
// yen have none). Charging in a currency other than INR needs International
// Payments switched on in the Razorpay Dashboard.

const API = "https://api.razorpay.com/v1";

export function razorpayConfigured() {
  return Boolean(env.razorpay.keyId && env.razorpay.keySecret);
}

async function call(method, path, body) {
  const auth = Buffer.from(`${env.razorpay.keyId}:${env.razorpay.keySecret}`).toString("base64");
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.description || `Razorpay error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const toMinorUnits = (amount, currency = "INR") => Math.round(Number(amount) * 10 ** decimalsOf(currency));
export const toPaise = (amount) => toMinorUnits(amount, "INR");

export function createGatewayOrder({ amount, currency = "INR", receipt, notes }) {
  return call("POST", "/orders", { amount: toMinorUnits(amount, currency), currency, receipt, notes, payment_capture: 1 });
}

export function fetchPayment(paymentId) {
  return call("GET", `/payments/${encodeURIComponent(paymentId)}`);
}

export function refundPayment(paymentId, amount, notes, currency = "INR") {
  return call("POST", `/payments/${encodeURIComponent(paymentId)}/refund`, { amount: toMinorUnits(amount, currency), notes, speed: "normal" });
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Checkout success callback: signature = HMAC_SHA256(order_id|payment_id, key_secret).
export function verifyCheckoutSignature({ orderId, paymentId, signature }) {
  const expected = crypto.createHmac("sha256", env.razorpay.keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqual(expected, signature);
}

// Webhooks: X-Razorpay-Signature = HMAC_SHA256(raw body, webhook secret).
export function verifyWebhookSignature(rawBody, signature) {
  if (!env.razorpay.webhookSecret || !signature) return false;
  const expected = crypto.createHmac("sha256", env.razorpay.webhookSecret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}
