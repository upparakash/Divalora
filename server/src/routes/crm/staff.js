import { Router } from "express";
import bcrypt from "bcryptjs";
import { Op } from "sequelize";
import { Staff, STAFF_ROLES } from "../../models/Staff.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireRole, publicStaff } from "../../middleware/requireAdminAuth.js";
import { cleanString, EMAIL_RE } from "../../utils/phone.js";

export const staffRouter = Router();

const USERNAME_RE = /^[a-z0-9._-]{3,60}$/;

// Any signed-in staff member can see the team (to assign contacts/tasks).
staffRouter.get(
  "/admin/staff",
  asyncHandler(async (req, res) => {
    const where = req.query.active === "true" ? { isActive: true } : {};
    const staff = await Staff.findAll({ where, order: [["isActive", "DESC"], ["name", "ASC"]] });
    res.json(staff);
  })
);

function readStaffBody(body, { partial }) {
  const out = {};
  if (!partial || body.name !== undefined) {
    out.name = cleanString(body.name, 120);
    if (!out.name) return { error: "Name is required" };
  }
  if (!partial || body.username !== undefined) {
    out.username = cleanString(body.username, 60)?.toLowerCase();
    if (!out.username || !USERNAME_RE.test(out.username)) {
      return { error: "Username must be 3–60 characters: letters, numbers, dot, dash or underscore" };
    }
  }
  if (body.email !== undefined) {
    out.email = cleanString(body.email, 160)?.toLowerCase() || null;
    if (out.email && !EMAIL_RE.test(out.email)) return { error: "Please enter a valid email" };
  }
  if (!partial || body.role !== undefined) {
    out.role = body.role;
    if (!STAFF_ROLES.includes(out.role)) return { error: "Unknown role" };
  }
  if (body.isActive !== undefined) out.isActive = !!body.isActive;
  if (!partial || body.password) {
    if (typeof body.password !== "string" || body.password.length < 10) {
      return { error: "Password must be at least 10 characters" };
    }
    out.password = body.password;
  }
  return { data: out };
}

async function assertUnique({ username, email }, excludeId) {
  const or = [];
  if (username) or.push({ username });
  if (email) or.push({ email });
  if (!or.length) return null;
  const where = { [Op.or]: or };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  const clash = await Staff.findOne({ where });
  if (!clash) return null;
  return clash.username === username ? "That username is already taken" : "That email is already in use";
}

staffRouter.post(
  "/admin/staff",
  requireRole("owner"),
  asyncHandler(async (req, res) => {
    const { data, error } = readStaffBody(req.body || {}, { partial: false });
    if (error) return res.status(400).json({ error });
    const clash = await assertUnique(data);
    if (clash) return res.status(409).json({ error: clash });

    const { password, ...rest } = data;
    const staff = await Staff.create({ ...rest, passwordHash: await bcrypt.hash(password, 12) });
    res.status(201).json(publicStaff(staff));
  })
);

staffRouter.put(
  "/admin/staff/:id",
  requireRole("owner"),
  asyncHandler(async (req, res) => {
    const staff = await Staff.findByPk(req.params.id);
    if (!staff) return res.status(404).json({ error: "Staff member not found" });

    const { data, error } = readStaffBody(req.body || {}, { partial: true });
    if (error) return res.status(400).json({ error });
    const clash = await assertUnique(data, staff.id);
    if (clash) return res.status(409).json({ error: clash });

    // Never leave the business without an active owner.
    const losingOwner = staff.role === "owner" && staff.isActive && ((data.role && data.role !== "owner") || data.isActive === false);
    if (losingOwner) {
      const otherOwners = await Staff.count({ where: { role: "owner", isActive: true, id: { [Op.ne]: staff.id } } });
      if (!otherOwners) return res.status(400).json({ error: "There must always be at least one active Owner" });
    }

    const { password, ...rest } = data;
    Object.assign(staff, rest);
    if (password) staff.passwordHash = await bcrypt.hash(password, 12);
    await staff.save();
    res.json(publicStaff(staff));
  })
);
