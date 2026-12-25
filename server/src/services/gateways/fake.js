import crypto from "crypto";
import { env } from "../../config/env.js";

// DEVELOPMENT ONLY. Stands in for Razorpay when no keys are configured so
// the full checkout (success, failure, stock, emails, CRM) can be tested.
// env.fakePayments is always false in production.

export function fakePaymentsEnabled() {
  return env.fakePayments;
}

const sign = (s) => crypto.createHmac("sha256", env.jwtSecret).update(`fake:${s}`).digest("hex");

export function createFakeOrder(orderNumber) {
  const id = `fake_order_${orderNumber}`;
  return { id, signature: sign(id) };
}

export function verifyFakePayment({ orderId, paymentId, signature }) {
  return paymentId === `fake_pay_${orderId}` && signature === sign(`${orderId}|${paymentId}`);
}

export function fakePaymentProof(orderId) {
  const paymentId = `fake_pay_${orderId}`;
  return { paymentId, signature: sign(`${orderId}|${paymentId}`) };
}
