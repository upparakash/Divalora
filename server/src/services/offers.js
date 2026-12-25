import crypto from "crypto";
import { Op } from "sequelize";
import { Coupon, CouponRedemption, ScratchCard, Order } from "../models/index.js";
import { getContent } from "./content.js";
import { round2 } from "./tax.js";
import { formatMoney } from "../utils/money.js";
import { inrAmount } from "./markets.js";

// Discounts. One offer per order: the automatic bag offer ("20% off above
// ₹X", Admin → Offers) or a coupon code — whichever saves the customer more.
// Prices include GST, so a discount lowers the GST too (see allocate()).
//
// Thresholds and fixed amounts are set in INR; `market` (the shopper's
// currency, see services/markets.js) converts them to tidy local amounts.
// Without a market everything stays in INR.

const local = (inr, market) => (market ? inrAmount(inr, market) : Number(inr));
const money = (amount, market) => formatMoney(amount, market?.code || "INR");

export class OfferError extends Error {}

export function offerLabel(kind, value, market) {
  return kind === "percent" ? `${Number(value)}% off` : `${money(local(value, market), market)} off`;
}

// ---- Automatic bag offer -------------------------------------------------------------

// What the bag prompt shows: progress towards the offer and whether it's unlocked.
export async function cartOfferStatus(subtotal, market) {
  const cfg = await getContent("cartOffer");
  if (!cfg?.enabled || !cfg.threshold) return null;
  const s = Number(subtotal) || 0;
  const threshold = local(cfg.threshold, market);
  const maxDiscount = cfg.maxDiscount ? local(cfg.maxDiscount, market) : 0;
  const nudgeWithin = cfg.nudgeWithin ? local(cfg.nudgeWithin, market) : 0;
  const unlocked = s >= threshold;
  const shortfall = unlocked ? 0 : round2(threshold - s);
  let discount = unlocked ? round2((s * cfg.percent) / 100) : 0;
  if (maxDiscount) discount = Math.min(discount, maxDiscount);
  if (market?.decimals === 0) discount = Math.floor(discount);
  return {
    percent: cfg.percent,
    threshold,
    currency: market?.code || "INR",
    unlocked,
    shortfall,
    discount,
    maxDiscount: maxDiscount || null,
    // nudgeWithin 0 = always show the prompt while below the threshold.
    showPrompt: unlocked || !nudgeWithin || shortfall <= nudgeWithin,
    label: `${cfg.percent}% bag offer`,
  };
}

// ---- Coupons --------------------------------------------------------------------------------

export const normaliseCode = (code) =>
  String(code || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .slice(0, 32);

export function couponDiscount(coupon, subtotal, market) {
  let d = coupon.kind === "percent" ? (subtotal * Number(coupon.value)) / 100 : local(coupon.value, market);
  if (coupon.maxDiscount != null && Number(coupon.maxDiscount) > 0) d = Math.min(d, local(coupon.maxDiscount, market));
  d = round2(Math.min(d, subtotal));
  return market?.decimals === 0 ? Math.floor(d) : d;
}

// Throws OfferError with a customer-friendly reason when the coupon can't be used.
export async function checkCoupon(coupon, { customer, subtotal, transaction, market }) {
  const now = new Date();
  if (!coupon || !coupon.isActive || coupon.isScratchTemplate) throw new OfferError("This code isn't valid");
  if (coupon.customerId && coupon.customerId !== customer.id) throw new OfferError("This code belongs to another account");
  if (coupon.startsAt && coupon.startsAt > now) throw new OfferError("This code isn't active yet");
  if (coupon.endsAt && coupon.endsAt < now) throw new OfferError("This code has expired");
  if (coupon.minSubtotal != null && subtotal < local(coupon.minSubtotal, market)) {
    throw new OfferError(`This code works on bags of ${money(local(coupon.minSubtotal, market), market)} or more`);
  }
  if (coupon.usageLimit != null) {
    const used = await CouponRedemption.count({ where: { couponId: coupon.id }, transaction });
    if (used >= coupon.usageLimit) throw new OfferError("This code has been fully used");
  }
  if (coupon.perCustomerLimit) {
    const mine = await CouponRedemption.count({ where: { couponId: coupon.id, customerId: customer.id }, transaction });
    if (mine >= coupon.perCustomerLimit) throw new OfferError("You've already used this code");
  }
  if (coupon.firstOrderOnly) {
    const orders = await Order.count({ where: { customerId: customer.id, placedAt: { [Op.ne]: null }, status: { [Op.ne]: "cancelled" } }, transaction });
    if (orders > 0) throw new OfferError("This code is for your first order");
  }
}

// The discount for this bag: { amount, label, couponId, couponCode, couponError, cartOffer }.
export async function bestDiscount({ customer, subtotal, couponCode, transaction, market }) {
  const offer = await cartOfferStatus(subtotal, market);
  const offerAmount = offer?.unlocked ? offer.discount : 0;

  let coupon = null;
  let couponAmount = 0;
  let couponError = null;
  const code = normaliseCode(couponCode);
  if (code) {
    const row = await Coupon.findOne({ where: { code }, transaction, lock: transaction ? transaction.LOCK.UPDATE : undefined });
    try {
      await checkCoupon(row, { customer, subtotal, transaction, market });
      coupon = row;
      couponAmount = couponDiscount(row, subtotal, market);
    } catch (err) {
      if (!(err instanceof OfferError)) throw err;
      couponError = err.message;
    }
  }

  if (coupon && couponAmount >= offerAmount && couponAmount > 0) {
    return {
      amount: couponAmount,
      label: `Code ${coupon.code} · ${offerLabel(coupon.kind, coupon.value, market)}`,
      couponId: coupon.id,
      couponCode: coupon.code,
      couponError: null,
      note: offerAmount ? "Only one offer per order — we've applied your code, which saves you more." : null,
      cartOffer: offer,
    };
  }
  if (offerAmount > 0) {
    return {
      amount: offerAmount,
      label: offer.label,
      couponId: null,
      couponCode: null,
      couponError,
      note: coupon ? "Only one offer per order — the bag offer saves you more, so we've applied it instead of your code." : null,
      cartOffer: offer,
    };
  }
  return { amount: 0, label: null, couponId: null, couponCode: null, couponError, note: null, cartOffer: offer };
}

// Splits an order discount across the lines in proportion to their value
// (the last line takes the rounding remainder), so each line's GST is worked
// out on what was actually paid for it.
export function allocate(lineTotals, discount, decimals = 2) {
  const total = lineTotals.reduce((s, v) => s + v, 0);
  if (!discount || !total) return lineTotals.map(() => 0);
  const r = decimals === 0 ? Math.floor : round2;
  let left = round2(discount);
  return lineTotals.map((v, i) => {
    if (i === lineTotals.length - 1) return round2(Math.min(left, v));
    const share = r(Math.min(v, (discount * v) / total));
    left = round2(left - share);
    return share;
  });
}

// ---- Scratch cards ----------------------------------------------------------------------------

export async function activeScratchTemplate() {
  const now = new Date();
  return Coupon.findOne({
    where: {
      isScratchTemplate: true,
      isActive: true,
      [Op.and]: [{ [Op.or]: [{ startsAt: null }, { startsAt: { [Op.lte]: now } }] }, { [Op.or]: [{ endsAt: null }, { endsAt: { [Op.gt]: now } }] }],
    },
    order: [["id", "DESC"]],
  });
}

function randomCode(prefix = "DV") {
  // No 0/O/1/I, so codes are easy to read and type.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(8);
  const chars = [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
  return `${prefix}-${chars.slice(0, 4)}-${chars.slice(4)}`;
}

function cardJson(card, coupon, template, market) {
  return {
    id: card.id,
    scratched: !!card.scratchedAt,
    offer: offerLabel(template.kind, template.value, market),
    description: template.description || null,
    minSubtotal: template.minSubtotal != null ? local(template.minSubtotal, market) : null,
    currency: market?.code || "INR",
    firstOrderOnly: template.firstOrderOnly,
    // The code is only sent once it has been scratched.
    code: card.scratchedAt ? coupon.code : null,
    expiresAt: card.scratchedAt ? coupon.endsAt : null,
    used: card.scratchedAt ? coupon.isActive === false : false,
  };
}

// The customer's card for the running campaign (made on first view), or null.
export async function scratchCardFor(customer, market) {
  const template = await activeScratchTemplate();
  if (!template) return null;
  let card = await ScratchCard.findOne({ where: { customerId: customer.id, templateId: template.id } });
  if (!card) {
    let coupon = null;
    for (let attempt = 0; attempt < 5 && !coupon; attempt++) {
      try {
        coupon = await Coupon.create({
          code: randomCode(),
          description: template.description,
          kind: template.kind,
          value: template.value,
          maxDiscount: template.maxDiscount,
          minSubtotal: template.minSubtotal,
          startsAt: null,
          endsAt: template.endsAt,
          usageLimit: 1,
          perCustomerLimit: 1,
          firstOrderOnly: template.firstOrderOnly,
          isActive: true,
          customerId: customer.id,
          templateId: template.id,
        });
      } catch (err) {
        if (err.name !== "SequelizeUniqueConstraintError") throw err;
      }
    }
    try {
      card = await ScratchCard.create({ customerId: customer.id, templateId: template.id, couponId: coupon.id });
    } catch (err) {
      // Two tabs raced to make the card: keep the first and drop our spare code.
      if (err.name !== "SequelizeUniqueConstraintError") throw err;
      await coupon.destroy();
      card = await ScratchCard.findOne({ where: { customerId: customer.id, templateId: template.id } });
    }
  }
  const coupon = await Coupon.findByPk(card.couponId);
  if (!coupon) return null;
  const used = (await CouponRedemption.count({ where: { couponId: coupon.id } })) > 0;
  return { ...cardJson(card, coupon, template, market), used };
}

export async function scratch(customer, cardId, market) {
  const card = await ScratchCard.findOne({ where: { id: Number(cardId), customerId: customer.id } });
  if (!card) throw new OfferError("Card not found");
  const template = await Coupon.findByPk(card.templateId);
  const coupon = await Coupon.findByPk(card.couponId);
  if (!template || !coupon) throw new OfferError("This offer has ended");
  if (!card.scratchedAt) {
    card.scratchedAt = new Date();
    await card.save();
    if (template.validDays) {
      const ends = new Date(Date.now() + template.validDays * 24 * 60 * 60 * 1000);
      coupon.endsAt = template.endsAt && template.endsAt < ends ? template.endsAt : ends;
      await coupon.save();
    }
  }
  return cardJson(card, coupon, template, market);
}
