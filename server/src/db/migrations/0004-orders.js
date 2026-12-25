// Phase 4: orders, line items, status timeline, returns, and number counters
// (order and GST invoice numbers must be sequential without gaps).
import { DataTypes } from "sequelize";
import { tableExists } from "../migrationHelpers.js";

const id = { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true };
const timestamps = {
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false },
};
const money = (allowNull = false) => ({ type: DataTypes.DECIMAL(12, 2), allowNull, defaultValue: allowNull ? null : 0 });

async function create(qi, name, columns, indexes = []) {
  if (await tableExists(qi, name)) return;
  await qi.createTable(name, { ...columns, ...timestamps });
  for (const ix of indexes) await qi.addIndex(name, ix.fields, { unique: !!ix.unique, name: `${name}_${ix.fields.join("_")}` });
}

export async function up({ context: qi }) {
  await create(
    qi,
    "Divalora_orders",
    {
      id,
      number: { type: DataTypes.STRING(20), allowNull: false },
      customer_id: { type: DataTypes.INTEGER, allowNull: false },
      contact_id: { type: DataTypes.INTEGER },
      // pending_payment → placed → confirmed → packed → shipped → delivered; or cancelled / returned
      status: { type: DataTypes.STRING(24), allowNull: false },
      payment_method: { type: DataTypes.STRING(12), allowNull: false }, // razorpay | cod
      // pending | paid | failed | cod_pending | cod_collected | refunded | partially_refunded
      payment_status: { type: DataTypes.STRING(24), allowNull: false },
      currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: "INR" },
      subtotal: money(),
      shipping_fee: money(),
      discount: money(),
      total: money(),
      tax_total: money(), // GST included in total
      refunded_amount: money(),
      gst_rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
      // Snapshots so the order never changes when the address book or settings do.
      ship_to: { type: DataTypes.JSON, allowNull: false },
      contact_email: { type: DataTypes.STRING(160) },
      contact_phone: { type: DataTypes.STRING(20) },
      customer_note: { type: DataTypes.STRING(1000) },
      // Payment gateway references
      gateway_order_id: { type: DataTypes.STRING(64) },
      gateway_payment_id: { type: DataTypes.STRING(64) },
      // Shipping
      courier: { type: DataTypes.STRING(80) },
      awb: { type: DataTypes.STRING(64) },
      tracking_url: { type: DataTypes.STRING(300) },
      shiprocket_order_id: { type: DataTypes.STRING(32) },
      shiprocket_shipment_id: { type: DataTypes.STRING(32) },
      expected_delivery: { type: DataTypes.DATEONLY },
      // Invoice
      invoice_number: { type: DataTypes.STRING(24) },
      invoice_date: { type: DataTypes.DATE },
      // Online orders not paid in time release their stock.
      expires_at: { type: DataTypes.DATE },
      placed_at: { type: DataTypes.DATE },
      shipped_at: { type: DataTypes.DATE },
      delivered_at: { type: DataTypes.DATE },
      cancelled_at: { type: DataTypes.DATE },
      cancel_reason: { type: DataTypes.STRING(300) },
    },
    [
      { fields: ["number"], unique: true },
      { fields: ["invoice_number"], unique: true },
      { fields: ["customer_id", "created_at"] },
      { fields: ["status", "created_at"] },
      { fields: ["gateway_order_id"] },
      { fields: ["awb"] },
    ]
  );

  await create(
    qi,
    "Divalora_order_items",
    {
      id,
      order_id: { type: DataTypes.INTEGER, allowNull: false },
      product_id: { type: DataTypes.INTEGER },
      variant_id: { type: DataTypes.INTEGER },
      sku: { type: DataTypes.STRING(48), allowNull: false },
      name: { type: DataTypes.STRING(160), allowNull: false },
      colorway: { type: DataTypes.STRING(80) },
      size: { type: DataTypes.STRING(40) },
      hsn: { type: DataTypes.STRING(8) },
      unit_price: money(),
      quantity: { type: DataTypes.INTEGER, allowNull: false },
      line_total: money(),
      tax_amount: money(),
      // Whether stock was taken for this line (so cancellation can put it back exactly).
      stock_reserved: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      returned_quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    [{ fields: ["order_id"] }]
  );

  await create(
    qi,
    "Divalora_order_events",
    {
      id,
      order_id: { type: DataTypes.INTEGER, allowNull: false },
      type: { type: DataTypes.STRING(32), allowNull: false },
      message: { type: DataTypes.STRING(500), allowNull: false },
      // Shown to the customer on their order page?
      visible_to_customer: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      staff_id: { type: DataTypes.INTEGER },
      meta: { type: DataTypes.JSON },
    },
    [{ fields: ["order_id", "created_at"] }]
  );

  await create(
    qi,
    "Divalora_returns",
    {
      id,
      order_id: { type: DataTypes.INTEGER, allowNull: false },
      customer_id: { type: DataTypes.INTEGER, allowNull: false },
      // requested → approved → received → refunded; or rejected
      status: { type: DataTypes.STRING(16), allowNull: false },
      reason: { type: DataTypes.STRING(40), allowNull: false },
      details: { type: DataTypes.STRING(1000) },
      items: { type: DataTypes.JSON, allowNull: false }, // [{ orderItemId, quantity }]
      refund_amount: money(true),
      staff_note: { type: DataTypes.STRING(500) },
      resolved_at: { type: DataTypes.DATE },
    },
    [{ fields: ["order_id"] }, { fields: ["status", "created_at"] }]
  );

  await create(qi, "Divalora_counters", {
    name: { type: DataTypes.STRING(40), primaryKey: true },
    value: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  });
}

export async function down({ context: qi }) {
  for (const t of ["Divalora_counters", "Divalora_returns", "Divalora_order_events", "Divalora_order_items", "Divalora_orders"]) await qi.dropTable(t);
}
