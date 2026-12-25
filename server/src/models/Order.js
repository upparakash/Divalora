import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// A fresh object per column: Sequelize writes into attribute definitions, so
// sharing one object between columns makes them map to the same field.
const money = (field) => ({ type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0, ...(field ? { field } : {}) });

export const ORDER_STATUSES = ["pending_payment", "placed", "confirmed", "packed", "shipped", "delivered", "cancelled", "returned"];

export const Order = sequelize.define(
  "Order",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    number: { type: DataTypes.STRING(20), allowNull: false, unique: true },
    customerId: { type: DataTypes.INTEGER, allowNull: false, field: "customer_id" },
    contactId: { type: DataTypes.INTEGER, field: "contact_id" },
    status: { type: DataTypes.STRING(24), allowNull: false },
    paymentMethod: { type: DataTypes.STRING(12), allowNull: false, field: "payment_method" },
    paymentStatus: { type: DataTypes.STRING(24), allowNull: false, field: "payment_status" },
    currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: "INR" },
    // INR per one unit of `currency` when the order was placed (1 for INR) — for INR reporting.
    fxRate: { type: DataTypes.DECIMAL(14, 6), allowNull: false, defaultValue: 1, field: "fx_rate" },
    subtotal: money(),
    shippingFee: money("shipping_fee"),
    discount: money(),
    total: money(),
    taxTotal: money("tax_total"),
    refundedAmount: money("refunded_amount"),
    gstRate: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0, field: "gst_rate" },
    shipTo: { type: DataTypes.JSON, allowNull: false, field: "ship_to" },
    contactEmail: { type: DataTypes.STRING(160), field: "contact_email" },
    contactPhone: { type: DataTypes.STRING(20), field: "contact_phone" },
    customerNote: { type: DataTypes.STRING(1000), field: "customer_note" },
    gatewayOrderId: { type: DataTypes.STRING(64), field: "gateway_order_id" },
    gatewayPaymentId: { type: DataTypes.STRING(64), field: "gateway_payment_id" },
    courier: { type: DataTypes.STRING(80) },
    awb: { type: DataTypes.STRING(64) },
    trackingUrl: { type: DataTypes.STRING(300), field: "tracking_url" },
    shiprocketOrderId: { type: DataTypes.STRING(32), field: "shiprocket_order_id" },
    shiprocketShipmentId: { type: DataTypes.STRING(32), field: "shiprocket_shipment_id" },
    expectedDelivery: { type: DataTypes.DATEONLY, field: "expected_delivery" },
    invoiceNumber: { type: DataTypes.STRING(24), unique: true, field: "invoice_number" },
    invoiceDate: { type: DataTypes.DATE, field: "invoice_date" },
    expiresAt: { type: DataTypes.DATE, field: "expires_at" },
    placedAt: { type: DataTypes.DATE, field: "placed_at" },
    shippedAt: { type: DataTypes.DATE, field: "shipped_at" },
    deliveredAt: { type: DataTypes.DATE, field: "delivered_at" },
    cancelledAt: { type: DataTypes.DATE, field: "cancelled_at" },
    cancelReason: { type: DataTypes.STRING(300), field: "cancel_reason" },
    couponCode: { type: DataTypes.STRING(32), field: "coupon_code" },
    discountLabel: { type: DataTypes.STRING(80), field: "discount_label" },
  },
  { tableName: "Divalora_orders", underscored: true }
);

export const OrderItem = sequelize.define(
  "OrderItem",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    orderId: { type: DataTypes.INTEGER, allowNull: false, field: "order_id" },
    productId: { type: DataTypes.INTEGER, field: "product_id" },
    variantId: { type: DataTypes.INTEGER, field: "variant_id" },
    sku: { type: DataTypes.STRING(48), allowNull: false },
    name: { type: DataTypes.STRING(160), allowNull: false },
    colorway: { type: DataTypes.STRING(80) },
    size: { type: DataTypes.STRING(40) },
    hsn: { type: DataTypes.STRING(8) },
    unitPrice: money("unit_price"),
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    lineTotal: money("line_total"),
    // This line's share of the order discount; GST is on lineTotal − discount.
    discount: money(),
    taxAmount: money("tax_amount"),
    stockReserved: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "stock_reserved" },
    returnedQuantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: "returned_quantity" },
  },
  { tableName: "Divalora_order_items", underscored: true }
);

export const OrderEvent = sequelize.define(
  "OrderEvent",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    orderId: { type: DataTypes.INTEGER, allowNull: false, field: "order_id" },
    type: { type: DataTypes.STRING(32), allowNull: false },
    message: { type: DataTypes.STRING(500), allowNull: false },
    visibleToCustomer: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "visible_to_customer" },
    staffId: { type: DataTypes.INTEGER, field: "staff_id" },
    meta: { type: DataTypes.JSON },
  },
  { tableName: "Divalora_order_events", underscored: true }
);

export const RETURN_REASONS = ["changed_mind", "damaged", "wrong_item", "not_as_described", "quality", "other"];

export const ReturnRequest = sequelize.define(
  "ReturnRequest",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    orderId: { type: DataTypes.INTEGER, allowNull: false, field: "order_id" },
    customerId: { type: DataTypes.INTEGER, allowNull: false, field: "customer_id" },
    status: { type: DataTypes.STRING(16), allowNull: false },
    reason: { type: DataTypes.STRING(40), allowNull: false },
    details: { type: DataTypes.STRING(1000) },
    items: { type: DataTypes.JSON, allowNull: false },
    refundAmount: { type: DataTypes.DECIMAL(12, 2), field: "refund_amount" },
    staffNote: { type: DataTypes.STRING(500), field: "staff_note" },
    resolvedAt: { type: DataTypes.DATE, field: "resolved_at" },
  },
  { tableName: "Divalora_returns", underscored: true }
);

export const Counter = sequelize.define(
  "Counter",
  {
    name: { type: DataTypes.STRING(40), primaryKey: true },
    value: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  },
  { tableName: "Divalora_counters", underscored: true }
);
