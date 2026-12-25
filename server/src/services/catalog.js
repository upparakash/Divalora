import { Op } from "sequelize";
import { ProductVariant, LOW_STOCK } from "../models/ProductVariant.js";
import { productPrice, productCompareAt } from "./markets.js";

// Shape a variant for the storefront: never expose exact stock counts beyond
// "only N left", so competitors can't read inventory.
// `price` is the price in the shopper's currency (see priceVariant).
export function publicVariant(v, product, price = v.priceOverride ?? product.price) {
  let availability = "in_stock";
  if (v.stock !== null && v.stock !== undefined) {
    if (v.stock <= 0) availability = "sold_out";
    else if (v.stock <= LOW_STOCK) availability = "low_stock";
  }
  return {
    id: v.id,
    sku: v.sku,
    colorway: v.colorway,
    size: v.size,
    price: Number(price).toFixed(2),
    images: v.images || [],
    availability,
    left: availability === "low_stock" ? v.stock : undefined,
  };
}

export async function variantsByProduct(productIds) {
  if (!productIds.length) return new Map();
  const rows = await ProductVariant.findAll({
    where: { productId: { [Op.in]: productIds }, isActive: true },
    order: [["sortOrder", "ASC"], ["id", "ASC"]],
  });
  const map = new Map();
  for (const v of rows) {
    if (!map.has(v.productId)) map.set(v.productId, []);
    map.get(v.productId).push(v);
  }
  return map;
}

// A variant priced in the shopper's currency.
export async function priceVariant(v, product, market) {
  return publicVariant(v, product, await productPrice(product, market, v.priceOverride));
}

// Product JSON for the storefront, priced in the shopper's market
// (price, compareAtPrice and currency replaced; hand-set prices not exposed).
export async function pricedProduct(product, market) {
  const json = product.toJSON ? product.toJSON() : { ...product };
  delete json.priceOverrides;
  if (!market) return json;
  const price = await productPrice(product, market);
  const was = await productCompareAt(product, market);
  return { ...json, price: Number(price).toFixed(2), compareAtPrice: was === null ? null : Number(was).toFixed(2), currency: market.code };
}

// Adds `variants` + `soldOut` to product JSON for the storefront.
export async function withVariants(products, market) {
  const list = Array.isArray(products) ? products : [products];
  const map = await variantsByProduct(list.map((p) => p.id));
  const out = await Promise.all(
    list.map(async (p) => {
      const json = await pricedProduct(p, market);
      const variants = await Promise.all((map.get(p.id) || []).map((v) => priceVariant(v, p, market)));
      return { ...json, variants, soldOut: variants.length > 0 && variants.every((v) => v.availability === "sold_out") };
    })
  );
  return Array.isArray(products) ? out : out[0];
}
