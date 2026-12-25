import { Order, OrderItem } from "../models/index.js";
import { getSettings } from "./settings.js";
import { addEvent, emailCustomer, OrderError } from "./orders.js";
import { shiprocketConfigured, createShipment, assignAwb, requestPickup, getLabelUrl, trackingUrlFor } from "./gateways/shiprocket.js";

const SHIPPABLE = ["placed", "confirmed", "packed"];

function parcelFrom(settings) {
  return {
    weightKg: Number(settings.parcelWeightKg || 1),
    lengthCm: Number(settings.parcelLengthCm || 40),
    breadthCm: Number(settings.parcelBreadthCm || 30),
    heightCm: Number(settings.parcelHeightCm || 20),
  };
}

async function markShipped(order, { courier, awb, trackingUrl, staffId, via }) {
  order.status = "shipped";
  order.courier = courier;
  order.awb = awb;
  order.trackingUrl = trackingUrl || null;
  order.shippedAt = new Date();
  await order.save();
  await addEvent(order, "shipped", `Shipped with ${courier}${awb ? ` — tracking number ${awb}` : ""}`, { staffId, meta: { via } });
  emailCustomer(order, {
    subject: `Your order ${order.number} is on its way`,
    heading: "Your order has shipped",
    intro: `It's travelling with ${courier}${awb ? ` (tracking number ${awb})` : ""}.${order.expectedDelivery ? ` Expected by ${new Date(order.expectedDelivery).toDateString()}.` : ""}`,
    ctaLabel: "Track your order",
  }).catch(() => {});
}

// Books the shipment in Shiprocket, gets an AWB and asks for a pickup.
export async function shipWithShiprocket(order, { staffId }) {
  if (!shiprocketConfigured()) throw new OrderError("Shiprocket isn't connected — add SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD, or enter the courier details manually");
  if (!SHIPPABLE.includes(order.status)) throw new OrderError("Only placed, confirmed or packed orders can be shipped");
  if ((order.shipTo?.country || "IN") !== "IN") throw new OrderError("Shiprocket is for deliveries within India — ship this international order manually (courier, AWB and tracking link)");
  const settings = await getSettings();
  const items = await OrderItem.findAll({ where: { orderId: order.id } });

  if (!order.shiprocketShipmentId) {
    const created = await createShipment(order, items, parcelFrom(settings));
    order.shiprocketOrderId = created.shiprocketOrderId;
    order.shiprocketShipmentId = created.shipmentId;
    await order.save();
    await addEvent(order, "shipment_created", `Shipment created in Shiprocket (#${created.shiprocketOrderId})`, { staffId, visible: false });
  }
  const { awb, courier } = await assignAwb(order.shiprocketShipmentId);
  await requestPickup(order.shiprocketShipmentId).catch((err) => addEvent(order, "pickup_failed", `Pickup request failed: ${err.message}`, { staffId, visible: false }));
  await markShipped(order, { courier, awb, trackingUrl: trackingUrlFor(awb), staffId, via: "shiprocket" });
  return order;
}

export async function shipManually(order, { courier, awb, trackingUrl, staffId }) {
  if (!SHIPPABLE.includes(order.status)) throw new OrderError("Only placed, confirmed or packed orders can be shipped");
  if (!courier) throw new OrderError("Enter the courier name");
  if (trackingUrl && !/^https:\/\/[^\s]+$/i.test(trackingUrl)) throw new OrderError("Tracking link must start with https://");
  await markShipped(order, { courier, awb, trackingUrl, staffId, via: "manual" });
  return order;
}

export async function shippingLabel(order) {
  if (!order.shiprocketShipmentId || !shiprocketConfigured()) throw new OrderError("No Shiprocket shipment for this order");
  return getLabelUrl(order.shiprocketShipmentId);
}

export async function markDelivered(order, { staffId, via = "staff" } = {}) {
  if (order.status !== "shipped") throw new OrderError("Only shipped orders can be marked delivered");
  order.status = "delivered";
  order.deliveredAt = new Date();
  if (order.paymentMethod === "cod" && order.paymentStatus === "cod_pending") order.paymentStatus = "cod_collected";
  await order.save();
  await addEvent(order, "delivered", "Delivered", { staffId, meta: { via } });
  emailCustomer(order, {
    subject: `Delivered — ${order.number}`,
    heading: "Your order has been delivered",
    intro: "We hope you love it. If anything isn't right, you can request a return from your order page.",
  }).catch(() => {});
  return order;
}

// Shiprocket tracking webhook: { awb, current_status, ... }.
export async function applyTrackingUpdate(payload) {
  const awb = String(payload?.awb || payload?.awb_code || "");
  if (!awb) return;
  const order = await Order.findOne({ where: { awb } });
  if (!order) return;
  const status = String(payload.current_status || payload.shipment_status || "").toUpperCase();
  if (status === "DELIVERED" && order.status === "shipped") {
    await markDelivered(order, { via: "shiprocket" });
  } else if (status) {
    await addEvent(order, "tracking", `Courier update: ${status.toLowerCase().replace(/_/g, " ")}`, { meta: { awb, status } });
  }
}
