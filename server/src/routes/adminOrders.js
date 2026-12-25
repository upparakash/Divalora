import { Router } from "express";
import { Op, fn, col, literal } from "sequelize";
import { sequelize } from "../db/sequelize.js";
import { Order, OrderItem, OrderEvent, ReturnRequest, Staff, Customer, ProductVariant } from "../models/index.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { cleanString } from "../utils/phone.js";
import { requireRole } from "../middleware/requireAdminAuth.js";
import { addEvent, cancelOrder, refundOrder, OrderError } from "../services/orders.js";
import { shipWithShiprocket, shipManually, markDelivered, shippingLabel } from "../services/shipping.js";
import { invoicePdf } from "../services/invoice.js";
import { shiprocketConfigured } from "../services/gateways/shiprocket.js";
import { razorpayConfigured } from "../services/gateways/razorpay.js";
import { istDayBounds } from "../utils/time.js";
import { LOW_STOCK } from "../models/ProductVariant.js";

// Protected by requireAdminAuth where mounted. Viewing is open to every
// role; changing orders and money needs owner/manager.
export const adminOrdersRouter = Router();
const manage = requireRole("owner", "manager");

function handle(fn) {
  return asyncHandler(async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof OrderError) return res.status(err.status).json({ error: err.message });
      if (/^(Shiprocket|Razorpay)/.test(err.message)) return res.status(502).json({ error: err.message });
      throw err;
    }
  });
}

async function findOrder(number) {
  const order = await Order.findOne({ where: { number: String(number) } });
  if (!order) throw new OrderError("Order not found", 404);
  return order;
}

// ---- List & detail ---------------------------------------------------------------------

const VIEWS = {
  to_ship: { status: { [Op.in]: ["placed", "confirmed", "packed"] } },
  shipped: { status: "shipped" },
  delivered: { status: "delivered" },
  awaiting_payment: { status: "pending_payment" },
  cancelled: { status: "cancelled" },
  all: {},
};

adminOrdersRouter.get(
  "/admin/orders",
  handle(async (req, res) => {
    const where = { ...(VIEWS[req.query.view] || {}) };
    if (req.query.view === undefined || req.query.view === "active") where.status = { [Op.ne]: "pending_payment" };
    if (req.query.payment) where.paymentMethod = req.query.payment;
    const q = String(req.query.q || "").trim().slice(0, 80);
    if (q) {
      const like = { [Op.like]: `%${q}%` };
      where[Op.or] = [{ number: like }, { contactEmail: like }, { contactPhone: like }, { awb: like }, literal(`JSON_UNQUOTE(JSON_EXTRACT(ship_to, '$.fullName')) LIKE ${sequelize.escape(`%${q}%`)}`)];
    }
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const { rows, count } = await Order.findAndCountAll({ where, order: [["createdAt", "DESC"]], limit: 50, offset: (page - 1) * 50 });
    const counts = Object.fromEntries(
      (await Order.findAll({ attributes: ["status", [fn("COUNT", col("id")), "n"]], group: ["status"], raw: true })).map((r) => [r.status, Number(r.n)])
    );
    res.json({
      items: rows.map((o) => ({
        number: o.number,
        status: o.status,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        currency: o.currency,
        fxRate: o.fxRate,
        total: o.total,
        name: o.shipTo.fullName,
        city: o.shipTo.city,
        country: o.shipTo.country || "IN",
        createdAt: o.createdAt,
        placedAt: o.placedAt,
        awb: o.awb,
      })),
      total: count,
      page,
      counts: {
        to_ship: (counts.placed || 0) + (counts.confirmed || 0) + (counts.packed || 0),
        shipped: counts.shipped || 0,
        awaiting_payment: counts.pending_payment || 0,
      },
    });
  })
);

adminOrdersRouter.get(
  "/admin/orders/:number",
  handle(async (req, res) => {
    const order = await findOrder(req.params.number);
    const [items, events, returns, customer] = await Promise.all([
      OrderItem.findAll({ where: { orderId: order.id }, order: [["id", "ASC"]] }),
      OrderEvent.findAll({ where: { orderId: order.id }, include: [{ model: Staff, as: "staff", attributes: ["id", "name"] }], order: [["createdAt", "ASC"], ["id", "ASC"]] }),
      ReturnRequest.findAll({ where: { orderId: order.id }, order: [["createdAt", "DESC"]] }),
      Customer.findByPk(order.customerId, { attributes: ["id", "name", "email", "phone", "contactId"] }),
    ]);
    res.json({
      order,
      items,
      events,
      returns,
      customer,
      integrations: { shiprocket: shiprocketConfigured(), razorpay: razorpayConfigured() },
    });
  })
);

// ---- Actions ---------------------------------------------------------------------------------

const STEP = {
  confirm: { from: ["placed"], to: "confirmed", message: "Order confirmed" },
  pack: { from: ["placed", "confirmed"], to: "packed", message: "Packed and ready to ship" },
};

adminOrdersRouter.post(
  "/admin/orders/:number/:action(confirm|pack)",
  manage,
  handle(async (req, res) => {
    const order = await findOrder(req.params.number);
    const step = STEP[req.params.action];
    if (!step.from.includes(order.status)) throw new OrderError(`Can't ${req.params.action} an order that is ${order.status.replace("_", " ")}`);
    order.status = step.to;
    await order.save();
    await addEvent(order, step.to, step.message, { staffId: req.staff.id });
    res.json({ ok: true });
  })
);

adminOrdersRouter.post(
  "/admin/orders/:number/ship",
  manage,
  handle(async (req, res) => {
    const order = await findOrder(req.params.number);
    if (req.body?.method === "shiprocket") await shipWithShiprocket(order, { staffId: req.staff.id });
    else
      await shipManually(order, {
        courier: cleanString(req.body?.courier, 80),
        awb: cleanString(req.body?.awb, 64),
        trackingUrl: cleanString(req.body?.trackingUrl, 300),
        staffId: req.staff.id,
      });
    res.json({ ok: true });
  })
);

adminOrdersRouter.post(
  "/admin/orders/:number/deliver",
  manage,
  handle(async (req, res) => {
    await markDelivered(await findOrder(req.params.number), { staffId: req.staff.id });
    res.json({ ok: true });
  })
);

adminOrdersRouter.post(
  "/admin/orders/:number/cancel",
  manage,
  handle(async (req, res) => {
    const reason = cleanString(req.body?.reason, 300);
    if (!reason) throw new OrderError("Give a reason (the customer sees it)");
    await cancelOrder(await findOrder(req.params.number), { reason, by: "staff", staffId: req.staff.id });
    res.json({ ok: true });
  })
);

adminOrdersRouter.post(
  "/admin/orders/:number/refund",
  manage,
  handle(async (req, res) => {
    const order = await findOrder(req.params.number);
    if (!["paid", "partially_refunded", "cod_collected"].includes(order.paymentStatus)) throw new OrderError("This order hasn't been paid");
    const amount = Number(req.body?.amount);
    if (!(amount > 0)) throw new OrderError("Enter the amount to refund");
    const r = await refundOrder(order, { amount, reason: cleanString(req.body?.reason, 200), by: "staff", staffId: req.staff.id });
    res.json({ ok: true, ...r });
  })
);

adminOrdersRouter.post(
  "/admin/orders/:number/note",
  handle(async (req, res) => {
    const text = cleanString(req.body?.text, 500);
    if (!text) throw new OrderError("Write a note");
    await addEvent(await findOrder(req.params.number), "note", text, { staffId: req.staff.id, visible: false });
    res.json({ ok: true });
  })
);

adminOrdersRouter.get(
  "/admin/orders/:number/invoice.pdf",
  handle(async (req, res) => {
    const order = await findOrder(req.params.number);
    if (!order.invoiceNumber) throw new OrderError("No invoice yet — the order hasn't been placed", 404);
    const pdf = await invoicePdf(order);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="invoice-${order.number}.pdf"`);
    res.send(pdf);
  })
);

adminOrdersRouter.get(
  "/admin/orders/:number/label",
  manage,
  handle(async (req, res) => {
    const url = await shippingLabel(await findOrder(req.params.number));
    if (!url) throw new OrderError("Shiprocket didn't return a label yet — try again in a minute", 502);
    res.json({ url });
  })
);

// ---- Returns -----------------------------------------------------------------------------------

adminOrdersRouter.get(
  "/admin/returns",
  handle(async (req, res) => {
    const status = ["requested", "approved", "received", "refunded", "rejected"].includes(req.query.status) ? req.query.status : null;
    const rows = await ReturnRequest.findAll({
      where: status ? { status } : { status: { [Op.in]: ["requested", "approved", "received"] } },
      include: [{ model: Order, as: "order", attributes: ["number", "total", "currency", "shipTo", "paymentMethod"] }],
      order: [["createdAt", "ASC"]],
      limit: 200,
    });
    res.json(rows);
  })
);

adminOrdersRouter.post(
  "/admin/returns/:id/:action(approve|reject|receive|refund)",
  manage,
  handle(async (req, res) => {
    const ret = await ReturnRequest.findByPk(req.params.id);
    if (!ret) throw new OrderError("Return not found", 404);
    const order = await Order.findByPk(ret.orderId);
    const note = cleanString(req.body?.note, 500);
    const a = req.params.action;
    const need = { approve: ["requested"], reject: ["requested", "approved"], receive: ["approved"], refund: ["received"] }[a];
    if (!need.includes(ret.status)) throw new OrderError(`This return is ${ret.status}; it can't be ${a}d now`);

    if (a === "approve") {
      ret.status = "approved";
      await addEvent(order, "return_approved", "Return approved — we'll arrange the pickup", { staffId: req.staff.id });
    } else if (a === "reject") {
      if (!note) throw new OrderError("Give a reason (the customer sees it)");
      ret.status = "rejected";
      ret.resolvedAt = new Date();
      await addEvent(order, "return_rejected", `Return not accepted — ${note}`, { staffId: req.staff.id });
    } else if (a === "receive") {
      // Returned items go back into stock unless staff say they're not resellable.
      const restock = req.body?.restock !== false;
      await sequelize.transaction(async (transaction) => {
        for (const r of ret.items) {
          const item = await OrderItem.findByPk(r.orderItemId, { transaction });
          if (!item) continue;
          item.returnedQuantity = Math.min(item.quantity, item.returnedQuantity + r.quantity);
          await item.save({ transaction });
          if (restock && item.variantId) {
            const v = await ProductVariant.findByPk(item.variantId, { transaction });
            if (v && v.stock !== null) await v.increment("stock", { by: r.quantity, transaction });
          }
        }
      });
      ret.status = "received";
      await addEvent(order, "return_received", `Returned item(s) received${restock ? "" : " (not restocked)"}`, { staffId: req.staff.id, visible: true });
    } else if (a === "refund") {
      const items = await OrderItem.findAll({ where: { orderId: order.id } });
      // What the customer actually paid per unit (after any order discount).
      const paidPerUnit = (i) => (i ? (Number(i.lineTotal) - Number(i.discount || 0)) / i.quantity : 0);
      const suggested = Math.round(ret.items.reduce((s, r) => s + paidPerUnit(items.find((i) => i.id === r.orderItemId)) * r.quantity, 0) * 100) / 100;
      const amount = req.body?.amount !== undefined ? Number(req.body.amount) : suggested;
      const r = await refundOrder(order, { amount, reason: "Return", by: "staff", staffId: req.staff.id });
      ret.status = "refunded";
      ret.refundAmount = r.amount;
      ret.resolvedAt = new Date();
      const allReturned = items.every((i) => i.returnedQuantity >= i.quantity);
      if (allReturned) {
        order.status = "returned";
        await order.save();
      }
    }
    if (note) ret.staffNote = note;
    await ret.save();
    res.json(ret);
  })
);

// ---- Sales overview (dashboard) -----------------------------------------------------------------

adminOrdersRouter.get(
  "/admin/sales/summary",
  handle(async (req, res) => {
    const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    const { start } = istDayBounds();
    const since = new Date(start.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
    const sold = { status: { [Op.notIn]: ["pending_payment", "cancelled"] } };
    const sum = async (from) => {
      const [r] = await Order.findAll({
        // In INR, at the rate stored on each order.
        attributes: [
          [fn("COUNT", col("id")), "orders"],
          [fn("COALESCE", fn("SUM", literal("total * fx_rate")), 0), "revenue"],
          [fn("COALESCE", fn("SUM", literal("refunded_amount * fx_rate")), 0), "refunded"],
        ],
        where: { ...sold, placedAt: { [Op.gte]: from } },
        raw: true,
      });
      return { orders: Number(r.orders), revenue: Number(r.revenue) - Number(r.refunded) };
    };
    const [today, period, toShip, returnsOpen, lowStock, soldOut] = await Promise.all([
      sum(start),
      sum(since),
      Order.count({ where: { status: { [Op.in]: ["placed", "confirmed", "packed"] } } }),
      ReturnRequest.count({ where: { status: { [Op.in]: ["requested", "approved", "received"] } } }),
      ProductVariant.count({ where: { isActive: true, stock: { [Op.between]: [1, LOW_STOCK] } } }),
      ProductVariant.count({ where: { isActive: true, stock: { [Op.lte]: 0 } } }),
    ]);
    res.json({
      days,
      today,
      period: { ...period, averageOrder: period.orders ? Math.round(period.revenue / period.orders) : 0 },
      toShip,
      returnsOpen,
      lowStock,
      soldOut,
    });
  })
);
