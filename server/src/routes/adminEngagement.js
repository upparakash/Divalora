import { Router } from "express";
import { Op, fn, col } from "sequelize";
import { Coupon, CouponRedemption, ScratchCard, Review, Product, GeoEvent } from "../models/index.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { cleanString } from "../utils/phone.js";
import { requireRole } from "../middleware/requireAdminAuth.js";
import { normaliseCode, offerLabel } from "../services/offers.js";
import { refreshProductRating } from "../services/reviews.js";

// Protected by requireAdminAuth where mounted (see app.js). Offers and review
// moderation are owner/manager; the map is open to every role.
export const adminEngagementRouter = Router();
const manage = requireRole("owner", "manager");

// ---- Coupons & scratch-card campaigns --------------------------------------------------------------

function couponInput(body, { partial = false } = {}) {
  const out = {};
  const errors = {};
  const has = (k) => body[k] !== undefined;
  if (!partial || has("code")) {
    const code = normaliseCode(body.code);
    if (!/^[A-Z0-9-]{3,32}$/.test(code)) errors.code = "3–32 letters, numbers or dashes";
    out.code = code;
  }
  if (!partial || has("kind")) {
    if (!["percent", "flat"].includes(body.kind)) errors.kind = "Choose percent or flat";
    out.kind = body.kind;
  }
  if (!partial || has("value")) {
    const v = Number(body.value);
    const kind = out.kind || body.kind;
    if (!(v > 0) || (kind === "percent" && v > 90)) errors.value = kind === "percent" ? "Between 1 and 90" : "More than 0";
    out.value = v;
  }
  const money = (k) => {
    if (!has(k)) return;
    if (body[k] === "" || body[k] === null) out[k] = null;
    else if (!(Number(body[k]) >= 0)) errors[k] = "Enter an amount";
    else out[k] = Number(body[k]);
  };
  money("maxDiscount");
  money("minSubtotal");
  const int = (k, { min = 0, nullable = true } = {}) => {
    if (!has(k)) return;
    if ((body[k] === "" || body[k] === null) && nullable) out[k] = null;
    else if (!Number.isInteger(Number(body[k])) || Number(body[k]) < min) errors[k] = "Whole number";
    else out[k] = Number(body[k]);
  };
  int("usageLimit", { min: 1 });
  int("perCustomerLimit", { min: 1, nullable: false });
  int("validDays", { min: 1 });
  const date = (k) => {
    if (!has(k)) return;
    if (!body[k]) out[k] = null;
    else {
      const d = new Date(body[k]);
      if (Number.isNaN(d.getTime())) errors[k] = "Enter a date";
      else out[k] = d;
    }
  };
  date("startsAt");
  date("endsAt");
  if (out.startsAt && out.endsAt && out.endsAt <= out.startsAt) errors.endsAt = "Must be after the start";
  for (const k of ["firstOrderOnly", "isActive", "isScratchTemplate"]) if (has(k)) out[k] = !!body[k];
  if (has("description")) out.description = cleanString(body.description, 160);
  return { values: out, errors };
}

async function couponJson(c) {
  const redemptions = await CouponRedemption.findAll({ where: { couponId: c.id }, attributes: ["amount"] });
  const out = {
    ...c.toJSON(),
    label: offerLabel(c.kind, c.value),
    uses: redemptions.length,
    discountGiven: redemptions.reduce((s, r) => s + Number(r.amount), 0),
  };
  if (c.isScratchTemplate) {
    const cards = await ScratchCard.findAll({ where: { templateId: c.id }, attributes: ["couponId", "scratchedAt"] });
    const childIds = cards.map((x) => x.couponId);
    const childUses = childIds.length ? await CouponRedemption.findAll({ where: { couponId: childIds }, attributes: ["amount"] }) : [];
    out.cards = { issued: cards.length, scratched: cards.filter((x) => x.scratchedAt).length, redeemed: childUses.length };
    out.discountGiven = childUses.reduce((s, r) => s + Number(r.amount), 0);
  }
  return out;
}

adminEngagementRouter.get(
  "/admin/coupons",
  manage,
  asyncHandler(async (_req, res) => {
    // Per-customer scratch codes are summarised on their campaign, not listed.
    const rows = await Coupon.findAll({ where: { customerId: null }, order: [["isActive", "DESC"], ["createdAt", "DESC"]] });
    res.json(await Promise.all(rows.map(couponJson)));
  })
);

adminEngagementRouter.post(
  "/admin/coupons",
  manage,
  asyncHandler(async (req, res) => {
    const { values, errors } = couponInput(req.body || {});
    if (Object.keys(errors).length) return res.status(400).json({ error: "Please fix the highlighted fields", fields: errors });
    if (await Coupon.count({ where: { code: values.code } })) return res.status(409).json({ error: "That code already exists", fields: { code: "Already used" } });
    if (values.isScratchTemplate && (await Coupon.count({ where: { isScratchTemplate: true, isActive: true } }))) {
      return res.status(409).json({ error: "Another scratch-card campaign is running — pause it first" });
    }
    const coupon = await Coupon.create({ perCustomerLimit: 1, ...values, customerId: null });
    res.status(201).json(await couponJson(coupon));
  })
);

adminEngagementRouter.put(
  "/admin/coupons/:id",
  manage,
  asyncHandler(async (req, res) => {
    const coupon = await Coupon.findOne({ where: { id: Number(req.params.id), customerId: null } });
    if (!coupon) return res.status(404).json({ error: "Coupon not found" });
    const { values, errors } = couponInput({ kind: coupon.kind, ...req.body }, { partial: true });
    if (Object.keys(errors).length) return res.status(400).json({ error: "Please fix the highlighted fields", fields: errors });
    if (values.code && values.code !== coupon.code) {
      if ((await CouponRedemption.count({ where: { couponId: coupon.id } })) > 0) return res.status(400).json({ error: "This code has been used, so it can't be renamed" });
      if (await Coupon.count({ where: { code: values.code, id: { [Op.ne]: coupon.id } } })) return res.status(409).json({ error: "That code already exists" });
    }
    const willBeScratch = values.isScratchTemplate ?? coupon.isScratchTemplate;
    const willBeActive = values.isActive ?? coupon.isActive;
    if (willBeScratch && willBeActive && (await Coupon.count({ where: { isScratchTemplate: true, isActive: true, id: { [Op.ne]: coupon.id } } }))) {
      return res.status(409).json({ error: "Another scratch-card campaign is running — pause it first" });
    }
    await coupon.update(values);
    // Codes already handed out follow their campaign being paused.
    if (coupon.isScratchTemplate && values.isActive !== undefined) await Coupon.update({ isActive: coupon.isActive }, { where: { templateId: coupon.id } });
    res.json(await couponJson(coupon));
  })
);

adminEngagementRouter.delete(
  "/admin/coupons/:id",
  manage,
  asyncHandler(async (req, res) => {
    const coupon = await Coupon.findOne({ where: { id: Number(req.params.id), customerId: null } });
    if (!coupon) return res.status(404).json({ error: "Coupon not found" });
    const childIds = coupon.isScratchTemplate ? (await Coupon.findAll({ where: { templateId: coupon.id }, attributes: ["id"] })).map((c) => c.id) : [];
    const used = await CouponRedemption.count({ where: { couponId: [coupon.id, ...childIds] } });
    if (used) return res.status(400).json({ error: "This code has been used on orders — pause it instead of deleting, so the order history stays complete" });
    if (childIds.length) {
      await ScratchCard.destroy({ where: { templateId: coupon.id } });
      await Coupon.destroy({ where: { id: childIds } });
    }
    await coupon.destroy();
    res.status(204).end();
  })
);

// ---- Review moderation ----------------------------------------------------------------------------------

adminEngagementRouter.get(
  "/admin/reviews",
  manage,
  asyncHandler(async (req, res) => {
    const status = ["pending", "published", "rejected"].includes(req.query.status) ? req.query.status : "pending";
    const [rows, counts] = await Promise.all([
      Review.findAll({ where: { status }, include: [{ model: Product, as: "product", attributes: ["id", "name", "slug", "images", "ratingAvg", "ratingCount"] }], order: [["createdAt", status === "pending" ? "ASC" : "DESC"]], limit: 200 }),
      Review.findAll({ attributes: ["status", [fn("COUNT", col("id")), "n"]], group: ["status"], raw: true }),
    ]);
    res.json({ items: rows, counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])) });
  })
);

adminEngagementRouter.patch(
  "/admin/reviews/:id",
  manage,
  asyncHandler(async (req, res) => {
    const review = await Review.findByPk(Number(req.params.id));
    if (!review) return res.status(404).json({ error: "Review not found" });
    const status = req.body?.status;
    if (status !== undefined) {
      if (!["pending", "published", "rejected"].includes(status)) return res.status(400).json({ error: "Unknown status" });
      review.status = status;
      review.publishedAt = status === "published" ? review.publishedAt || new Date() : null;
    }
    if (req.body?.staffNote !== undefined) review.staffNote = cleanString(req.body.staffNote, 300);
    await review.save();
    const rating = await refreshProductRating(review.productId);
    res.json({ review, rating });
  })
);

adminEngagementRouter.delete(
  "/admin/reviews/:id",
  manage,
  asyncHandler(async (req, res) => {
    const review = await Review.findByPk(Number(req.params.id));
    if (!review) return res.status(404).json({ error: "Review not found" });
    await review.destroy();
    await refreshProductRating(review.productId);
    res.status(204).end();
  })
);

// ---- World map -------------------------------------------------------------------------------------------

// Likes, wishlist adds, orders and revenue by country and, for India, by state.
adminEngagementRouter.get(
  "/admin/geo",
  asyncHandler(async (req, res) => {
    const days = [7, 30, 90, 365].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const rows = await GeoEvent.findAll({
      where: { createdAt: { [Op.gte]: since } },
      attributes: ["type", "country", "region", [fn("COUNT", col("id")), "n"], [fn("SUM", col("amount")), "amount"]],
      group: ["type", "country", "region"],
      raw: true,
    });
    const blank = () => ({ likes: 0, wishlist: 0, orders: 0, revenue: 0 });
    const key = { like: "likes", wishlist: "wishlist", order: "orders" };
    const countries = {};
    const india = {};
    const totals = blank();
    const unknown = blank();
    for (const r of rows) {
      const k = key[r.type];
      if (!k) continue;
      const n = Number(r.n);
      const rev = r.type === "order" ? Number(r.amount || 0) : 0;
      const add = (o) => {
        o[k] += n;
        o.revenue += rev;
      };
      add(totals);
      if (!r.country) {
        add(unknown);
        continue;
      }
      add((countries[r.country] ||= blank()));
      if (r.country === "IN" && r.region) add((india[r.region] ||= blank()));
    }
    const list = (obj, name) => Object.entries(obj).map(([k, v]) => ({ [name]: k, ...v, revenue: Math.round(v.revenue) })).sort((a, b) => b.revenue - a.revenue || b.orders - a.orders || b.likes + b.wishlist - (a.likes + a.wishlist));
    res.json({
      days,
      totals: { ...totals, revenue: Math.round(totals.revenue) },
      unknown: { ...unknown, revenue: Math.round(unknown.revenue) },
      countries: list(countries, "country"),
      india: list(india, "region"),
      updatedAt: new Date(),
    });
  })
);
