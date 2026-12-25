import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { Op } from "sequelize";
import rateLimit from "express-rate-limit";
import { OAuth2Client } from "google-auth-library";
import { env } from "../config/env.js";
import { Customer, CustomerAddress, OtpCode, PasswordReset } from "../models/index.js";
import { ADDRESS_LABELS } from "../models/CustomerAddress.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { normalizePhone, cleanString, EMAIL_RE } from "../utils/phone.js";
import { isCountry, country as countryInfo, checkPostal, toE164 } from "../utils/countries.js";
import { loadCustomer, requireCustomer, setCustomerSession, clearCustomerSession, publicCustomer } from "../middleware/customerAuth.js";
import { linkCustomerToCrm } from "../services/customers.js";
import { sendOtpSms, smsAvailable } from "../services/sms.js";
import { sendMail, renderEmail } from "../services/mailer.js";
import { INDIAN_STATES } from "../utils/indianStates.js";

export const accountRouter = Router();
accountRouter.use("/account", loadCustomer);

const limiter = (limit, message) =>
  rateLimit({ windowMs: 15 * 60 * 1000, limit, standardHeaders: "draft-8", legacyHeaders: false, message: { error: message } });
const signInLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts — please wait 15 minutes and try again." },
});
const otpSendLimiter = limiter(6, "Too many codes requested — please wait 15 minutes.");
const resetLimiter = limiter(5, "Too many requests — please wait 15 minutes.");

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const MIN_PASSWORD = 8;

function validPassword(p) {
  return typeof p === "string" && p.length >= MIN_PASSWORD && p.length <= 128;
}

async function signIn(res, customer) {
  customer.lastLoginAt = new Date();
  await customer.save();
  setCustomerSession(res, customer);
  res.json(publicCustomer(customer));
}

// ---- Who am I -----------------------------------------------------------------

accountRouter.get("/account/me", (req, res) => {
  res.json(req.customer ? publicCustomer(req.customer) : null);
});

accountRouter.post("/account/logout", (_req, res) => {
  clearCustomerSession(res);
  res.status(204).end();
});

// ---- Email + password -----------------------------------------------------------

// Email-first sign-in (the sign-in page asks for the email, then shows either
// "enter your password" or "create your account"). Like the phone-code
// flow's isNew, this reveals whether an address has an account, so it's
// rate-limited tightly.
const lookupLimiter = limiter(20, "Too many attempts — please wait 15 minutes and try again.");
accountRouter.post(
  "/account/lookup",
  lookupLimiter,
  asyncHandler(async (req, res) => {
    const email = cleanString(req.body?.email, 160)?.toLowerCase();
    if (!email || !EMAIL_RE.test(email)) return res.status(400).json({ error: "Please enter a valid email" });
    const customer = await Customer.scope("withPassword").findOne({ where: { email }, attributes: ["id", "passwordHash", "googleSub", "isActive"] });
    if (!customer || !customer.isActive) return res.json({ exists: false });
    res.json({ exists: true, hasPassword: !!customer.passwordHash, hasGoogle: !!customer.googleSub });
  })
);

accountRouter.post(
  "/account/register",
  signInLimiter,
  asyncHandler(async (req, res) => {
    const name = cleanString(req.body?.name, 120);
    const email = cleanString(req.body?.email, 160)?.toLowerCase();
    const { password } = req.body || {};
    if (!name) return res.status(400).json({ error: "Please enter your name" });
    if (!email || !EMAIL_RE.test(email)) return res.status(400).json({ error: "Please enter a valid email" });
    if (!validPassword(password)) return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD} characters` });
    if (await Customer.count({ where: { email } })) {
      return res.status(409).json({ error: "An account with this email already exists — please sign in" });
    }
    const customer = await Customer.create({ name, email, passwordHash: await bcrypt.hash(password, 12) });
    await linkCustomerToCrm(customer, { how: "email" });
    res.status(201);
    await signIn(res, customer);
  })
);

accountRouter.post(
  "/account/login",
  signInLimiter,
  asyncHandler(async (req, res) => {
    const email = cleanString(req.body?.email, 160)?.toLowerCase();
    const { password } = req.body || {};
    if (!email || typeof password !== "string") return res.status(400).json({ error: "Enter your email and password" });
    const customer = await Customer.scope("withPassword").findOne({ where: { email } });
    const ok = await bcrypt.compare(password, customer?.passwordHash || DUMMY_HASH);
    if (!customer || !ok || !customer.isActive) {
      return res.status(401).json({ error: customer && !customer.passwordHash && customer.isActive ? "This account signs in with Google or a phone code" : "Incorrect email or password" });
    }
    await signIn(res, customer);
  })
);

// ---- Phone (OTP) ------------------------------------------------------------------

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;

accountRouter.post(
  "/account/otp/send",
  otpSendLimiter,
  asyncHandler(async (req, res) => {
    if (!smsAvailable()) return res.status(503).json({ error: "Phone sign-in isn't available right now — please use email" });
    const phone = normalizePhone(req.body?.phone);
    // SMS codes go through MSG91 (India only). Shoppers abroad sign in with email or Google.
    if (!phone || !phone.startsWith("+91")) return res.status(400).json({ error: "Phone codes work with Indian (+91) mobile numbers — please continue with your email or Google instead" });

    const recent = await OtpCode.findOne({ where: { phone }, order: [["createdAt", "DESC"]] });
    if (recent && Date.now() - recent.createdAt.getTime() < OTP_RESEND_MS) {
      return res.status(429).json({ error: "Please wait a few seconds before requesting another code" });
    }
    const hourly = await OtpCode.count({ where: { phone, createdAt: { [Op.gt]: new Date(Date.now() - 60 * 60 * 1000) } } });
    if (hourly >= 5) return res.status(429).json({ error: "Too many codes for this number — please try again in an hour" });

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    await OtpCode.create({ phone, codeHash: await bcrypt.hash(code, 8), expiresAt: new Date(Date.now() + OTP_TTL_MS), ip: req.ip });
    const result = await sendOtpSms(phone, code);
    if (!result.sent) return res.status(502).json({ error: result.error });
    const isNew = !(await Customer.count({ where: { phone } }));
    res.json({ ok: true, isNew });
  })
);

accountRouter.post(
  "/account/otp/verify",
  signInLimiter,
  asyncHandler(async (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    const code = String(req.body?.code || "").replace(/\D/g, "");
    if (!phone || code.length !== 6) return res.status(400).json({ error: "Enter the 6-digit code" });

    const otp = await OtpCode.findOne({ where: { phone, consumedAt: null }, order: [["createdAt", "DESC"]] });
    if (!otp || otp.expiresAt < new Date()) return res.status(400).json({ error: "This code has expired — please request a new one" });
    if (otp.attempts >= OTP_MAX_ATTEMPTS) return res.status(429).json({ error: "Too many wrong attempts — please request a new code" });
    if (!(await bcrypt.compare(code, otp.codeHash))) {
      otp.attempts += 1;
      await otp.save();
      return res.status(400).json({ error: "That code isn't right — please check and try again" });
    }
    let customer = await Customer.findOne({ where: { phone } });
    if (customer && !customer.isActive) return res.status(403).json({ error: "This account is disabled" });
    const name = cleanString(req.body?.name, 120);
    // New number: ask for a name first, without using up the (correct) code.
    if (!customer && !name) return res.status(400).json({ error: "Please enter your name", needsName: true });

    otp.consumedAt = new Date();
    await otp.save();

    if (!customer) {
      customer = await Customer.create({ name, phone, phoneVerifiedAt: new Date() });
      await linkCustomerToCrm(customer, { how: "phone" });
    } else if (!customer.phoneVerifiedAt) {
      customer.phoneVerifiedAt = new Date();
    }
    await signIn(res, customer);
  })
);

// ---- Google -------------------------------------------------------------------------

let googleClient = null;

accountRouter.post(
  "/account/google",
  signInLimiter,
  asyncHandler(async (req, res) => {
    if (!env.auth.googleClientId) return res.status(503).json({ error: "Google sign-in isn't available" });
    googleClient ||= new OAuth2Client(env.auth.googleClientId);
    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({ idToken: String(req.body?.credential || ""), audience: env.auth.googleClientId });
      payload = ticket.getPayload();
    } catch {
      return res.status(401).json({ error: "Google sign-in failed — please try again" });
    }
    if (!payload?.sub || !payload.email || !payload.email_verified) {
      return res.status(401).json({ error: "Your Google account email isn't verified" });
    }
    const email = payload.email.toLowerCase();

    let customer = await Customer.findOne({ where: { googleSub: payload.sub } });
    if (!customer) {
      // Same verified email as an existing account: link Google to it.
      customer = await Customer.findOne({ where: { email } });
      if (customer) {
        customer.googleSub = payload.sub;
        customer.emailVerifiedAt ||= new Date();
      } else {
        customer = await Customer.create({ name: cleanString(payload.name, 120) || email.split("@")[0], email, googleSub: payload.sub, emailVerifiedAt: new Date() });
        await linkCustomerToCrm(customer, { how: "Google" });
      }
    }
    if (!customer.isActive) return res.status(403).json({ error: "This account is disabled" });
    await signIn(res, customer);
  })
);

// ---- Password reset --------------------------------------------------------------------

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

accountRouter.post(
  "/account/password/forgot",
  resetLimiter,
  asyncHandler(async (req, res) => {
    const email = cleanString(req.body?.email, 160)?.toLowerCase();
    // Same response whether or not the account exists.
    res.json({ ok: true });
    if (!email) return;
    const customer = await Customer.findOne({ where: { email, isActive: true } });
    if (!customer) return;
    const token = crypto.randomBytes(32).toString("base64url");
    await PasswordReset.create({ customerId: customer.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 60 * 60 * 1000) });
    const link = `${env.siteUrl}/account/reset?token=${token}`;
    const { html, text } = renderEmail({
      heading: "Reset your password",
      intro: "We received a request to reset the password for your DIVELORA account. This link works for one hour. If you didn't ask for this, you can ignore this email.",
      ctaLabel: "Choose a new password",
      ctaHref: link,
      footer: "You're receiving this because a password reset was requested for your DIVELORA account.",
    });
    const result = await sendMail({ to: email, subject: "Reset your DIVELORA password", html, text });
    if (!result.sent && env.isDev) console.log(`[mail disabled] Password reset link: ${link}`);
  })
);

accountRouter.post(
  "/account/password/reset",
  resetLimiter,
  asyncHandler(async (req, res) => {
    const { token, password } = req.body || {};
    if (!validPassword(password)) return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD} characters` });
    const reset = typeof token === "string" ? await PasswordReset.findOne({ where: { tokenHash: sha256(token), usedAt: null } }) : null;
    if (!reset || reset.expiresAt < new Date()) return res.status(400).json({ error: "This link has expired — please request a new one" });
    const customer = await Customer.findByPk(reset.customerId);
    if (!customer || !customer.isActive) return res.status(400).json({ error: "This link has expired — please request a new one" });
    reset.usedAt = new Date();
    await reset.save();
    customer.passwordHash = await bcrypt.hash(password, 12);
    customer.tokenVersion += 1; // signs out every other device
    customer.emailVerifiedAt ||= new Date(); // they proved they own the inbox
    await signIn(res, customer);
  })
);

// ---- Profile -------------------------------------------------------------------------------

accountRouter.put(
  "/account/me",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const c = req.customer;
    const body = req.body || {};
    if (body.name !== undefined) {
      const name = cleanString(body.name, 120);
      if (!name) return res.status(400).json({ error: "Please enter your name" });
      c.name = name;
    }
    if (body.email !== undefined && body.email !== c.email) {
      if (c.googleSub) return res.status(400).json({ error: "Your email comes from your Google account" });
      const email = cleanString(body.email, 160)?.toLowerCase() || null;
      if (!email && !c.phone) return res.status(400).json({ error: "Keep an email or phone number on your account" });
      if (email && !EMAIL_RE.test(email)) return res.status(400).json({ error: "Please enter a valid email" });
      if (email && (await Customer.count({ where: { email, id: { [Op.ne]: c.id } } }))) {
        return res.status(409).json({ error: "That email is used by another account" });
      }
      c.email = email;
      c.emailVerifiedAt = null;
    }
    await c.save();
    res.json(publicCustomer(c));
  })
);

accountRouter.put(
  "/account/password",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!validPassword(newPassword)) return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD} characters` });
    const c = await Customer.scope("withPassword").findByPk(req.customer.id);
    if (c.passwordHash && !(await bcrypt.compare(String(currentPassword || ""), c.passwordHash))) {
      return res.status(400).json({ error: "Your current password is incorrect" });
    }
    if (!c.email) return res.status(400).json({ error: "Add an email address first — you sign in with it and your password" });
    c.passwordHash = await bcrypt.hash(newPassword, 12);
    c.tokenVersion += 1;
    await c.save();
    setCustomerSession(res, c); // keep this device signed in
    res.status(204).end();
  })
);

// ---- Addresses --------------------------------------------------------------------------------

// Any country. India: state from the list, 6-digit PIN, +91 mobile.
// Elsewhere: state/region optional, postal code checked per country, phone in
// international (E.164) form.
function readAddress(body) {
  const country = String(body.country || "IN").toUpperCase();
  if (!isCountry(country)) return { error: "Choose a country" };
  const dial = countryInfo(country).dial;
  const phone = typeof body.phone === "string" && !body.phone.trim().startsWith("+") && country === "IN" ? normalizePhone(body.phone) : toE164(body.phone, dial);
  const a = {
    label: ADDRESS_LABELS.includes(body.label) ? body.label : "home",
    country,
    fullName: cleanString(body.fullName, 120),
    phone,
    line1: cleanString(body.line1, 200),
    line2: cleanString(body.line2, 200),
    landmark: cleanString(body.landmark, 120),
    city: cleanString(body.city, 80),
    state: cleanString(body.state, 80),
    pincode: null,
  };
  if (!a.fullName) return { error: "Enter the recipient's name" };
  if (!a.phone) return { error: "Enter a phone number for the courier" };
  if (country === "IN" && (!/^\+91[6-9]\d{9}$/.test(a.phone))) return { error: "Enter a valid Indian mobile number" };
  if (country !== "IN" && !a.phone) return { error: "Enter a valid phone number with its country code" };
  if (!a.line1) return { error: country === "IN" ? "Enter the house / flat and street" : "Enter the street address" };
  if (!a.city) return { error: "Enter the city" };
  if (country === "IN" && !INDIAN_STATES.includes(a.state)) return { error: "Choose a state" };
  const postal = checkPostal(country, body.pincode);
  if (postal.error) return { error: postal.error };
  a.pincode = postal.value;
  return { data: a };
}

const MAX_ADDRESSES = 10;

accountRouter.get(
  "/account/addresses",
  requireCustomer,
  asyncHandler(async (req, res) => {
    res.json(await CustomerAddress.findAll({ where: { customerId: req.customer.id }, order: [["isDefault", "DESC"], ["updatedAt", "DESC"]] }));
  })
);

async function makeDefault(customerId, addressId) {
  await CustomerAddress.update({ isDefault: false }, { where: { customerId, id: { [Op.ne]: addressId } } });
  await CustomerAddress.update({ isDefault: true }, { where: { customerId, id: addressId } });
}

accountRouter.post(
  "/account/addresses",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const { data, error } = readAddress(req.body || {});
    if (error) return res.status(400).json({ error });
    const count = await CustomerAddress.count({ where: { customerId: req.customer.id } });
    if (count >= MAX_ADDRESSES) return res.status(400).json({ error: `You can save up to ${MAX_ADDRESSES} addresses` });
    const address = await CustomerAddress.create({ ...data, customerId: req.customer.id });
    if (count === 0 || req.body.isDefault) await makeDefault(req.customer.id, address.id);
    res.status(201).json(await address.reload());
  })
);

accountRouter.put(
  "/account/addresses/:id",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const address = await CustomerAddress.findOne({ where: { id: req.params.id, customerId: req.customer.id } });
    if (!address) return res.status(404).json({ error: "Address not found" });
    if (req.body?.isDefault === true && Object.keys(req.body).length === 1) {
      await makeDefault(req.customer.id, address.id);
      return res.json(await address.reload());
    }
    const { data, error } = readAddress(req.body || {});
    if (error) return res.status(400).json({ error });
    await address.update(data);
    if (req.body.isDefault) await makeDefault(req.customer.id, address.id);
    res.json(await address.reload());
  })
);

accountRouter.delete(
  "/account/addresses/:id",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const address = await CustomerAddress.findOne({ where: { id: req.params.id, customerId: req.customer.id } });
    if (!address) return res.status(404).json({ error: "Address not found" });
    await address.destroy();
    if (address.isDefault) {
      const next = await CustomerAddress.findOne({ where: { customerId: req.customer.id }, order: [["updatedAt", "DESC"]] });
      if (next) await makeDefault(req.customer.id, next.id);
    }
    res.status(204).end();
  })
);

export function authOptions() {
  return { google: env.auth.googleClientId || null, phone: smsAvailable() };
}
