import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { Customer } from "../models/index.js";

export const CUSTOMER_COOKIE = "divalora_session";
const TTL_DAYS = 30;

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: env.isProduction,
  path: "/",
};

// Customer sessions use their own cookie and an audience claim, so a staff
// token can never be used as a customer session or the other way round.
export function setCustomerSession(res, customer) {
  const token = jwt.sign({ cid: customer.id, v: customer.tokenVersion }, env.jwtSecret, {
    expiresIn: `${TTL_DAYS}d`,
    audience: "customer",
  });
  res.cookie(CUSTOMER_COOKIE, token, { ...cookieOptions, maxAge: TTL_DAYS * 24 * 60 * 60 * 1000 });
}

export function clearCustomerSession(res) {
  res.clearCookie(CUSTOMER_COOKIE, cookieOptions);
}

// Attaches req.customer when a valid session cookie is present; never rejects.
export async function loadCustomer(req, _res, next) {
  const token = req.cookies?.[CUSTOMER_COOKIE];
  if (!token) return next();
  try {
    const payload = jwt.verify(token, env.jwtSecret, { audience: "customer" });
    // withPassword so publicCustomer can report hasPassword (never sent out).
    const customer = await Customer.scope("withPassword").findByPk(payload.cid);
    if (customer && customer.isActive && customer.tokenVersion === payload.v) req.customer = customer;
  } catch {
    // Expired or invalid — treat as signed out.
  }
  next();
}

export function requireCustomer(req, res, next) {
  if (!req.customer) return res.status(401).json({ error: "Please sign in" });
  next();
}

export function publicCustomer(c) {
  return {
    id: c.id,
    name: c.name,
    email: c.email,
    phone: c.phone,
    emailVerified: !!c.emailVerifiedAt,
    phoneVerified: !!c.phoneVerifiedAt,
    hasPassword: !!c.passwordHash,
    hasGoogle: !!c.googleSub,
  };
}
