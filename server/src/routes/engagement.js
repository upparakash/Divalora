import { Router } from "express";
import { Op, UniqueConstraintError } from "sequelize";
import rateLimit from "express-rate-limit";
import { Product, Review, ProductLike } from "../models/index.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { cleanString } from "../utils/phone.js";
import { loadCustomer, requireCustomer } from "../middleware/customerAuth.js";
import { withVariants } from "../services/catalog.js";
import { ratingSummary, isVerifiedBuyer, displayName, publicReview, refreshProductRating } from "../services/reviews.js";
import { recordGeoEvent, removeGeoEvent } from "../services/geo.js";
import { scratchCardFor, scratch, OfferError } from "../services/offers.js";
import { logCustomerActivity } from "../services/customers.js";

// Storefront: reviews, likes, bag recommendations and scratch cards.
export const engagementRouter = Router();
engagementRouter.use([/^\/products\/[^/]+\/(reviews|like)$/, "/account/scratch-card"], loadCustomer);

const reviewLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Too many reviews — please try again later." } });

async function productBySlug(slug) {
  return Product.findOne({ where: { slug: String(slug || ""), isActive: true } });
}

// ---- Reviews -------------------------------------------------------------------------------

const PAGE = 10;
const SORTS = {
  recent: [["publishedAt", "DESC"]],
  highest: [["rating", "DESC"], ["publishedAt", "DESC"]],
  lowest: [["rating", "ASC"], ["publishedAt", "DESC"]],
};

engagementRouter.get(
  "/products/:slug/reviews",
  asyncHandler(async (req, res) => {
    const product = await productBySlug(req.params.slug);
    if (!product) return res.status(404).json({ error: "Product not found" });
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const where = { productId: product.id, status: "published" };
    const stars = Number(req.query.stars);
    if (stars >= 1 && stars <= 5) where.rating = stars;
    const [summary, rows] = await Promise.all([
      ratingSummary(product.id),
      Review.findAll({ where, order: SORTS[req.query.sort] || SORTS.recent, limit: PAGE, offset: (page - 1) * PAGE }),
    ]);
    const c = req.customer;
    const mine = c ? await Review.findOne({ where: { productId: product.id, customerId: c.id } }) : null;
    res.json({
      summary,
      items: rows.map(publicReview),
      page,
      hasMore: rows.length === PAGE,
      mine: mine ? publicReview(mine) : null,
      verifiedBuyer: c ? await isVerifiedBuyer(c.id, product.id) : false,
    });
  })
);

engagementRouter.post(
  "/products/:slug/reviews",
  requireCustomer,
  reviewLimiter,
  asyncHandler(async (req, res) => {
    const product = await productBySlug(req.params.slug);
    if (!product) return res.status(404).json({ error: "Product not found" });
    const rating = Number.parseInt(req.body?.rating, 10);
    if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: "Choose a star rating" });
    const body = cleanString(req.body?.body, 3000);
    if (!body || body.length < 10) return res.status(400).json({ error: "Tell us a little more — at least a sentence" });
    const title = cleanString(req.body?.title, 120);
    const c = req.customer;
    const verifiedBuyer = await isVerifiedBuyer(c.id, product.id);

    // One review per customer per bag; writing again replaces it (and it's checked again).
    const existing = await Review.findOne({ where: { productId: product.id, customerId: c.id } });
    const wasPublished = existing?.status === "published";
    const values = { rating, title, body, authorName: displayName(c.name), verifiedBuyer, status: "pending", publishedAt: null };
    let review;
    if (existing) review = await existing.update(values);
    else {
      try {
        review = await Review.create({ productId: product.id, customerId: c.id, ...values });
      } catch (err) {
        if (!(err instanceof UniqueConstraintError)) throw err;
        return res.status(409).json({ error: "You've already reviewed this bag" });
      }
    }
    if (wasPublished) await refreshProductRating(product.id);
    await logCustomerActivity(c, `Reviewed ${product.name}: ${rating}★${title ? ` "${title}"` : ""}`, { productId: product.id, reviewId: review.id });
    res.status(201).json({ review: publicReview(review), message: "Thank you — your review will appear once our team has checked it, usually within a day." });
  })
);

// ---- Likes ----------------------------------------------------------------------------------

engagementRouter.get(
  "/products/:slug/like",
  asyncHandler(async (req, res) => {
    const product = await productBySlug(req.params.slug);
    if (!product) return res.status(404).json({ error: "Product not found" });
    const liked = req.customer ? (await ProductLike.count({ where: { productId: product.id, customerId: req.customer.id } })) > 0 : false;
    res.json({ liked, count: product.likeCount });
  })
);

engagementRouter.put(
  "/products/:slug/like",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const product = await productBySlug(req.params.slug);
    if (!product) return res.status(404).json({ error: "Product not found" });
    const want = req.body?.liked !== false;
    const where = { productId: product.id, customerId: req.customer.id };
    if (want) {
      try {
        const [, created] = await ProductLike.findOrCreate({ where });
        if (created) {
          await product.increment("likeCount");
          recordGeoEvent("like", { req, customerId: req.customer.id, productId: product.id });
        }
      } catch (err) {
        if (!(err instanceof UniqueConstraintError)) throw err;
      }
    } else {
      const removed = await ProductLike.destroy({ where });
      if (removed) {
        await Product.decrement("likeCount", { where: { id: product.id, likeCount: { [Op.gt]: 0 } } });
        removeGeoEvent("like", { customerId: req.customer.id, productId: product.id });
      }
    }
    await product.reload({ attributes: ["likeCount"] });
    res.json({ liked: want, count: product.likeCount });
  })
);

// ---- "Complete the look" in the bag --------------------------------------------------------------

// Bags from the same categories as what's in the bag (but not those bags),
// photographed first, then the house's featured pieces to fill the row.
engagementRouter.get(
  "/recommendations",
  asyncHandler(async (req, res) => {
    const ids = String(req.query.productIds || "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 30);
    const limit = Math.min(12, Math.max(1, Number.parseInt(req.query.limit, 10) || 6));
    const inBag = ids.length ? await Product.findAll({ where: { id: ids }, attributes: ["id", "category", "currency"] }) : [];
    const categories = [...new Set(inBag.map((p) => p.category))];
    const exclude = { id: { [Op.notIn]: ids.length ? ids : [0] }, isActive: true, priceOnRequest: false };
    const picked = [];
    if (categories.length) {
      picked.push(...(await Product.findAll({ where: { ...exclude, category: categories }, order: [["isFeatured", "DESC"], ["ratingAvg", "DESC"], ["sortOrder", "ASC"]], limit: limit * 2 })));
    }
    if (picked.length < limit) {
      const have = [...ids, ...picked.map((p) => p.id)];
      picked.push(...(await Product.findAll({ where: { id: { [Op.notIn]: have.length ? have : [0] }, isActive: true, priceOnRequest: false }, order: [["isFeatured", "DESC"], ["sortOrder", "ASC"]], limit: limit * 2 })));
    }
    const photographed = (p) => (p.images?.length ? 0 : 1);
    const sorted = picked.sort((a, b) => photographed(a) - photographed(b)).slice(0, limit);
    const items = (await withVariants(sorted, req.market)).filter((p) => !p.soldOut);
    res.json(items);
  })
);

// ---- Scratch card ------------------------------------------------------------------------------------

engagementRouter.get(
  "/account/scratch-card",
  requireCustomer,
  asyncHandler(async (req, res) => {
    res.json(await scratchCardFor(req.customer, req.market));
  })
);

engagementRouter.post(
  "/account/scratch-card/:id/scratch",
  requireCustomer,
  asyncHandler(async (req, res) => {
    try {
      const card = await scratch(req.customer, req.params.id, req.market);
      logCustomerActivity(req.customer, `Scratched a gift card: ${card.offer} (${card.code})`).catch(() => {});
      res.json(card);
    } catch (err) {
      if (err instanceof OfferError) return res.status(404).json({ error: err.message });
      throw err;
    }
  })
);
