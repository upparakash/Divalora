import { Router } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";
import { Order, OrderItem, OrderEvent, ReturnRequest, CustomerAddress } from "../models/index.js";
import { RETURN_REASONS } from "../models/Order.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { cleanString } from "../utils/phone.js";
import { loadCustomer, requireCustomer } from "../middleware/customerAuth.js";
import { quote, placeOrder, markPaid, cancelOrder, addEvent, OrderError, DUTIES_NOTE } from "../services/orders.js";
import { invoicePdf } from "../services/invoice.js";
import { getSettings } from "../services/settings.js";
import { razorpayConfigured, verifyCheckoutSignature, verifyWebhookSignature, toMinorUnits } from "../services/gateways/razorpay.js";
import { fakePaymentsEnabled, fakePaymentProof, verifyFakePayment } from "../services/gateways/fake.js";
import { applyTrackingUpdate } from "../services/shipping.js";

export const checkoutRouter = Router();
checkoutRouter.use(["/checkout", "/account/orders"], loadCustomer);

const placeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Too many attempts — please wait a few minutes." } });

function handle(fn) {
  return asyncHandler(async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof OrderError) return res.status(err.status).json({ error: err.message });
      throw err;
    }
  });
}

async function addressFor(customerId, addressId) {
  const a = await CustomerAddress.findOne({ where: { id: Number(addressId), customerId } });
  if (!a) throw new OrderError("Choose a delivery address");
  return { fullName: a.fullName, phone: a.phone, line1: a.line1, line2: a.line2, landmark: a.landmark, city: a.city, state: a.state, pincode: a.pincode, country: a.country || "IN" };
}

function quoteJson(q) {
  return {
    lines: q.lines.map((l) => ({
      variantId: l.variant.id,
      name: l.product.name,
      slug: l.product.slug,
      colorway: l.variant.colorway,
      size: l.variant.size,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      lineTotal: l.lineTotal,
      image: l.variant.images?.[0] || l.product.images?.[0] || null,
      imageVariants: l.product.imageVariants || [],
    })),
    currency: q.currency,
    isExport: q.isExport,
    shipCountry: q.shipCountry,
    shipError: q.shipError,
    shipZone: q.shipZone,
    dutiesNote: q.dutiesNote,
    subtotal: q.subtotal,
    discount: q.discount,
    discountLabel: q.discountLabel,
    couponCode: q.couponCode,
    couponError: q.couponError,
    offerNote: q.offerNote,
    cartOffer: q.cartOffer,
    shippingFee: q.shippingFee,
    total: q.total,
    gstRate: q.gstRate,
    taxTotal: q.taxTotal,
    delivery: q.delivery,
    methods: q.methods,
  };
}

function paymentDetails(order, customer) {
  if (razorpayConfigured()) {
    return {
      provider: "razorpay",
      key: env.razorpay.keyId,
      gatewayOrderId: order.gatewayOrderId,
      amount: toMinorUnits(order.total, order.currency),
      currency: order.currency,
      // Full international number (international payments fail with dummy details).
      prefill: { name: order.shipTo.fullName, email: customer.email || "", contact: order.contactPhone || "" },
    };
  }
  return { provider: "fake", gatewayOrderId: order.gatewayOrderId, amount: toMinorUnits(order.total, order.currency), currency: order.currency, total: order.total };
}

// ---- Checkout ------------------------------------------------------------------------

checkoutRouter.post(
  "/checkout/quote",
  requireCustomer,
  handle(async (req, res) => {
    const address = req.body?.addressId ? await addressFor(req.customer.id, req.body.addressId) : null;
    res.json(quoteJson(await quote(req.customer, { address, paymentMethod: req.body?.paymentMethod, couponCode: req.body?.couponCode, market: req.market })));
  })
);

checkoutRouter.post(
  "/checkout/place",
  requireCustomer,
  placeLimiter,
  handle(async (req, res) => {
    const address = await addressFor(req.customer.id, req.body?.addressId);
    const { order } = await placeOrder(req.customer, {
      address,
      paymentMethod: req.body?.paymentMethod,
      note: cleanString(req.body?.note, 1000),
      couponCode: req.body?.couponCode,
      market: req.market,
    });
    res.status(201).json({
      number: order.number,
      status: order.status,
      payment: order.status === "pending_payment" ? paymentDetails(order, req.customer) : null,
    });
  })
);

async function ownOrder(req, number) {
  const order = await Order.findOne({ where: { number: String(number || ""), customerId: req.customer.id } });
  if (!order) throw new OrderError("Order not found", 404);
  return order;
}

// Razorpay Checkout success callback.
checkoutRouter.post(
  "/checkout/verify",
  requireCustomer,
  handle(async (req, res) => {
    const order = await ownOrder(req, req.body?.orderNumber);
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
    const ok =
      orderId === order.gatewayOrderId &&
      (orderId?.startsWith("fake_") ? verifyFakePayment({ orderId, paymentId, signature }) : razorpayConfigured() && verifyCheckoutSignature({ orderId, paymentId, signature }));
    if (!ok) {
      await addEvent(order, "payment_check_failed", "Payment confirmation could not be verified", { visible: false });
      throw new OrderError("We couldn't confirm your payment. If money was taken it will be refunded automatically — please contact us.", 400);
    }
    await markPaid(order, { paymentId, via: "checkout" });
    res.json({ number: order.number, status: order.status });
  })
);

// Resume payment for an order still waiting for it (e.g. the payment window was closed).
checkoutRouter.post(
  "/checkout/retry",
  requireCustomer,
  handle(async (req, res) => {
    const order = await ownOrder(req, req.body?.orderNumber);
    if (order.status !== "pending_payment") throw new OrderError("This order isn't waiting for payment");
    res.json({ number: order.number, payment: paymentDetails(order, req.customer) });
  })
);

// DEVELOPMENT ONLY: the pretend payment page posts here.
checkoutRouter.post(
  "/checkout/fake-pay",
  requireCustomer,
  handle(async (req, res) => {
    if (!fakePaymentsEnabled()) return res.status(404).json({ error: "Not found" });
    const order = await ownOrder(req, req.body?.orderNumber);
    if (req.body?.outcome !== "success") {
      await addEvent(order, "payment_failed", "Test payment failed", { visible: false });
      return res.json({ failed: true });
    }
    res.json({ razorpay_order_id: order.gatewayOrderId, ...(({ paymentId, signature }) => ({ razorpay_payment_id: paymentId, razorpay_signature: signature }))(fakePaymentProof(order.gatewayOrderId)) });
  })
);

// ---- My orders --------------------------------------------------------------------------

const STATUS_LABEL = {
  pending_payment: "Awaiting payment",
  placed: "Order placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};

function returnWindowEnds(order, settings) {
  if (!order.deliveredAt || !settings.returnWindowDays) return null;
  return new Date(order.deliveredAt.getTime() + settings.returnWindowDays * 24 * 60 * 60 * 1000);
}

async function orderJson(order, { full = false } = {}) {
  const settings = await getSettings();
  const items = await OrderItem.findAll({ where: { orderId: order.id }, order: [["id", "ASC"]] });
  const base = {
    number: order.number,
    status: order.status,
    statusLabel: STATUS_LABEL[order.status],
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    currency: order.currency,
    total: order.total,
    placedAt: order.placedAt || order.createdAt,
    itemCount: items.reduce((n, i) => n + i.quantity, 0),
    firstItem: items[0] ? { name: items[0].name, productId: items[0].productId } : null,
  };
  if (!full) return base;
  const [events, returns] = await Promise.all([
    OrderEvent.findAll({ where: { orderId: order.id, visibleToCustomer: true }, order: [["createdAt", "ASC"], ["id", "ASC"]] }),
    ReturnRequest.findAll({ where: { orderId: order.id }, order: [["createdAt", "DESC"]] }),
  ]);
  const windowEnds = returnWindowEnds(order, settings);
  const openReturn = returns.some((r) => ["requested", "approved", "received"].includes(r.status));
  return {
    ...base,
    items: items.map((i) => ({ id: i.id, productId: i.productId, sku: i.sku, name: i.name, colorway: i.colorway, size: i.size, unitPrice: i.unitPrice, quantity: i.quantity, lineTotal: i.lineTotal, discount: i.discount, returnedQuantity: i.returnedQuantity })),
    subtotal: order.subtotal,
    discount: order.discount,
    discountLabel: order.discountLabel,
    shippingFee: order.shippingFee,
    taxTotal: order.taxTotal,
    gstRate: order.gstRate,
    isExport: (order.shipTo?.country || "IN") !== "IN",
    dutiesNote: (order.shipTo?.country || "IN") !== "IN" ? DUTIES_NOTE : null,
    refundedAmount: order.refundedAmount,
    shipTo: order.shipTo,
    courier: order.courier,
    awb: order.awb,
    trackingUrl: order.trackingUrl,
    expectedDelivery: order.expectedDelivery,
    invoiceAvailable: !!order.invoiceNumber && order.status !== "pending_payment",
    events: events.map((e) => ({ type: e.type, message: e.message, at: e.createdAt })),
    returns: returns.map((r) => ({ id: r.id, status: r.status, reason: r.reason, refundAmount: r.refundAmount, createdAt: r.createdAt })),
    canCancel: ["pending_payment", "placed", "confirmed"].includes(order.status),
    canPay: order.status === "pending_payment",
    canReturn: order.status === "delivered" && !openReturn && windowEnds && windowEnds > new Date(),
    returnWindowEnds: windowEnds,
  };
}

checkoutRouter.get(
  "/account/orders",
  requireCustomer,
  handle(async (req, res) => {
    const orders = await Order.findAll({ where: { customerId: req.customer.id }, order: [["createdAt", "DESC"]], limit: 100 });
    res.json(await Promise.all(orders.map((o) => orderJson(o))));
  })
);

checkoutRouter.get(
  "/account/orders/:number",
  requireCustomer,
  handle(async (req, res) => {
    res.json(await orderJson(await ownOrder(req, req.params.number), { full: true }));
  })
);

checkoutRouter.post(
  "/account/orders/:number/cancel",
  requireCustomer,
  handle(async (req, res) => {
    const order = await ownOrder(req, req.params.number);
    // Customers can cancel until the order is packed; after that, contact us.
    if (!["pending_payment", "placed", "confirmed"].includes(order.status)) {
      throw new OrderError("This order is already being prepared — please contact us to cancel it");
    }
    await cancelOrder(order, { reason: cleanString(req.body?.reason, 300), by: "customer" });
    res.json(await orderJson(order, { full: true }));
  })
);

checkoutRouter.post(
  "/account/orders/:number/return",
  requireCustomer,
  handle(async (req, res) => {
    const order = await ownOrder(req, req.params.number);
    const info = await orderJson(order, { full: true });
    if (!info.canReturn) throw new OrderError("This order can't be returned — the return window may have ended");
    const reason = RETURN_REASONS.includes(req.body?.reason) ? req.body.reason : null;
    if (!reason) throw new OrderError("Choose a reason for the return");
    const items = await OrderItem.findAll({ where: { orderId: order.id } });
    const wanted = (Array.isArray(req.body?.items) ? req.body.items : [])
      .map((w) => {
        const item = items.find((i) => i.id === Number(w.orderItemId));
        const q = Math.floor(Number(w.quantity));
        return item && q > 0 ? { orderItemId: item.id, quantity: Math.min(q, item.quantity - item.returnedQuantity) } : null;
      })
      .filter((w) => w && w.quantity > 0);
    if (!wanted.length) throw new OrderError("Choose the item(s) to return");
    await ReturnRequest.create({ orderId: order.id, customerId: req.customer.id, status: "requested", reason, details: cleanString(req.body?.details, 1000), items: wanted });
    await addEvent(order, "return_requested", "Return requested — we'll review it within 2 business days");
    res.status(201).json(await orderJson(order, { full: true }));
  })
);

checkoutRouter.get(
  "/account/orders/:number/invoice.pdf",
  requireCustomer,
  handle(async (req, res) => {
    const order = await ownOrder(req, req.params.number);
    if (!order.invoiceNumber || order.status === "pending_payment") throw new OrderError("The invoice isn't available yet", 404);
    const pdf = await invoicePdf(order);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="DIVELORA-invoice-${order.number}.pdf"`);
    res.send(pdf);
  })
);

// ---- Webhooks (raw body; see app.js) -----------------------------------------------------

checkoutRouter.post(
  "/webhooks/razorpay",
  asyncHandler(async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
    if (!verifyWebhookSignature(raw, req.get("x-razorpay-signature"))) return res.status(400).json({ error: "Invalid signature" });
    let event;
    try {
      event = JSON.parse(raw.toString("utf8"));
    } catch {
      return res.status(400).json({ error: "Invalid JSON" });
    }
    const payment = event?.payload?.payment?.entity;
    if (payment?.order_id) {
      const order = await Order.findOne({ where: { gatewayOrderId: payment.order_id } });
      if (order) {
        if (event.event === "payment.captured" || event.event === "order.paid") await markPaid(order, { paymentId: payment.id, via: "webhook" });
        if (event.event === "payment.failed") await addEvent(order, "payment_failed", `Payment attempt failed: ${payment.error_description || "unknown reason"}`, { visible: false });
      }
    }
    res.json({ ok: true });
  })
);

checkoutRouter.post(
  "/webhooks/shiprocket",
  asyncHandler(async (req, res) => {
    if (!env.shiprocket.webhookToken || req.get("x-api-key") !== env.shiprocket.webhookToken) return res.status(401).json({ error: "Unauthorized" });
    let body = req.body;
    if (Buffer.isBuffer(body)) {
      try {
        body = JSON.parse(body.toString("utf8"));
      } catch {
        return res.status(400).json({ error: "Invalid JSON" });
      }
    }
    await applyTrackingUpdate(body);
    res.json({ ok: true });
  })
);
