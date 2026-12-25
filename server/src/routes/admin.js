import { Router } from "express";
import { Op } from "sequelize";
import { Product, CATEGORIES } from "../models/Product.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { upload } from "../middleware/upload.js";
import { storage } from "../services/storage.js";
import { processImage, uniqueName, variantName, PRODUCT_WIDTHS } from "../services/images.js";
import { CURRENCY_CODES } from "../utils/currencies.js";

// Protected by requireAdminAuth where this router is mounted (see app.js).
export const adminRouter = Router();

const REQUIRED_FIELDS = ["styleCode", "slug", "name", "category", "price"];
const EDITABLE_FIELDS = [
  "styleCode",
  "slug",
  "name",
  "category",
  "price",
  "currency",
  "colorway",
  "material",
  "dimensions",
  "description",
  "details",
  "isFeatured",
  "isNew",
  "compareAtPrice",
  "badge",
  "isActive",
  "priceOnRequest",
  "priceOverrides",
];

function validateProductBody(body, { partial = false } = {}) {
  if (!partial) {
    const missing = REQUIRED_FIELDS.filter((f) => body[f] === undefined || body[f] === "");
    if (missing.length) return `Missing required field(s): ${missing.join(", ")}`;
  }
  // The slug is the product's URL and the folder its photos live in.
  if (body.slug !== undefined && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(body.slug))) {
    return "Slug may only contain lowercase letters, numbers and single dashes (e.g. structured-saffiano-tote)";
  }
  if (body.category !== undefined && !CATEGORIES.includes(body.category)) {
    return `Unknown category: ${body.category}`;
  }
  if (body.price !== undefined && Number.isNaN(Number(body.price))) {
    return "Price must be a number";
  }
  if (body.compareAtPrice !== undefined && body.compareAtPrice !== null && body.compareAtPrice !== "") {
    const was = Number(body.compareAtPrice);
    if (!(was > 0)) return "The \"was\" price must be a number";
    if (body.price !== undefined && was <= Number(body.price)) return "The \"was\" price must be higher than the price (or leave it empty)";
  }
  if (body.priceOverrides !== undefined && body.priceOverrides !== null) {
    if (typeof body.priceOverrides !== "object" || Array.isArray(body.priceOverrides)) return "Prices per currency must be a list of amounts";
    for (const [code, v] of Object.entries(body.priceOverrides)) {
      if (!CURRENCY_CODES.includes(code) || code === "INR") return `Unknown currency: ${code}`;
      if (v !== "" && v !== null && !(Number(v) > 0 && Number(v) < 1e8)) return `The ${code} price must be a positive number (or leave it empty)`;
    }
  }
  if (body.badge !== undefined && body.badge !== null && String(body.badge).length > 24) {
    return "Sticker text can be at most 24 characters";
  }
  return null;
}

// Empty "was" price / sticker means none.
function cleanOptional(body) {
  if (body.compareAtPrice === "" || body.compareAtPrice === 0) body.compareAtPrice = null;
  if (typeof body.badge === "string") body.badge = body.badge.trim() || null;
  // Hand-set prices per currency: empty boxes mean "convert from INR".
  if (body.priceOverrides && typeof body.priceOverrides === "object") {
    const kept = Object.fromEntries(
      Object.entries(body.priceOverrides)
        .filter(([, v]) => v !== "" && v !== null && Number(v) > 0)
        .map(([k, v]) => [k, Math.round(Number(v) * 100) / 100])
    );
    body.priceOverrides = Object.keys(kept).length ? kept : null;
  }
  return body;
}

adminRouter.get(
  "/admin/products",
  asyncHandler(async (_req, res) => {
    const products = await Product.findAll({
      order: [
        ["sortOrder", "ASC"],
        ["id", "ASC"],
      ],
    });
    res.json(products);
  })
);

adminRouter.get(
  "/admin/products/:id",
  asyncHandler(async (req, res) => {
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });
    res.json(product);
  })
);

adminRouter.post(
  "/admin/products",
  asyncHandler(async (req, res) => {
    const error = validateProductBody(req.body);
    if (error) return res.status(400).json({ error });

    const payload = cleanOptional(Object.fromEntries(EDITABLE_FIELDS.map((f) => [f, req.body[f]]).filter(([, v]) => v !== undefined)));

    const existing = await Product.findOne({
      where: { [Op.or]: [{ styleCode: payload.styleCode }, { slug: payload.slug }] },
    });
    if (existing) {
      return res.status(409).json({ error: "A product with this style code or slug already exists" });
    }

    const product = await Product.create(payload);
    res.status(201).json(product);
  })
);

adminRouter.put(
  "/admin/products/:id",
  asyncHandler(async (req, res) => {
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });

    const error = validateProductBody(req.body, { partial: true });
    if (error) return res.status(400).json({ error });
    if (req.body.slug !== undefined && req.body.slug !== product.slug) {
      if (product.images?.length) {
        return res.status(400).json({ error: "Remove this product's photos before changing its slug (the photos are stored under it)" });
      }
      if (await Product.count({ where: { slug: req.body.slug, id: { [Op.ne]: product.id } } })) {
        return res.status(409).json({ error: "Another product already uses this slug" });
      }
    }

    const body = cleanOptional({ ...req.body });
    for (const field of EDITABLE_FIELDS) {
      if (body[field] !== undefined) product[field] = body[field];
    }
    await product.save();
    res.json(product);
  })
);

adminRouter.patch(
  "/admin/products/:id/flags",
  asyncHandler(async (req, res) => {
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });

    if (req.body.isFeatured !== undefined) product.isFeatured = !!req.body.isFeatured;
    if (req.body.isNew !== undefined) product.isNew = !!req.body.isNew;
    if (req.body.isActive !== undefined) product.isActive = !!req.body.isActive;
    await product.save();
    res.json(product);
  })
);

adminRouter.patch(
  "/admin/products/reorder",
  asyncHandler(async (req, res) => {
    const { order } = req.body; // [{ id, sortOrder }, ...]
    if (!Array.isArray(order)) {
      return res.status(400).json({ error: "Body must be { order: [{ id, sortOrder }] }" });
    }

    await Promise.all(
      order.map(({ id, sortOrder }) => Product.update({ sortOrder }, { where: { id } }))
    );

    const products = await Product.findAll({
      order: [
        ["sortOrder", "ASC"],
        ["id", "ASC"],
      ],
    });
    res.json(products);
  })
);

adminRouter.delete(
  "/admin/products/:id",
  asyncHandler(async (req, res) => {
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });

    await product.destroy();
    await storage.removePrefix(`products/${product.slug}`);

    res.status(204).end();
  })
);

adminRouter.post(
  "/admin/products/:id/images",
  upload.single("image"),
  asyncHandler(async (req, res) => {
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });
    if (!req.file) return res.status(400).json({ error: "No image file provided" });

    let processed;
    try {
      processed = await processImage(req.file.buffer, { base: uniqueName(), widths: PRODUCT_WIDTHS });
    } catch {
      return res.status(400).json({ error: "That file couldn't be read as an image" });
    }
    for (const out of processed.outputs) {
      await storage.put(`products/${product.slug}/${out.name}`, out.buffer, out.contentType);
    }

    product.images = [...(product.images || []), processed.filename];
    product.imageVariants = [...(product.imageVariants || []), processed.filename];
    await product.save();

    res.status(201).json(product);
  })
);

adminRouter.delete(
  "/admin/products/:id/images/:filename",
  asyncHandler(async (req, res) => {
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });

    const { filename } = req.params;
    if (!(product.images || []).includes(filename)) return res.status(404).json({ error: "Image not found" });
    product.images = product.images.filter((f) => f !== filename);
    product.imageVariants = (product.imageVariants || []).filter((f) => f !== filename);
    await product.save();

    await storage.remove(`products/${product.slug}/${filename}`);
    for (const w of PRODUCT_WIDTHS) await storage.remove(`products/${product.slug}/${variantName(filename, w)}`);

    res.json(product);
  })
);

adminRouter.use((err, _req, res, next) => {
  if (err.name === "MulterError" || err.message?.includes("Only JPEG, PNG, or WEBP")) {
    return res.status(400).json({ error: err.message });
  }
  next(err);
});
