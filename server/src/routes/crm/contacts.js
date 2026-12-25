import { Router } from "express";
import { Op, fn, col, where as sqlWhere } from "sequelize";
import { sequelize } from "../../db/sequelize.js";
import { Contact, Activity, Lead, Task, Staff, Customer, CustomerAddress, WishlistItem, CartItem, Product, Order } from "../../models/index.js";
import { priceLines } from "../shop.js";
import { CONTACT_STAGES, CONTACT_SOURCES } from "../../models/Contact.js";
import { MANUAL_ACTIVITY_TYPES } from "../../models/Activity.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireRole } from "../../middleware/requireAdminAuth.js";
import { normalizePhone, cleanString, EMAIL_RE } from "../../utils/phone.js";
import { findContactByIdentity, mergeContactInto } from "../../services/crm.js";

export const contactsRouter = Router();

const STAFF_ATTRS = ["id", "name"];
const STAGE_LABEL = { new: "New", contacted: "Contacted", interested: "Interested", converted: "Converted", lost: "Lost" };

function cleanTags(value) {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set();
  for (const raw of value) {
    const tag = cleanString(String(raw), 40);
    if (tag) seen.add(tag);
  }
  return [...seen].slice(0, 20);
}

// Builds the WHERE clause shared by the list, pipeline and CSV export.
export function contactFilters(query, staff) {
  const where = {};
  const { q, stage, source, tag, assignedTo, view, inactiveDays } = query;

  if (stage && CONTACT_STAGES.includes(stage)) where.stage = stage;
  if (source && CONTACT_SOURCES.includes(source)) where.source = source;
  if (view === "prospects") where.isProspect = true;
  if (view === "subscribers") where.newsletter = true;

  if (assignedTo === "me") where.assignedToId = staff.id;
  else if (assignedTo === "none") where.assignedToId = null;
  else if (assignedTo && /^\d+$/.test(assignedTo)) where.assignedToId = Number(assignedTo);

  const and = [];
  // "Gone quiet": open leads with no activity for N+ days.
  const quietDays = Number.parseInt(inactiveDays, 10);
  if (quietDays > 0) {
    and.push({ lastActivityAt: { [Op.lt]: new Date(Date.now() - quietDays * 24 * 60 * 60 * 1000) } });
    and.push({ stage: { [Op.notIn]: ["converted", "lost"] } });
  }
  if (q) {
    const term = String(q).trim().slice(0, 100);
    const like = { [Op.like]: `%${term}%` };
    const or = [{ name: like }, { email: like }, { phone: like }, { city: like }];
    const digits = term.replace(/\D/g, "");
    if (digits.length >= 4) or.push({ phone: { [Op.like]: `%${digits}%` } });
    and.push({ [Op.or]: or });
  }
  if (tag) {
    and.push(sqlWhere(fn("JSON_CONTAINS", col("tags"), JSON.stringify(String(tag))), 1));
  }
  if (and.length) where[Op.and] = and;
  return where;
}

const SORTS = {
  recent: [["lastActivityAt", "DESC"], ["id", "DESC"]],
  newest: [["createdAt", "DESC"]],
  name: [["name", "ASC"]],
};

contactsRouter.get(
  "/admin/contacts",
  asyncHandler(async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const { rows, count } = await Contact.findAndCountAll({
      where: contactFilters(req.query, req.staff),
      include: [{ model: Staff, as: "assignedTo", attributes: STAFF_ATTRS }],
      order: SORTS[req.query.sort] || SORTS.recent,
      offset: (page - 1) * limit,
      limit,
    });
    res.json({ items: rows, total: count, page, limit });
  })
);

contactsRouter.get(
  "/admin/contacts/tags",
  asyncHandler(async (_req, res) => {
    const rows = await Contact.findAll({ attributes: ["tags"], where: sqlWhere(fn("JSON_LENGTH", col("tags")), { [Op.gt]: 0 }) });
    const counts = {};
    for (const r of rows) for (const t of r.tags || []) counts[t] = (counts[t] || 0) + 1;
    res.json(Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([tag, count]) => ({ tag, count })));
  })
);

// Board view: prospects grouped by stage (newsletter-only subscribers excluded).
contactsRouter.get(
  "/admin/pipeline",
  asyncHandler(async (req, res) => {
    const base = { ...contactFilters({ ...req.query, stage: undefined }, req.staff), isProspect: true };
    const columns = await Promise.all(
      CONTACT_STAGES.map(async (stage) => {
        const { rows, count } = await Contact.findAndCountAll({
          where: { ...base, stage },
          include: [{ model: Staff, as: "assignedTo", attributes: STAFF_ATTRS }],
          order: SORTS.recent,
          limit: 100,
        });
        return { stage, total: count, items: rows };
      })
    );
    res.json(columns);
  })
);

// ---- Bulk actions ---------------------------------------------------------

const BULK_ACTIONS = ["stage", "assign", "addTag", "removeTag", "delete"];

contactsRouter.post(
  "/admin/contacts/bulk",
  asyncHandler(async (req, res) => {
    const { ids, action, value } = req.body || {};
    if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every(Number.isInteger)) {
      return res.status(400).json({ error: "Select between 1 and 500 contacts" });
    }
    if (!BULK_ACTIONS.includes(action)) return res.status(400).json({ error: "Unknown action" });
    if (action === "delete" && req.staff.role === "sales") {
      return res.status(403).json({ error: "You don't have permission to do this" });
    }

    let assignee = null;
    let tag = null;
    if (action === "stage" && !CONTACT_STAGES.includes(value)) return res.status(400).json({ error: "Unknown stage" });
    if (action === "assign" && value !== null) {
      assignee = await Staff.findByPk(value);
      if (!assignee || !assignee.isActive) return res.status(400).json({ error: "Unknown staff member" });
    }
    if (action === "addTag" || action === "removeTag") {
      tag = cleanString(String(value ?? ""), 40);
      if (!tag) return res.status(400).json({ error: "Enter a tag" });
    }

    const contacts = await Contact.findAll({ where: { id: ids } });
    let changed = 0;
    await sequelize.transaction(async (transaction) => {
      for (const contact of contacts) {
        if (action === "delete") {
          await Activity.destroy({ where: { contactId: contact.id }, transaction });
          await Task.destroy({ where: { contactId: contact.id }, transaction });
          await Lead.update({ contactId: null }, { where: { contactId: contact.id }, transaction });
          await contact.destroy({ transaction });
          changed++;
          continue;
        }
        let activity = null;
        if (action === "stage" && contact.stage !== value) {
          activity = { type: "stage", body: `Moved from ${STAGE_LABEL[contact.stage]} to ${STAGE_LABEL[value]}`, meta: { from: contact.stage, to: value } };
          contact.stage = value;
          contact.isProspect = true;
        } else if (action === "assign" && contact.assignedToId !== (assignee?.id ?? null)) {
          activity = { type: "assignment", body: assignee ? `Assigned to ${assignee.name}` : "Unassigned", meta: { to: assignee?.id ?? null } };
          contact.assignedToId = assignee?.id ?? null;
        } else if (action === "addTag" && !contact.tags.includes(tag)) {
          contact.tags = [...contact.tags, tag].slice(0, 20);
        } else if (action === "removeTag" && contact.tags.includes(tag)) {
          contact.tags = contact.tags.filter((t) => t !== tag);
        } else {
          continue;
        }
        if (activity) {
          contact.lastActivityAt = new Date();
          await Activity.create({ ...activity, contactId: contact.id, staffId: req.staff.id }, { transaction });
        }
        await contact.save({ transaction });
        changed++;
      }
    });
    res.json({ changed });
  })
);

// ---- Duplicates & merge ---------------------------------------------------

function nameKey(name) {
  return (name || "").toLowerCase().replace(/[^a-z\u0900-\u097f]+/g, " ").trim();
}

// Groups of contacts that are probably the same person: same name, or the
// same last 10 phone digits stored in different formats.
contactsRouter.get(
  "/admin/contacts/duplicates",
  requireRole("owner", "manager"),
  asyncHandler(async (_req, res) => {
    const all = await Contact.findAll({
      attributes: ["id", "name", "phone", "email", "city", "stage", "source", "isProspect", "lastActivityAt", "createdAt"],
      order: [["createdAt", "ASC"]],
      limit: 20000,
    });
    const buckets = new Map();
    const add = (key, reason, c) => {
      if (!buckets.has(key)) buckets.set(key, { reason, items: [] });
      buckets.get(key).items.push(c);
    };
    for (const c of all) {
      const n = nameKey(c.name);
      if (n.length >= 3) add(`n:${n}`, "Same name", c);
      const digits = (c.phone || "").replace(/\D/g, "");
      if (digits.length >= 10) add(`p:${digits.slice(-10)}`, "Same phone number", c);
    }
    // Keep groups with 2+ people; drop a group that's identical to one already listed.
    const seen = new Set();
    const groups = [];
    for (const { reason, items } of buckets.values()) {
      if (items.length < 2) continue;
      const sig = items.map((c) => c.id).sort((a, b) => a - b).join(",");
      if (seen.has(sig)) continue;
      seen.add(sig);
      groups.push({ reason, items });
    }
    res.json(groups.slice(0, 200));
  })
);

// Merge `sourceId` into this contact: its submissions, timeline and follow-ups
// move over; details this contact lacks are filled in; then it's deleted.
contactsRouter.post(
  "/admin/contacts/:id/merge",
  requireRole("owner", "manager"),
  asyncHandler(async (req, res) => {
    const sourceId = Number(req.body?.sourceId);
    if (!Number.isInteger(sourceId) || sourceId === Number(req.params.id)) {
      return res.status(400).json({ error: "Choose a different contact to merge" });
    }
    const [target, source] = await Promise.all([Contact.findByPk(req.params.id), Contact.findByPk(sourceId)]);
    if (!target || !source) return res.status(404).json({ error: "Contact not found" });

    const sourceLabel = source.name || source.email || source.phone;
    await sequelize.transaction(async (transaction) => {
      const discarded = await mergeContactInto(target, source, transaction);
      const kept = Object.entries(discarded).map(([k, v]) => `${k}: ${v}`);
      await Activity.create(
        {
          contactId: target.id,
          staffId: req.staff.id,
          type: "note",
          body: `Merged the duplicate contact "${sourceLabel}" into this one.${kept.length ? ` Their other details — ${kept.join(", ")}.` : ""}`,
          meta: { mergedFrom: sourceId, discarded },
        },
        { transaction }
      );
    });
    await target.reload({ include: [{ model: Staff, as: "assignedTo", attributes: STAFF_ATTRS }] });
    res.json(target);
  })
);

contactsRouter.get(
  "/admin/contacts/:id",
  asyncHandler(async (req, res) => {
    const contact = await Contact.findByPk(req.params.id, {
      include: [{ model: Staff, as: "assignedTo", attributes: STAFF_ATTRS }],
    });
    if (!contact) return res.status(404).json({ error: "Contact not found" });

    const [activities, submissions, tasks] = await Promise.all([
      Activity.findAll({
        where: { contactId: contact.id },
        include: [{ model: Staff, as: "staff", attributes: STAFF_ATTRS }],
        order: [["createdAt", "DESC"], ["id", "DESC"]],
        limit: 200,
      }),
      Lead.findAll({ where: { contactId: contact.id }, order: [["createdAt", "DESC"]] }),
      Task.findAll({
        where: { contactId: contact.id },
        include: [{ model: Staff, as: "assignedTo", attributes: STAFF_ATTRS }],
        order: [["completedAt", "ASC"], ["dueAt", "ASC"]],
      }),
    ]);
    // Website account (if they have one): profile, wishlist and current bag.
    let account = null;
    const customer = await Customer.scope("withPassword").findOne({ where: { contactId: contact.id } });
    if (customer) {
      const [addresses, wishlistRows, cartRows, orders] = await Promise.all([
        CustomerAddress.findAll({ where: { customerId: customer.id }, order: [["isDefault", "DESC"]] }),
        WishlistItem.findAll({ where: { customerId: customer.id }, include: [{ model: Product, as: "product", attributes: ["id", "name", "slug", "price", "currency"] }], order: [["createdAt", "DESC"]] }),
        CartItem.findAll({ where: { customerId: customer.id } }),
        Order.findAll({
          where: { customerId: customer.id },
          attributes: ["number", "status", "paymentMethod", "paymentStatus", "currency", "fxRate", "total", "refundedAmount", "createdAt"],
          order: [["createdAt", "DESC"]],
          limit: 50,
        }),
      ]);
      const cart = await priceLines(cartRows.map((r) => ({ variantId: r.variantId, quantity: r.quantity })));
      account = {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        signIn: [customer.passwordHash && "email & password", customer.phoneVerifiedAt && "phone code", customer.googleSub && "Google"].filter(Boolean),
        createdAt: customer.createdAt,
        lastLoginAt: customer.lastLoginAt,
        isActive: customer.isActive,
        addresses,
        wishlist: wishlistRows.filter((w) => w.product).map((w) => ({ ...w.product.toJSON(), addedAt: w.createdAt })),
        cart,
        orders,
        lifetimeValue: orders
          .filter((o) => !["pending_payment", "cancelled"].includes(o.status))
          // In INR, at each order's stored rate.
          .reduce((sum, o) => sum + (Number(o.total) - Number(o.refundedAmount)) * Number(o.fxRate || 1), 0),
      };
    }
    res.json({ contact, activities, submissions, tasks, account });
  })
);

// Validates create/update input. Returns { data } or { error }.
async function readContactBody(body, { partial, excludeId }) {
  const data = {};
  if (body.name !== undefined) data.name = cleanString(body.name, 120);
  if (body.city !== undefined) data.city = cleanString(body.city, 80);
  if (body.email !== undefined) {
    data.email = cleanString(body.email, 160)?.toLowerCase() || null;
    if (data.email && !EMAIL_RE.test(data.email)) return { error: "Please enter a valid email" };
  }
  if (body.phone !== undefined) {
    data.phone = normalizePhone(body.phone);
    if (data.phone === undefined) return { error: "Please enter a valid phone number" };
  }
  if (body.stage !== undefined) {
    if (!CONTACT_STAGES.includes(body.stage)) return { error: "Unknown stage" };
    data.stage = body.stage;
  }
  if (body.source !== undefined) {
    if (!CONTACT_SOURCES.includes(body.source)) return { error: "Unknown source" };
    data.source = body.source;
  }
  if (body.tags !== undefined) {
    data.tags = cleanTags(body.tags);
    if (!data.tags) return { error: "Tags must be a list" };
  }
  if (body.assignedToId !== undefined) {
    if (body.assignedToId === null || body.assignedToId === "") data.assignedToId = null;
    else {
      const staff = await Staff.findByPk(body.assignedToId);
      if (!staff || !staff.isActive) return { error: "Unknown staff member" };
      data.assignedToId = staff.id;
    }
  }

  if (!partial) {
    if (!data.name) return { error: "Name is required" };
    if (!data.phone && !data.email) return { error: "Add a phone number or email" };
  }

  const clash = await findContactByIdentity({ phone: data.phone, email: data.email }, { excludeId });
  if (clash) {
    return { error: `A contact with this ${clash.phone === data.phone ? "phone number" : "email"} already exists`, clashId: clash.id };
  }
  return { data };
}

// "+919876543210" -> "91 98765 43210": spaces keep Excel from reading it as a
// number (losing digits) or a formula (leading +).
function csvPhone(phone) {
  if (!phone) return "";
  const d = phone.replace(/\D/g, "");
  return d.startsWith("91") && d.length === 12 ? `91 ${d.slice(2, 7)} ${d.slice(7)}` : d.replace(/(\d{2})(\d+)/, "$1 $2");
}


contactsRouter.post(
  "/admin/contacts",
  asyncHandler(async (req, res) => {
    const { data, error, clashId } = await readContactBody(req.body || {}, { partial: false });
    if (error) return res.status(clashId ? 409 : 400).json({ error, clashId });

    const contact = await sequelize.transaction(async (transaction) => {
      const created = await Contact.create(
        { source: "other", ...data, isProspect: true, lastActivityAt: new Date() },
        { transaction }
      );
      await Activity.create({ contactId: created.id, staffId: req.staff.id, type: "created", body: "Added the contact" }, { transaction });
      return created;
    });
    res.status(201).json(contact);
  })
);

contactsRouter.put(
  "/admin/contacts/:id",
  asyncHandler(async (req, res) => {
    const contact = await Contact.findByPk(req.params.id);
    if (!contact) return res.status(404).json({ error: "Contact not found" });

    const { data, error, clashId } = await readContactBody(req.body || {}, { partial: true, excludeId: contact.id });
    if (error) return res.status(clashId ? 409 : 400).json({ error, clashId });
    if (data.name === null) return res.status(400).json({ error: "Name can't be empty" });
    const nextPhone = data.phone !== undefined ? data.phone : contact.phone;
    const nextEmail = data.email !== undefined ? data.email : contact.email;
    if (!nextPhone && !nextEmail) return res.status(400).json({ error: "Keep at least a phone number or email" });

    const activities = [];
    if (data.stage && data.stage !== contact.stage) {
      activities.push({ type: "stage", body: `Moved from ${STAGE_LABEL[contact.stage]} to ${STAGE_LABEL[data.stage]}`, meta: { from: contact.stage, to: data.stage } });
      // Anyone being actively worked is a prospect, even if they started as a subscriber.
      contact.isProspect = true;
    }
    if (data.assignedToId !== undefined && data.assignedToId !== contact.assignedToId) {
      const assignee = data.assignedToId ? await Staff.findByPk(data.assignedToId) : null;
      activities.push({ type: "assignment", body: assignee ? `Assigned to ${assignee.name}` : "Unassigned", meta: { to: data.assignedToId } });
    }

    await sequelize.transaction(async (transaction) => {
      Object.assign(contact, data);
      if (activities.length) contact.lastActivityAt = new Date();
      await contact.save({ transaction });
      for (const a of activities) {
        await Activity.create({ ...a, contactId: contact.id, staffId: req.staff.id }, { transaction });
      }
    });

    await contact.reload({ include: [{ model: Staff, as: "assignedTo", attributes: STAFF_ATTRS }] });
    res.json(contact);
  })
);

contactsRouter.delete(
  "/admin/contacts/:id",
  requireRole("owner", "manager"),
  asyncHandler(async (req, res) => {
    const contact = await Contact.findByPk(req.params.id);
    if (!contact) return res.status(404).json({ error: "Contact not found" });
    await sequelize.transaction(async (transaction) => {
      await Activity.destroy({ where: { contactId: contact.id }, transaction });
      await Task.destroy({ where: { contactId: contact.id }, transaction });
      // Keep the raw website submissions for the record, just unlinked.
      await Lead.update({ contactId: null }, { where: { contactId: contact.id }, transaction });
      await contact.destroy({ transaction });
    });
    res.status(204).end();
  })
);

contactsRouter.post(
  "/admin/contacts/:id/activities",
  asyncHandler(async (req, res) => {
    const contact = await Contact.findByPk(req.params.id);
    if (!contact) return res.status(404).json({ error: "Contact not found" });

    const { type } = req.body || {};
    const body = cleanString(req.body?.body, 5000);
    if (!MANUAL_ACTIVITY_TYPES.includes(type)) return res.status(400).json({ error: "Unknown activity type" });
    if (!body) return res.status(400).json({ error: "Please write something" });

    const activity = await sequelize.transaction(async (transaction) => {
      const created = await Activity.create({ contactId: contact.id, staffId: req.staff.id, type, body }, { transaction });
      contact.lastActivityAt = new Date();
      // Logging a call/message with a brand-new lead means they've been contacted.
      if (contact.stage === "new" && type !== "note") {
        await Activity.create(
          { contactId: contact.id, staffId: req.staff.id, type: "stage", body: "Moved from New to Contacted", meta: { from: "new", to: "contacted" } },
          { transaction }
        );
        contact.stage = "contacted";
        contact.isProspect = true;
      }
      await contact.save({ transaction });
      return created;
    });
    await activity.reload({ include: [{ model: Staff, as: "staff", attributes: STAFF_ATTRS }] });
    res.status(201).json({ activity, contact });
  })
);

contactsRouter.delete(
  "/admin/activities/:id",
  asyncHandler(async (req, res) => {
    const activity = await Activity.findByPk(req.params.id);
    if (!activity) return res.status(404).json({ error: "Activity not found" });
    const isAuthor = activity.staffId === req.staff.id;
    if (!MANUAL_ACTIVITY_TYPES.includes(activity.type) || !(isAuthor || req.staff.role !== "sales")) {
      return res.status(403).json({ error: "You can only delete notes you wrote" });
    }
    await activity.destroy();
    res.status(204).end();
  })
);

function csvCell(value) {
  if (value === null || value === undefined) return "";
  const s = String(value);
  // Prefix formula-like values so Excel doesn't execute them.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

contactsRouter.get(
  "/admin/contacts-export.csv",
  requireRole("owner", "manager"),
  asyncHandler(async (req, res) => {
    const contacts = await Contact.findAll({
      where: contactFilters(req.query, req.staff),
      include: [{ model: Staff, as: "assignedTo", attributes: STAFF_ATTRS }],
      order: SORTS.recent,
      limit: 20000,
    });
    const header = ["Name", "Phone", "Email", "City", "Stage", "Source", "Tags", "Newsletter", "Assigned To", "Last Activity", "Created"];
    const lines = [header.join(",")];
    for (const c of contacts) {
      lines.push(
        [
          c.name, csvPhone(c.phone), c.email, c.city, c.stage, c.source, (c.tags || []).join("; "),
          c.newsletter ? "Yes" : "No", c.assignedTo?.name,
          c.lastActivityAt?.toISOString(), c.createdAt.toISOString(),
        ].map(csvCell).join(",")
      );
    }
    const date = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="divelora-contacts-${date}.csv"`);
    // BOM so Excel opens UTF-8 names (e.g. Hindi) correctly.
    res.send("\uFEFF" + lines.join("\r\n"));
  })
);
