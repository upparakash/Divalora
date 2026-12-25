import { Op } from "sequelize";
import { env } from "../config/env.js";
import { sequelize } from "../db/sequelize.js";
import {
  Order,
  OrderItem,
  OrderEvent,
  CartItem,
  ProductVariant,
  Product,
  Contact,
  Activity,
} from "../models/index.js";
import { getSettings } from "./settings.js";
import { nextNumber, financialYear } from "./counters.js";
import { taxIncluded, round2 } from "./tax.js";
import { sendMail, renderEmail } from "./mailer.js";
import { formatInr, formatMoney } from "../utils/money.js";
import { countryName } from "../utils/countries.js";
import { marketFor, productPrice, zoneFor, inrAmount, toInr } from "./markets.js";
import { razorpayConfigured, createGatewayOrder, refundPayment } from "./gateways/razorpay.js";
import { fakePaymentsEnabled, createFakeOrder } from "./gateways/fake.js";
import { shiprocketConfigured, checkServiceability, cancelShipment } from "./gateways/shiprocket.js";
import { bestDiscount, allocate } from "./offers.js";
import { recordGeoEvent } from "./geo.js";
import { CouponRedemption, GeoEvent } from "../models/index.js";

export const PAYMENT_WINDOW_MS = 30 * 60 * 1000;
const CANCELLABLE = ["pending_payment", "placed", "confirmed", "packed"];

export class OrderError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function onlinePaymentsAvailable() {
  return razorpayConfigured() || fakePaymentsEnabled();
}

// ---- Quote ------------------------------------------------------------------------

async function cartLines(customerId, transaction) {
  const rows = await CartItem.findAll({ where: { customerId }, transaction });
  if (!rows.length) return [];
  const variants = await ProductVariant.findAll({
    where: { id: { [Op.in]: rows.map((r) => r.variantId) }, isActive: true },
    include: [{ model: Product, as: "product" }],
    transaction,
    // Locks the stock rows while an order is being placed.
    lock: transaction ? transaction.LOCK.UPDATE : undefined,
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  return rows
    .map((r) => ({ cart: r, variant: byId.get(r.variantId) }))
    .filter((l) => l.variant?.product?.isActive && !l.variant.product.priceOnRequest)
    .map(({ cart, variant }) => ({ cart, variant }));
}

async function pricedCartLines(customerId, transaction, market) {
  const raw = await cartLines(customerId, transaction);
  return Promise.all(
    raw.map(async ({ cart, variant }) => {
      const unitPrice = await productPrice(variant.product, market, variant.priceOverride);
      return { variant, product: variant.product, quantity: cart.quantity, unitPrice, lineTotal: round2(unitPrice * cart.quantity) };
    })
  );
}

// Which currency an order is charged in: India deliveries are always INR
// (GST, COD, domestic payments); deliveries abroad use the shopper's currency.
async function orderMarket(market, shipCountry) {
  if (shipCountry === "IN") return marketFor("INR");
  return market?.code ? market : marketFor("INR");
}

export const DUTIES_NOTE = "Import duties and taxes may be charged on delivery by your country's customs (not included in the price).";

// Totals, delivery estimate and which payment methods are allowed. Throws an
// OrderError if the bag can't be bought online as it is.
export async function quote(customer, { address, paymentMethod, couponCode, market } = {}, transaction) {
  const settings = await getSettings();
  const shipCountry = address?.country || market?.country || "IN";
  const isExport = shipCountry !== "IN";
  const m = await orderMarket(market, shipCountry);
  const lines = await pricedCartLines(customer.id, transaction, m);
  if (!lines.length) throw new OrderError("Your bag is empty");
  const zone = await zoneFor(shipCountry);
  const shipError = zone ? null : `We don't ship to ${countryName(shipCountry)} yet — please contact us and we'll help you order.`;

  for (const l of lines) {
    if (l.variant.stock !== null && l.variant.stock < l.quantity) {
      throw new OrderError(l.variant.stock <= 0 ? `${l.product.name} has just sold out` : `Only ${l.variant.stock} of ${l.product.name} left — please reduce the quantity`, 409);
    }
  }

  const subtotal = round2(lines.reduce((s, l) => s + l.lineTotal, 0));
  // One offer per order: the bag offer or a coupon, whichever saves more.
  const offer = await bestDiscount({ customer, subtotal, couponCode, transaction, market: m });
  const discount = offer.amount;
  const shares = allocate(
    lines.map((l) => l.lineTotal),
    discount,
    m.decimals
  );
  lines.forEach((l, i) => {
    l.discount = shares[i];
  });
  const net = round2(subtotal - discount);
  // India: Store settings → Shipping. Abroad: the zone's rate (Admin → Markets), converted.
  const feeInr = isExport ? Number(zone?.rate || 0) : Number(settings.shippingFee || 0);
  const freeAboveInr = isExport ? zone?.freeAbove : settings.freeShippingAbove;
  const fee = inrAmount(feeInr, m);
  // Free delivery is judged on what the customer pays for the items.
  const shippingFee = !zone ? 0 : freeAboveInr != null && net >= inrAmount(freeAboveInr, m) ? 0 : fee;
  const total = round2(net + shippingFee);
  // Exports are zero-rated (under LUT): no GST.
  const gstRate = isExport ? 0 : Number(settings.gstRate || 0);

  let delivery = isExport && zone?.estimate ? { estimate: zone.estimate } : null;
  if (address && !isExport && shiprocketConfigured() && settings.pickupPincode) {
    try {
      delivery = await checkServiceability({
        pickupPincode: settings.pickupPincode,
        deliveryPincode: address.pincode,
        weightKg: Number(settings.parcelWeightKg || 1),
        cod: paymentMethod === "cod",
      });
      if (!delivery.serviceable) throw new OrderError(`Sorry, we can't deliver to PIN code ${address.pincode} yet`);
    } catch (err) {
      if (err instanceof OrderError) throw err;
      console.error("[shiprocket] serviceability check failed:", err.message);
      delivery = null; // don't block checkout if Shiprocket is briefly down
    }
  }

  const codLimit = settings.codMaxAmount != null ? Number(settings.codMaxAmount) : null;
  const codReason = isExport
    ? "Cash on Delivery is only available in India"
    : !settings.codEnabled
    ? "Cash on Delivery isn't offered"
    : codLimit != null && total > codLimit
      ? `Cash on Delivery is available for orders up to ${formatInr(codLimit)}`
      : delivery && !delivery.codAvailable
        ? "Cash on Delivery isn't available for this PIN code"
        : null;

  return {
    currency: m.code,
    fxRate: m.rate,
    market: m,
    isExport,
    shipCountry,
    shipError,
    shipZone: zone ? { id: zone.id, name: zone.name, estimate: zone.estimate || null } : null,
    dutiesNote: isExport ? DUTIES_NOTE : null,
    lines,
    subtotal,
    discount,
    discountLabel: offer.label,
    couponId: offer.couponId,
    couponCode: offer.couponCode,
    couponError: offer.couponError,
    offerNote: offer.note,
    cartOffer: offer.cartOffer,
    shippingFee,
    total,
    gstRate,
    // GST per line on the discounted value, plus GST inside the delivery fee.
    taxTotal: round2(lines.reduce((s, l) => s + taxIncluded(round2(l.lineTotal - l.discount), gstRate), 0) + taxIncluded(shippingFee, gstRate)),
    delivery,
    methods: {
      online: onlinePaymentsAvailable(),
      cod: !codReason,
      codReason,
      testMode: !razorpayConfigured() && fakePaymentsEnabled(),
    },
  };
}

// ---- Events, email, CRM -----------------------------------------------------------------

const money = (order, amount) => formatMoney(amount, order.currency || "INR");
// An order amount in INR, at the rate stored on the order.
export const orderInr = (order, amount) => Math.round(Number(amount) * Number(order.fxRate || 1) * 100) / 100;
export const isExportOrder = (order) => (order.shipTo?.country || "IN") !== "IN";

export async function addEvent(order, type, message, { staffId = null, visible = true, meta, transaction } = {}) {
  return OrderEvent.create({ orderId: order.id, type, message, staffId, visibleToCustomer: visible, meta }, { transaction });
}

async function logCrm(order, body, { converted = false } = {}) {
  if (!order.contactId) return;
  await Activity.create({ contactId: order.contactId, type: "form", body, meta: { orderNumber: order.number } });
  const contact = await Contact.findByPk(order.contactId);
  if (!contact) return;
  contact.lastActivityAt = new Date();
  if (converted && contact.stage !== "converted") {
    await Activity.create({ contactId: contact.id, type: "stage", body: `Moved from ${contact.stage} to Converted (order ${order.number})`, meta: { from: contact.stage, to: "converted" } });
    contact.stage = "converted";
    contact.isProspect = true;
  }
  await contact.save();
}

const orderUrl = (order) => `${env.siteUrl}/account/orders/${order.number}`;

export async function emailCustomer(order, { subject, heading, intro, ctaLabel = "View your order" }) {
  if (!order.contactEmail) return;
  const items = await OrderItem.findAll({ where: { orderId: order.id } });
  const { html, text } = renderEmail({
    heading,
    intro,
    rows: [
      ...items.map((i) => ({
        title: `${i.quantity} × ${i.name}`,
        lines: [[i.colorway, i.size].filter(Boolean).join(" · "), money(order, i.lineTotal)].filter(Boolean),
        href: orderUrl(order),
      })),
      ...(Number(order.discount) > 0 ? [{ title: `Savings −${money(order, order.discount)}`, lines: [order.discountLabel || "Offer applied"], href: orderUrl(order) }] : []),
      {
        title: `Total ${money(order, order.total)}`,
        lines: [order.paymentMethod === "cod" ? "Pay on delivery" : "Paid online", isExportOrder(order) ? DUTIES_NOTE : "Prices include GST"],
        href: orderUrl(order),
      },
    ],
    ctaLabel,
    ctaHref: orderUrl(order),
    footer: `Order ${order.number}. Questions? Reply to this email or visit ${env.siteUrl}/contact`,
  });
  await sendMail({ to: order.contactEmail, subject, html, text });
}

async function notifyTeam(order) {
  // Reuses the new-lead alert channel: staff with alerts on get an email.
  const { Staff } = await import("../models/index.js");
  const staff = await Staff.findAll({ where: { isActive: true, notifyNewLeads: true, email: { [Op.ne]: null } } });
  if (!staff.length) return;
  const { html, text } = renderEmail({
    heading: `New order ${order.number}`,
    intro: `${order.shipTo.fullName} — ${money(order, order.total)} — ${order.paymentMethod === "cod" ? "Cash on Delivery" : "paid online"}. Ship to ${[order.shipTo.city, order.shipTo.state, countryName(order.shipTo.country || "IN")].filter(Boolean).join(", ")}.`,
    ctaLabel: "Open the order",
    ctaHref: `${env.siteUrl}/admin/orders/${order.number}`,
  });
  await Promise.all(staff.map((s) => sendMail({ to: s.email, subject: `New order ${order.number} — ${money(order, order.total)}`, html, text })));
}

// ---- Placing ---------------------------------------------------------------------------

async function assignInvoice(order, transaction) {
  if (order.invoiceNumber) return;
  const settings = await getSettings();
  const fy = financialYear();
  const seq = await nextNumber(`invoice:${fy}`, transaction);
  order.invoiceNumber = `${settings.invoicePrefix || "DV"}/${fy}/${String(seq).padStart(5, "0")}`;
  order.invoiceDate = new Date();
}

export async function placeOrder(customer, { address, paymentMethod, note, couponCode, market }) {
  if (!["razorpay", "cod"].includes(paymentMethod)) throw new OrderError("Choose a payment method");
  if (paymentMethod === "razorpay" && !onlinePaymentsAvailable()) throw new OrderError("Online payment isn't available right now");

  const settings = await getSettings();
  const order = await sequelize.transaction(async (transaction) => {
    const q = await quote(customer, { address, paymentMethod, couponCode, market }, transaction);
    if (q.shipError) throw new OrderError(q.shipError);
    if (paymentMethod === "cod" && !q.methods.cod) throw new OrderError(q.methods.codReason);
    // A code the customer typed must still be valid at the moment of ordering.
    if (q.couponError) throw new OrderError(q.couponError);

    const seq = await nextNumber("order", transaction);
    const isCod = paymentMethod === "cod";
    const now = new Date();
    const created = await Order.create(
      {
        number: `DV${String(100000 + seq)}`,
        customerId: customer.id,
        contactId: customer.contactId,
        status: isCod ? "placed" : "pending_payment",
        paymentMethod,
        paymentStatus: isCod ? "cod_pending" : "pending",
        currency: q.currency,
        fxRate: q.fxRate,
        subtotal: q.subtotal,
        discount: q.discount,
        discountLabel: q.discountLabel,
        couponCode: q.couponCode,
        shippingFee: q.shippingFee,
        total: q.total,
        taxTotal: q.taxTotal,
        gstRate: q.gstRate,
        shipTo: address,
        contactEmail: customer.email,
        contactPhone: address.phone || customer.phone,
        customerNote: note || null,
        expectedDelivery: q.delivery?.etd ? new Date(q.delivery.etd) : null,
        expiresAt: isCod ? null : new Date(now.getTime() + PAYMENT_WINDOW_MS),
        placedAt: isCod ? now : null,
      },
      { transaction }
    );

    for (const l of q.lines) {
      const reserve = l.variant.stock !== null;
      if (reserve) await l.variant.decrement("stock", { by: l.quantity, transaction });
      await OrderItem.create(
        {
          orderId: created.id,
          productId: l.product.id,
          variantId: l.variant.id,
          sku: l.variant.sku,
          name: l.product.name,
          colorway: l.variant.colorway,
          size: l.variant.size,
          hsn: settings.hsnCode || null,
          unitPrice: l.unitPrice,
          quantity: l.quantity,
          lineTotal: l.lineTotal,
          discount: l.discount,
          taxAmount: taxIncluded(round2(l.lineTotal - l.discount), q.gstRate),
          stockReserved: reserve,
        },
        { transaction }
      );
    }
    if (q.couponId) {
      // Stored in INR so the Offers page can add up savings across currencies.
      await CouponRedemption.create({ couponId: q.couponId, customerId: customer.id, orderId: created.id, amount: toInr(q.discount, q.market) }, { transaction });
    }

    if (isCod) {
      await assignInvoice(created, transaction);
      await created.save({ transaction });
      await CartItem.destroy({ where: { customerId: customer.id }, transaction });
      await addEvent(created, "placed", "Order placed — Cash on Delivery", { transaction });
    } else {
      await addEvent(created, "created", "Order created — waiting for payment", { transaction, visible: false });
    }
    return created;
  });

  if (order.paymentMethod === "cod") {
    afterPlaced(order).catch((err) => console.error("[order]", err.message));
    return { order };
  }

  // Online: open a payment with the gateway (outside the DB transaction).
  try {
    if (razorpayConfigured()) {
      const g = await createGatewayOrder({ amount: order.total, currency: order.currency, receipt: order.number, notes: { order: order.number } });
      order.gatewayOrderId = g.id;
    } else {
      order.gatewayOrderId = createFakeOrder(order.number).id;
    }
    await order.save();
  } catch (err) {
    await cancelOrder(order, { reason: "Payment could not be started", by: "system" });
    throw new OrderError(`We couldn't start the payment: ${err.message}`, 502);
  }
  return { order };
}

async function afterPlaced(order) {
  // The map adds up revenue in INR.
  await recordGeoEvent("order", { customerId: order.customerId, orderId: order.id, amount: orderInr(order, order.total), shipTo: order.shipTo });
  await logCrm(order, `Placed order ${order.number} (${money(order, order.total)}${order.currency !== "INR" ? ` ≈ ${formatInr(orderInr(order, order.total))}` : ""}, ${order.paymentMethod === "cod" ? "COD" : "paid online"})`, { converted: true });
  await emailCustomer(order, {
    subject: `Order confirmed — ${order.number}`,
    heading: "Thank you for your order",
    intro: `We've received your order ${order.number} and will let you know as soon as it ships.`,
  });
  await notifyTeam(order);
}

// Payment succeeded (checkout callback or webhook). Safe to call twice.
export async function markPaid(order, { paymentId, via }) {
  let justPaid = false;
  await sequelize.transaction(async (transaction) => {
    await order.reload({ transaction, lock: transaction.LOCK.UPDATE });
    if (order.paymentStatus === "paid") return;
    if (order.status === "cancelled") {
      // Paid after we'd already released the stock (e.g. paid at minute 31).
      order.gatewayPaymentId = paymentId;
      order.paymentStatus = "paid";
      await order.save({ transaction });
      await addEvent(order, "late_payment", `Payment arrived after the order was cancelled (${via}) — refund needed`, { transaction, visible: false });
      return;
    }
    order.gatewayPaymentId = paymentId;
    order.paymentStatus = "paid";
    order.status = "placed";
    order.placedAt = new Date();
    order.expiresAt = null;
    await assignInvoice(order, transaction);
    await order.save({ transaction });
    await CartItem.destroy({ where: { customerId: order.customerId }, transaction });
    await addEvent(order, "paid", "Payment received — order placed", { transaction, meta: { paymentId, via } });
    justPaid = true;
  });
  if (order.status === "cancelled" && order.paymentStatus === "paid" && !Number(order.refundedAmount)) {
    await refundOrder(order, { amount: Number(order.total), reason: "Paid after the order had expired", by: "system" }).catch((err) =>
      console.error("[order] late-payment refund failed:", err.message)
    );
  }
  if (justPaid) afterPlaced(order).catch((err) => console.error("[order]", err.message));
  return order;
}

// ---- Cancelling & refunds -----------------------------------------------------------------

async function restock(order, transaction) {
  const items = await OrderItem.findAll({ where: { orderId: order.id, stockReserved: true }, transaction });
  for (const i of items) {
    if (i.variantId) await ProductVariant.increment("stock", { by: i.quantity, where: { id: i.variantId }, transaction });
    i.stockReserved = false;
    await i.save({ transaction });
  }
}

export async function cancelOrder(order, { reason, by = "customer", staffId = null }) {
  await sequelize.transaction(async (transaction) => {
    await order.reload({ transaction, lock: transaction.LOCK.UPDATE });
    if (!CANCELLABLE.includes(order.status)) throw new OrderError("This order can no longer be cancelled — it has already shipped");
    await restock(order, transaction);
    // The coupon can be used again, and the order leaves the sales map.
    await CouponRedemption.destroy({ where: { orderId: order.id }, transaction });
    await GeoEvent.destroy({ where: { orderId: order.id, type: "order" }, transaction });
    order.status = "cancelled";
    order.cancelledAt = new Date();
    order.cancelReason = reason || null;
    order.expiresAt = null;
    if (order.paymentStatus === "pending" || order.paymentStatus === "cod_pending") order.paymentStatus = "cancelled";
    await order.save({ transaction });
    const who = by === "customer" ? "by you" : by === "system" ? "" : "by DIVELORA";
    await addEvent(order, "cancelled", `Order cancelled ${who}${reason ? ` — ${reason}` : ""}`.replace(/\s+/g, " ").trim(), { transaction, staffId });
  });

  if (order.shiprocketOrderId && shiprocketConfigured()) {
    await cancelShipment(order.shiprocketOrderId).catch((err) => console.error("[shiprocket] cancel failed:", err.message));
  }
  if (order.paymentStatus === "paid") {
    await refundOrder(order, { amount: Number(order.total) - Number(order.refundedAmount), reason: reason || "Order cancelled", by, staffId });
  }
  if (by !== "system") {
    logCrm(order, `Order ${order.number} cancelled${reason ? `: ${reason}` : ""}`).catch(() => {});
    emailCustomer(order, {
      subject: `Order ${order.number} cancelled`,
      heading: "Your order has been cancelled",
      intro: order.paymentStatus === "paid" || Number(order.refundedAmount) ? "Your refund has been started and usually reaches your account in 5–7 business days." : "No payment was taken.",
    }).catch(() => {});
  }
  return order;
}

// Refunds online payments through Razorpay; COD refunds are recorded (paid out by bank transfer).
export async function refundOrder(order, { amount, reason, by = "staff", staffId = null }) {
  const remaining = round2(Number(order.total) - Number(order.refundedAmount));
  const value = round2(Math.min(Number(amount), remaining));
  if (!(value > 0)) throw new OrderError("Nothing left to refund on this order");

  let ref = null;
  if (order.paymentMethod === "razorpay" && order.paymentStatus !== "cod_collected") {
    if (!order.gatewayPaymentId) throw new OrderError("This order has no online payment to refund");
    if (razorpayConfigured() && !order.gatewayPaymentId.startsWith("fake_")) {
      const r = await refundPayment(order.gatewayPaymentId, value, { order: order.number, reason: (reason || "").slice(0, 200) }, order.currency);
      ref = r.id;
    } else {
      ref = `fake_refund_${Date.now()}`;
    }
  }
  order.refundedAmount = round2(Number(order.refundedAmount) + value);
  order.paymentStatus = order.refundedAmount >= Number(order.total) ? "refunded" : "partially_refunded";
  await order.save();
  const how = ref ? "to the original payment method" : "by bank transfer (Cash on Delivery order)";
  await addEvent(order, "refund", `Refund of ${money(order, value)} ${ref ? "issued" : "recorded"} ${how}${reason ? ` — ${reason}` : ""}`, {
    staffId,
    meta: { amount: value, ref, by },
  });
  return { amount: value, ref };
}

// Online orders not paid within the window give their stock back.
export async function expireUnpaidOrders() {
  const stale = await Order.findAll({ where: { status: "pending_payment", expiresAt: { [Op.lt]: new Date() } }, limit: 50 });
  for (const o of stale) {
    await cancelOrder(o, { reason: "Payment not completed in time", by: "system" }).catch((err) => console.error("[order] expire failed:", err.message));
  }
  return stale.length;
}

export function startOrderJobs() {
  const t = setInterval(() => expireUnpaidOrders().catch((err) => console.error("[order]", err.message)), 5 * 60 * 1000);
  t.unref();
}
