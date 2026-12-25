import { Router } from "express";
import { fn, col } from "sequelize";
import { Product, ProductVariant, StockAlert } from "../models/index.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { cleanString } from "../utils/phone.js";
import { notifyBackInStock } from "../services/stockAlerts.js";

// Protected by requireAdminAuth + owner/manager where mounted (see app.js).
export const adminVariantsRouter = Router();

const SKU_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,47}$/;

async function withAlertCounts(variants) {
  const ids = variants.map((v) => v.id);
  const rows = ids.length
    ? await StockAlert.findAll({ attributes: ["variantId", [fn("COUNT", col("id")), "n"]], where: { variantId: ids, notifiedAt: null }, group: ["variantId"], raw: true })
    : [];
  const counts = Object.fromEntries(rows.map((r) => [r.variantId, Number(r.n)]));
  return variants.map((v) => ({ ...v.toJSON(), waiting: counts[v.id] || 0 }));
}

function readVariant(body, product, { partial }) {
  const data = {};
  if (!partial || body.sku !== undefined) {
    data.sku = cleanString(body.sku, 48);
    if (!data.sku || !SKU_RE.test(data.sku)) return { error: "SKU: 2–48 letters, numbers, dots, dashes or underscores" };
  }
  if (body.colorway !== undefined) data.colorway = cleanString(body.colorway, 80);
  if (body.size !== undefined) data.size = cleanString(body.size, 40);
  if (body.stock !== undefined) {
    if (body.stock === null || body.stock === "") data.stock = null;
    else {
      const n = Number(body.stock);
      if (!Number.isInteger(n) || n < 0 || n > 100000) return { error: "Stock must be a whole number (or empty = not tracked)" };
      data.stock = n;
    }
  }
  if (body.priceOverride !== undefined) {
    if (body.priceOverride === null || body.priceOverride === "") data.priceOverride = null;
    else {
      const n = Number(body.priceOverride);
      if (!Number.isFinite(n) || n < 0) return { error: "Price must be a number" };
      data.priceOverride = n.toFixed(2);
    }
  }
  if (body.images !== undefined) {
    if (!Array.isArray(body.images)) return { error: "Images must be a list" };
    data.images = body.images.filter((f) => (product.images || []).includes(f));
  }
  if (body.isActive !== undefined) data.isActive = !!body.isActive;
  if (body.sortOrder !== undefined && Number.isInteger(body.sortOrder)) data.sortOrder = body.sortOrder;
  return { data };
}

adminVariantsRouter.get(
  "/admin/products/:id/variants",
  asyncHandler(async (req, res) => {
    const variants = await ProductVariant.findAll({ where: { productId: req.params.id }, order: [["sortOrder", "ASC"], ["id", "ASC"]] });
    res.json(await withAlertCounts(variants));
  })
);

adminVariantsRouter.post(
  "/admin/products/:id/variants",
  asyncHandler(async (req, res) => {
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });
    const { data, error } = readVariant(req.body || {}, product, { partial: false });
    if (error) return res.status(400).json({ error });
    if (await ProductVariant.count({ where: { sku: data.sku } })) return res.status(409).json({ error: "That SKU is already used" });
    const last = await ProductVariant.max("sortOrder", { where: { productId: product.id } });
    const variant = await ProductVariant.create({ sortOrder: (last ?? -1) + 1, ...data, productId: product.id });
    res.status(201).json((await withAlertCounts([variant]))[0]);
  })
);

adminVariantsRouter.put(
  "/admin/variants/:id",
  asyncHandler(async (req, res) => {
    const variant = await ProductVariant.findByPk(req.params.id);
    if (!variant) return res.status(404).json({ error: "Option not found" });
    const product = await Product.findByPk(variant.productId);
    const { data, error } = readVariant(req.body || {}, product, { partial: true });
    if (error) return res.status(400).json({ error });
    if (data.sku && data.sku !== variant.sku && (await ProductVariant.count({ where: { sku: data.sku } }))) {
      return res.status(409).json({ error: "That SKU is already used" });
    }
    const wasSoldOut = variant.stock !== null && variant.stock <= 0;
    await variant.update(data);
    const nowAvailable = variant.isActive && (variant.stock === null || variant.stock > 0);
    let notified = null;
    if (wasSoldOut && nowAvailable) notified = await notifyBackInStock(variant, product);
    res.json({ ...(await withAlertCounts([variant]))[0], notified });
  })
);

adminVariantsRouter.delete(
  "/admin/variants/:id",
  asyncHandler(async (req, res) => {
    const variant = await ProductVariant.findByPk(req.params.id);
    if (!variant) return res.status(404).json({ error: "Option not found" });
    await variant.destroy();
    res.status(204).end();
  })
);
