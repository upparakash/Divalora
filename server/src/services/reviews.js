import { Op } from "sequelize";
import { Product, Review, Order, OrderItem } from "../models/index.js";
import { round2 } from "./tax.js";

// Recomputes a product's star rating from its published reviews. Called
// whenever a review is published, hidden, edited or deleted, so the rating
// on cards and the product page always matches what's shown.
export async function refreshProductRating(productId) {
  const rows = await Review.findAll({ where: { productId, status: "published" }, attributes: ["rating"] });
  const count = rows.length;
  const avg = count ? round2(rows.reduce((s, r) => s + r.rating, 0) / count) : 0;
  await Product.update({ ratingAvg: avg, ratingCount: count }, { where: { id: productId } });
  return { avg, count };
}

export async function ratingSummary(productId) {
  const rows = await Review.findAll({ where: { productId, status: "published" }, attributes: ["rating"] });
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const r of rows) distribution[r.rating] = (distribution[r.rating] || 0) + 1;
  const count = rows.length;
  return { count, avg: count ? round2(rows.reduce((s, r) => s + r.rating, 0) / count) : 0, distribution };
}

// Bought it (an order that was placed and not cancelled)?
export async function isVerifiedBuyer(customerId, productId) {
  const orders = await Order.findAll({ where: { customerId, placedAt: { [Op.ne]: null }, status: { [Op.notIn]: ["cancelled", "pending_payment"] } }, attributes: ["id"] });
  if (!orders.length) return false;
  return (await OrderItem.count({ where: { orderId: orders.map((o) => o.id), productId } })) > 0;
}

// "Priya S." from "Priya Sharma".
export function displayName(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "DIVELORA client";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

export function publicReview(r) {
  return {
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    author: r.authorName,
    verifiedBuyer: r.verifiedBuyer,
    date: r.publishedAt || r.createdAt,
    status: r.status,
  };
}
