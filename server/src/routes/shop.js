import { Router } from "express";
import { Op, UniqueConstraintError } from "sequelize";
import rateLimit from "express-rate-limit";
import { Product, ProductVariant, WishlistItem, CartItem, StockAlert, CustomerAddress } from "../models/index.js";
import { MAX_QTY_PER_ITEM } from "../models/Shopping.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { normalizePhone, cleanString, EMAIL_RE } from "../utils/phone.js";
import { loadCustomer, requireCustomer } from "../middleware/customerAuth.js";
import { priceVariant, withVariants } from "../services/catalog.js";
import { recordWebsiteSubmission } from "../services/crm.js";
import { notifyNewLead } from "../services/notifications.js";
import { logCustomerActivity } from "../services/customers.js";
import { formatMoney } from "../utils/money.js";
import { marketFor } from "../services/markets.js";
import { recordGeoEvent, removeGeoEvent } from "../services/geo.js";

export const shopRouter = Router();
shopRouter.use(["/account/wishlist", "/account/cart", "/cart", "/order-requests", "/stock-alerts"], loadCustomer);

const formLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Too many requests — please try again in a few minutes." } });

const MAX_CART_LINES = 30;
const MAX_WISHLIST = 100;

function cleanIds(list, max) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, max);
}

// Sets a saved bag line, tolerating two requests racing to create the same
// line (e.g. merging the guest bag from two tabs at once).
async function upsertCartLine(customerId, variantId, quantity, { keepHigher = false } = {}) {
  const existing = await CartItem.findOne({ where: { customerId, variantId } });
  if (existing) {
    await existing.update({ quantity: keepHigher ? Math.min(MAX_QTY_PER_ITEM, Math.max(existing.quantity, quantity)) : quantity });
    return;
  }
  try {
    await CartItem.create({ customerId, variantId, quantity });
  } catch (err) {
    if (!(err instanceof UniqueConstraintError)) throw err;
    await CartItem.update({ quantity }, { where: { customerId, variantId } });
  }
}

// Turns [{ variantId, quantity }] into priced lines with product details and
// availability, in the shopper's currency (`market`, INR when omitted).
// Unknown/inactive variants are dropped; quantities clamped.
async function priceLines(rawItems, market) {
  market = market || (await marketFor("INR"));
  const qtyById = new Map();
  for (const it of Array.isArray(rawItems) ? rawItems.slice(0, MAX_CART_LINES) : []) {
    const id = Number(it?.variantId);
    const q = Math.floor(Number(it?.quantity));
    if (Number.isInteger(id) && id > 0 && q > 0) qtyById.set(id, Math.min(MAX_QTY_PER_ITEM, (qtyById.get(id) || 0) + q));
  }
  if (!qtyById.size) return { lines: [], subtotal: "0.00", currency: market.code, count: 0 };

  const variants = await ProductVariant.findAll({
    where: { id: { [Op.in]: [...qtyById.keys()] }, isActive: true },
    include: [{ model: Product, as: "product" }],
  });
  const lines = [];
  for (const v of variants) {
    // Hidden bags and those without a confirmed price can't be bought.
    if (!v.product || !v.product.isActive || v.product.priceOnRequest) continue;
    const pv = await priceVariant(v, v.product, market);
    let quantity = qtyById.get(v.id);
    if (v.stock !== null && v.stock > 0) quantity = Math.min(quantity, v.stock);
    const image = (v.images?.length ? v.images[0] : v.product.images?.[0]) || null;
    lines.push({
      variantId: v.id,
      quantity,
      variant: pv,
      product: {
        id: v.product.id,
        slug: v.product.slug,
        name: v.product.name,
        category: v.product.category,
        currency: market.code,
        image,
        imageVariants: v.product.imageVariants || [],
      },
      lineTotal: (Number(pv.price) * quantity).toFixed(2),
    });
  }
  const buyable = lines.filter((l) => l.variant.availability !== "sold_out");
  return {
    lines,
    count: buyable.reduce((n, l) => n + l.quantity, 0),
    subtotal: buyable.reduce((sum, l) => sum + Number(l.lineTotal), 0).toFixed(2),
    currency: market.code,
  };
}

// ---- Bag pricing (guests and signed-in) ---------------------------------------

shopRouter.post(
  "/cart/preview",
  asyncHandler(async (req, res) => {
    res.json(await priceLines(req.body?.items, req.market));
  })
);

// ---- Signed-in bag -------------------------------------------------------------------

async function customerCart(customerId, market) {
  const rows = await CartItem.findAll({ where: { customerId }, order: [["createdAt", "ASC"]] });
  return priceLines(rows.map((r) => ({ variantId: r.variantId, quantity: r.quantity })), market);
}

shopRouter.get(
  "/account/cart",
  requireCustomer,
  asyncHandler(async (req, res) => {
    res.json(await customerCart(req.customer.id, req.market));
  })
);

// Set a line's quantity (0 removes it).
shopRouter.put(
  "/account/cart/:variantId",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const variantId = Number(req.params.variantId);
    const quantity = Math.max(0, Math.min(MAX_QTY_PER_ITEM, Math.floor(Number(req.body?.quantity))));
    if (!Number.isInteger(variantId) || Number.isNaN(quantity)) return res.status(400).json({ error: "Invalid item" });
    if (quantity === 0) {
      await CartItem.destroy({ where: { customerId: req.customer.id, variantId } });
    } else {
      const variant = await ProductVariant.findOne({ where: { id: variantId, isActive: true }, include: [{ model: Product, as: "product" }] });
      if (!variant || !variant.product?.isActive) return res.status(404).json({ error: "This item is no longer available" });
      if (variant.product.priceOnRequest) return res.status(409).json({ error: "This bag is available on request — please enquire with a Client Advisor" });
      if (variant.stock !== null && variant.stock <= 0) return res.status(409).json({ error: "Sorry, this is sold out" });
      const lines = await CartItem.count({ where: { customerId: req.customer.id } });
      const existing = await CartItem.count({ where: { customerId: req.customer.id, variantId } });
      if (!existing && lines >= MAX_CART_LINES) return res.status(400).json({ error: "Your bag is full" });
      await upsertCartLine(req.customer.id, variantId, quantity);
    }
    res.json(await customerCart(req.customer.id, req.market));
  })
);

// On sign-in: add the guest bag (from the browser) into the saved bag.
shopRouter.post(
  "/account/cart/merge",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const { lines } = await priceLines(req.body?.items, req.market);
    for (const l of lines) {
      if (l.variant.availability === "sold_out") continue;
      const has = await CartItem.count({ where: { customerId: req.customer.id, variantId: l.variantId } });
      if (has || (await CartItem.count({ where: { customerId: req.customer.id } })) < MAX_CART_LINES) {
        await upsertCartLine(req.customer.id, l.variantId, l.quantity, { keepHigher: true });
      }
    }
    res.json(await customerCart(req.customer.id, req.market));
  })
);

shopRouter.delete(
  "/account/cart",
  requireCustomer,
  asyncHandler(async (req, res) => {
    await CartItem.destroy({ where: { customerId: req.customer.id } });
    res.status(204).end();
  })
);

// ---- Wishlist -------------------------------------------------------------------------

async function wishlistProducts(productIds, market) {
  if (!productIds.length) return [];
  const products = await Product.findAll({ where: { id: { [Op.in]: productIds }, isActive: true } });
  const byId = new Map(products.map((p) => [p.id, p]));
  return withVariants(productIds.map((id) => byId.get(id)).filter(Boolean), market);
}

// Guests keep their wishlist in the browser; this returns product cards for it.
shopRouter.post(
  "/wishlist/preview",
  asyncHandler(async (req, res) => {
    res.json(await wishlistProducts(cleanIds(req.body?.productIds, MAX_WISHLIST), req.market));
  })
);

shopRouter.get(
  "/account/wishlist",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const rows = await WishlistItem.findAll({ where: { customerId: req.customer.id }, order: [["createdAt", "DESC"]] });
    res.json(await wishlistProducts(rows.map((r) => r.productId), req.market));
  })
);

shopRouter.put(
  "/account/wishlist/:productId",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.productId);
    const product = Number.isInteger(productId) ? await Product.findByPk(productId, { attributes: ["id", "name", "isActive"] }) : null;
    if (!product?.isActive) return res.status(404).json({ error: "Product not found" });
    if ((await WishlistItem.count({ where: { customerId: req.customer.id } })) >= MAX_WISHLIST) {
      return res.status(400).json({ error: "Your wishlist is full" });
    }
    const [, created] = await WishlistItem.findOrCreate({ where: { customerId: req.customer.id, productId } });
    if (created) {
      await logCustomerActivity(req.customer, `Added ${product.name} to their wishlist`, { productId });
      recordGeoEvent("wishlist", { req, customerId: req.customer.id, productId });
    }
    res.status(204).end();
  })
);

shopRouter.delete(
  "/account/wishlist/:productId",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const removed = await WishlistItem.destroy({ where: { customerId: req.customer.id, productId: Number(req.params.productId) } });
    if (removed) removeGeoEvent("wishlist", { customerId: req.customer.id, productId: Number(req.params.productId) });
    res.status(204).end();
  })
);

shopRouter.post(
  "/account/wishlist/merge",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const ids = cleanIds(req.body?.productIds, MAX_WISHLIST);
    const valid = await Product.findAll({ where: { id: { [Op.in]: ids }, isActive: true }, attributes: ["id"] });
    for (const p of valid) {
      const [, created] = await WishlistItem.findOrCreate({ where: { customerId: req.customer.id, productId: p.id } }).catch((err) => {
        if (!(err instanceof UniqueConstraintError)) throw err;
        return [null, false];
      });
      if (created) recordGeoEvent("wishlist", { req, customerId: req.customer.id, productId: p.id });
    }
    const rows = await WishlistItem.findAll({ where: { customerId: req.customer.id }, attributes: ["productId"] });
    res.json(rows.map((r) => r.productId));
  })
);

// ---- Order request (until online checkout exists) -----------------------------------------

// The customer sends their bag to a Client Advisor, who confirms availability,
// delivery and payment. Arrives in the CRM as an "order request" lead.
shopRouter.post(
  "/order-requests",
  formLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    if (body.website) return res.status(201).json({ ok: true }); // honeypot
    // Signed in: the saved bag is the source of truth. Guests send theirs.
    const rawItems = req.customer
      ? (await CartItem.findAll({ where: { customerId: req.customer.id } })).map((r) => ({ variantId: r.variantId, quantity: r.quantity }))
      : body.items;
    const quote = await priceLines(rawItems, req.market);
    const lines = quote.lines.filter((l) => l.variant.availability !== "sold_out");
    if (!lines.length) return res.status(400).json({ error: "Your bag is empty" });

    const c = req.customer;
    const name = cleanString(body.name, 120) || c?.name;
    const phone = body.phone ? normalizePhone(body.phone) : c?.phone || null;
    const email = cleanString(body.email, 160)?.toLowerCase() || c?.email || null;
    if (!name) return res.status(400).json({ error: "Please enter your name" });
    if (phone === undefined) return res.status(400).json({ error: "Please enter a valid phone number" });
    if (email && !EMAIL_RE.test(email)) return res.status(400).json({ error: "Please enter a valid email" });
    if (!phone && !email) return res.status(400).json({ error: "Please give a phone number or email so we can confirm your order" });

    let address = null;
    if (c && body.addressId) {
      address = await CustomerAddress.findOne({ where: { id: Number(body.addressId), customerId: c.id } });
    }
    const items = lines.map((l) => ({
      sku: l.variant.sku,
      name: l.product.name,
      colorway: l.variant.colorway,
      size: l.variant.size,
      quantity: l.quantity,
      price: l.variant.price,
      currency: l.product.currency,
    }));
    const summary = items.map((i) => `${i.quantity} × ${i.name}${i.colorway ? ` (${i.colorway}${i.size ? `, ${i.size}` : ""})` : ""}`).join("; ");
    const total = formatMoney(quote.subtotal, quote.currency);
    const message = [
      `Order request: ${summary}. Total ${total}.`,
      address && `Deliver to: ${address.fullName}, ${address.line1}${address.line2 ? `, ${address.line2}` : ""}, ${address.city}, ${[address.state, address.pincode].filter(Boolean).join(" ")}, ${address.country || "IN"} (${address.phone})`,
      cleanString(body.message, 1000) && `Note: ${cleanString(body.message, 1000)}`,
    ]
      .filter(Boolean)
      .join("\n");

    const { contact, lead } = await recordWebsiteSubmission({
      type: "order_request",
      name,
      phone,
      email,
      message,
      items,
      pagePath: "/bag",
      productName: items[0].name,
      productSlug: lines[0].product.slug,
      productId: lines[0].product.id,
    });
    if (c && !c.contactId) {
      c.contactId = contact.id;
      await c.save();
    }
    if (c) await CartItem.destroy({ where: { customerId: c.id } });
    res.status(201).json({ ok: true, reference: `DV${String(lead.id).padStart(5, "0")}` });
    notifyNewLead(contact, lead).catch((err) => console.error("[notify]", err.message));
  })
);

// ---- Back-in-stock alerts --------------------------------------------------------------------

shopRouter.post(
  "/stock-alerts",
  formLimiter,
  asyncHandler(async (req, res) => {
    const variantId = Number(req.body?.variantId);
    const variant = Number.isInteger(variantId) ? await ProductVariant.findOne({ where: { id: variantId, isActive: true } }) : null;
    if (!variant) return res.status(404).json({ error: "Product option not found" });
    const c = req.customer;
    const email = cleanString(req.body?.email, 160)?.toLowerCase() || c?.email || null;
    const phone = req.body?.phone ? normalizePhone(req.body.phone) : c?.phone || null;
    if (email && !EMAIL_RE.test(email)) return res.status(400).json({ error: "Please enter a valid email" });
    if (phone === undefined) return res.status(400).json({ error: "Please enter a valid phone number" });
    if (!email && !phone) return res.status(400).json({ error: "Give an email or phone number to be notified" });
    const where = { variantId, notifiedAt: null, ...(email ? { email } : { phone }) };
    await StockAlert.findOrCreate({ where, defaults: { ...where, customerId: c?.id || null, phone } });
    res.status(201).json({ ok: true });
  })
);

export { priceLines };
