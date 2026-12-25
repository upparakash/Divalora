import { siteContent } from "../lib/siteConfig.js";
import { localAmount } from "../lib/market.js";

// Mirrors the server's cartOfferStatus() (services/offers.js) so the bag
// can show progress instantly. Checkout recalculates it on the server.
// The offer is set in INR; `currency` is the bag's currency.
export function cartOfferStatus(subtotal, currency = "INR") {
  const cfg = siteContent("cartOffer");
  if (!cfg?.enabled || !cfg.threshold) return null;
  const s = Number(subtotal) || 0;
  const threshold = localAmount(cfg.threshold, currency);
  const maxDiscount = cfg.maxDiscount ? localAmount(cfg.maxDiscount, currency) : 0;
  const nudgeWithin = cfg.nudgeWithin ? localAmount(cfg.nudgeWithin, currency) : 0;
  const unlocked = s >= threshold;
  const shortfall = unlocked ? 0 : Math.round((threshold - s) * 100) / 100;
  let discount = unlocked ? Math.round(s * cfg.percent) / 100 : 0;
  if (maxDiscount) discount = Math.min(discount, maxDiscount);
  return {
    percent: cfg.percent,
    threshold,
    currency,
    unlocked,
    shortfall,
    discount,
    progress: Math.min(1, s / threshold),
    showPrompt: unlocked || !nudgeWithin || shortfall <= nudgeWithin,
  };
}
