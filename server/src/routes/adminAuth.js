import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Op } from "sequelize";
import { env } from "../config/env.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { requireAdminAuth, publicStaff } from "../middleware/requireAdminAuth.js";
import { loginLimiter } from "../middleware/rateLimits.js";
import { COOKIE_NAME, TOKEN_TTL, COOKIE_MAX_AGE_MS } from "../config/auth.js";
import { Staff } from "../models/Staff.js";
import { cleanString, EMAIL_RE } from "../utils/phone.js";
import { mailConfigured, sendMail, renderEmail } from "../services/mailer.js";
import { sendDigestTo } from "../services/notifications.js";

export const adminAuthRouter = Router();

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  maxAge: COOKIE_MAX_AGE_MS,
};

// Compared against when the username doesn't exist, so a wrong username
// takes as long as a wrong password and doesn't reveal which accounts exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

// First run: the staff table is empty, so the original single admin login
// from server/.env becomes the first Owner account. After that, every login
// is checked against the staff table only.
async function bootstrapOwner(username, password) {
  if ((await Staff.count()) > 0) return null;
  if (username !== env.admin.username) return null;
  if (!(await bcrypt.compare(password, env.admin.passwordHash))) return null;
  return Staff.scope("withPassword").create({
    name: "Owner",
    username: env.admin.username,
    passwordHash: env.admin.passwordHash,
    role: "owner",
  });
}

adminAuthRouter.post(
  "/admin/login",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== "string" || typeof password !== "string" || !username || !password) {
      return res.status(400).json({ error: "Username and password are required" });
    }
    const login = username.trim().toLowerCase();

    let staff = await Staff.scope("withPassword").findOne({
      where: { [Op.or]: [{ username: login }, { email: login }] },
    });
    const valid = await bcrypt.compare(password, staff?.passwordHash || DUMMY_HASH);

    if (!staff) staff = await bootstrapOwner(login, password);
    else if (!valid || !staff.isActive) staff = null;

    if (!staff) {
      return res.status(401).json({ error: "Invalid username or password" });
    }

    staff.lastLoginAt = new Date();
    await staff.save();

    const token = jwt.sign({ sub: staff.id }, env.jwtSecret, { expiresIn: TOKEN_TTL });
    res.cookie(COOKIE_NAME, token, cookieOptions);
    res.json(publicStaff(staff));
  })
);

adminAuthRouter.post("/admin/logout", (_req, res) => {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite: "lax", secure: cookieOptions.secure });
  res.status(204).end();
});

adminAuthRouter.get("/admin/me", requireAdminAuth, (req, res) => {
  res.json(publicStaff(req.staff));
});

adminAuthRouter.put(
  "/admin/me/password",
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof newPassword !== "string" || newPassword.length < 10) {
      return res.status(400).json({ error: "New password must be at least 10 characters" });
    }
    const staff = await Staff.scope("withPassword").findByPk(req.staff.id);
    if (typeof currentPassword !== "string" || !(await bcrypt.compare(currentPassword, staff.passwordHash))) {
      return res.status(400).json({ error: "Current password is incorrect" });
    }
    staff.passwordHash = await bcrypt.hash(newPassword, 12);
    await staff.save();
    res.status(204).end();
  })
);

// Own profile: email (for notifications) and notification preferences.
adminAuthRouter.put(
  "/admin/me",
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const staff = req.staff;
    if (body.email !== undefined) {
      const email = cleanString(body.email, 160)?.toLowerCase() || null;
      if (email && !EMAIL_RE.test(email)) return res.status(400).json({ error: "Please enter a valid email" });
      if (email && (await Staff.count({ where: { email, id: { [Op.ne]: staff.id } } }))) {
        return res.status(409).json({ error: "That email is already used by another staff member" });
      }
      staff.email = email;
    }
    if (body.notifyNewLeads !== undefined) staff.notifyNewLeads = !!body.notifyNewLeads;
    if (body.dailyDigest !== undefined) staff.dailyDigest = !!body.dailyDigest;
    await staff.save();
    res.json(publicStaff(staff));
  })
);

adminAuthRouter.get("/admin/notifications/status", requireAdminAuth, (_req, res) => {
  res.json({ mailConfigured: mailConfigured(), digestHour: env.digestHour });
});

// "Send me a test" — a sample alert, or today's real summary.
adminAuthRouter.post(
  "/admin/me/test-email",
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    const staff = req.staff;
    if (!staff.email) return res.status(400).json({ error: "Add your email address first" });
    let result;
    if (req.body?.kind === "digest") {
      result = await sendDigestTo(staff);
    } else {
      const { html, text } = renderEmail({
        heading: "Test notification",
        intro: `Hello ${staff.name}, email notifications from the DIVELORA CRM are working.`,
        ctaLabel: "Open the CRM",
        ctaHref: `${env.siteUrl}/admin`,
      });
      result = await sendMail({ to: staff.email, subject: "DIVELORA CRM — test notification", html, text });
    }
    if (!result.sent) return res.status(400).json({ error: result.error });
    res.json({ ok: true });
  })
);
