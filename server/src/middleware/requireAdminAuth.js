import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { COOKIE_NAME } from "../config/auth.js";
import { Staff } from "../models/Staff.js";

// Verifies the session cookie and loads the staff member fresh from the
// database, so deactivating someone or changing their role takes effect on
// their very next request rather than when their token expires.
export async function requireAdminAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return res.status(401).json({ error: "Not authenticated" });

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    return res.status(401).json({ error: "Session expired, please log in again" });
  }

  try {
    const staff = Number.isInteger(payload.sub) ? await Staff.findByPk(payload.sub) : null;
    if (!staff || !staff.isActive) {
      return res.status(401).json({ error: "Session expired, please log in again" });
    }
    req.staff = staff;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.staff || !roles.includes(req.staff.role)) {
      return res.status(403).json({ error: "You don't have permission to do this" });
    }
    next();
  };
}

export function publicStaff(staff) {
  return {
    id: staff.id,
    name: staff.name,
    username: staff.username,
    email: staff.email,
    role: staff.role,
    notifyNewLeads: staff.notifyNewLeads,
    dailyDigest: staff.dailyDigest,
  };
}
