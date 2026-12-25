import { mediaUrl } from "./siteConfig.js";
import { marketHeaders } from "./market.js";

const API_BASE = "/api";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers: { ...marketHeaders(), ...options.headers } });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const error = new Error(body.error || `Request failed: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
}

export function getProducts({ category, sort, page, limit, featured, isNew, excludeSlug } = {}) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (sort) params.set("sort", sort);
  if (page) params.set("page", page);
  if (limit) params.set("limit", limit);
  if (featured !== undefined) params.set("featured", featured);
  if (isNew !== undefined) params.set("isNew", isNew);
  if (excludeSlug) params.set("excludeSlug", excludeSlug);
  const query = params.toString();
  return request(`/products${query ? `?${query}` : ""}`);
}

export function getProduct(idOrSlug) {
  return request(`/products/${encodeURIComponent(idOrSlug)}`);
}

export function getCategories() {
  return request("/categories");
}

export function search(q, limit) {
  const params = new URLSearchParams({ q });
  if (limit) params.set("limit", limit);
  return request(`/search?${params.toString()}`);
}

// Product photography convention: products/<slug>/<filename> in media
// storage. Returns null when a product has no images yet, so callers can
// show a placeholder instead of a broken <img>.
export function productImageUrl(product, index = 0) {
  const filename = product?.images?.[index];
  if (!filename) return null;
  return mediaUrl(`products/${product.slug}/${filename}`);
}

const PRODUCT_WIDTHS = [400, 800, 1600];
const BANNER_WIDTHS = [960, 1920];

function variantsFor(prefix, filename, widths) {
  const stem = filename.replace(/\.[^.]+$/, "");
  return widths.map((w) => `${mediaUrl(`${prefix}/${stem}-${w}.webp`)} ${w}w`).join(", ");
}

// WebP srcset for a product image, or undefined if it hasn't been optimised
// (the plain JPEG src is used then).
export function productImageSrcSet(product, index = 0) {
  const filename = product?.images?.[index];
  if (!filename || !product.imageVariants?.includes(filename)) return undefined;
  return variantsFor(`products/${product.slug}`, filename, PRODUCT_WIDTHS);
}

export function getBanners(placement) {
  return request(`/banners?placement=${encodeURIComponent(placement)}`);
}

// Banner media convention: banners/<id>/<filename> in media storage.
export function bannerMediaUrl(banner) {
  if (!banner?.mediaFilename) return null;
  return mediaUrl(`banners/${banner.id}/${banner.mediaFilename}`);
}

export function bannerSrcSet(banner) {
  if (!banner?.mediaFilename || !banner.mediaVariants || banner.mediaType !== "image") return undefined;
  return variantsFor(`banners/${banner.id}`, banner.mediaFilename, BANNER_WIDTHS);
}

export function bannerPosterUrl(banner) {
  if (!banner?.posterFilename) return null;
  return mediaUrl(`banners/${banner.id}/${banner.posterFilename}`);
}

// Newsletter / contact / product enquiry. `website` is the hidden honeypot
// field — real visitors leave it empty.
export function submitLead(data) {
  return request("/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...data, pagePath: window.location.pathname }),
  });
}
