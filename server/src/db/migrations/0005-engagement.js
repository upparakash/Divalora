// Engagement & offers: sale prices and stickers, ratings and reviews, likes,
// coupons (incl. per-customer scratch-card codes), order discounts, the
// shopping assistant's chat history, and an approximate-location log that
// feeds the admin world map.
import { DataTypes } from "sequelize";
import { tableExists, addColumnIfMissing } from "../migrationHelpers.js";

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
  // Products: "was" price for sale stickers, a free-text sticker, and the
  // published-review summary (kept on the product so lists don't recount).
  await addColumnIfMissing(qi, "Divalora_products", "compare_at_price", { type: DataTypes.DECIMAL(10, 2) });
  await addColumnIfMissing(qi, "Divalora_products", "badge", { type: DataTypes.STRING(24) });
  await addColumnIfMissing(qi, "Divalora_products", "rating_avg", { type: DataTypes.DECIMAL(3, 2), allowNull: false, defaultValue: 0 });
  await addColumnIfMissing(qi, "Divalora_products", "rating_count", { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 });
  await addColumnIfMissing(qi, "Divalora_products", "like_count", { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 });

  await create(
    qi,
    "Divalora_reviews",
    {
      id,
      product_id: { type: DataTypes.INTEGER, allowNull: false },
      customer_id: { type: DataTypes.INTEGER, allowNull: false },
      rating: { type: DataTypes.TINYINT, allowNull: false },
      title: { type: DataTypes.STRING(120) },
      body: { type: DataTypes.TEXT, allowNull: false },
      author_name: { type: DataTypes.STRING(80), allowNull: false },
      // pending → published | rejected
      status: { type: DataTypes.STRING(12), allowNull: false, defaultValue: "pending" },
      verified_buyer: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      staff_note: { type: DataTypes.STRING(300) },
      published_at: { type: DataTypes.DATE },
    },
    [{ fields: ["product_id", "customer_id"], unique: true }, { fields: ["product_id", "status", "published_at"] }, { fields: ["status", "created_at"] }]
  );

  await create(
    qi,
    "Divalora_product_likes",
    {
      id,
      product_id: { type: DataTypes.INTEGER, allowNull: false },
      customer_id: { type: DataTypes.INTEGER, allowNull: false },
    },
    [{ fields: ["product_id", "customer_id"], unique: true }, { fields: ["customer_id"] }]
  );

  await create(
    qi,
    "Divalora_coupons",
    {
      id,
      code: { type: DataTypes.STRING(32), allowNull: false },
      description: { type: DataTypes.STRING(160) },
      kind: { type: DataTypes.STRING(8), allowNull: false }, // percent | flat
      value: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
      max_discount: money(true), // cap for percent coupons
      min_subtotal: money(true),
      starts_at: { type: DataTypes.DATE },
      ends_at: { type: DataTypes.DATE },
      usage_limit: { type: DataTypes.INTEGER }, // total uses, null = unlimited
      per_customer_limit: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      first_order_only: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      // A scratch-card campaign: each customer gets their own one-use code
      // made from this template (the template itself can't be redeemed).
      is_scratch_template: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      // Set on codes made for one customer (scratch cards).
      customer_id: { type: DataTypes.INTEGER },
      template_id: { type: DataTypes.INTEGER },
      valid_days: { type: DataTypes.INTEGER }, // scratch codes expire this many days after they're revealed
    },
    [{ fields: ["code"], unique: true }, { fields: ["customer_id"] }, { fields: ["template_id", "customer_id"] }]
  );

  await create(
    qi,
    "Divalora_coupon_redemptions",
    {
      id,
      coupon_id: { type: DataTypes.INTEGER, allowNull: false },
      customer_id: { type: DataTypes.INTEGER, allowNull: false },
      order_id: { type: DataTypes.INTEGER, allowNull: false },
      amount: money(),
    },
    [{ fields: ["coupon_id", "customer_id"] }, { fields: ["order_id"], unique: true }]
  );

  await create(
    qi,
    "Divalora_scratch_cards",
    {
      id,
      customer_id: { type: DataTypes.INTEGER, allowNull: false },
      template_id: { type: DataTypes.INTEGER, allowNull: false },
      coupon_id: { type: DataTypes.INTEGER, allowNull: false },
      scratched_at: { type: DataTypes.DATE },
    },
    [{ fields: ["customer_id", "template_id"], unique: true }]
  );

  // Orders: which offer was used. Lines carry their share of the discount so
  // GST is charged on what the customer actually paid.
  await addColumnIfMissing(qi, "Divalora_orders", "coupon_code", { type: DataTypes.STRING(32) });
  await addColumnIfMissing(qi, "Divalora_orders", "discount_label", { type: DataTypes.STRING(80) });
  await addColumnIfMissing(qi, "Divalora_order_items", "discount", { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 });

  await create(
    qi,
    "Divalora_chat_messages",
    {
      id,
      customer_id: { type: DataTypes.INTEGER, allowNull: false },
      role: { type: DataTypes.STRING(10), allowNull: false }, // user | assistant
      content: { type: DataTypes.TEXT, allowNull: false },
    },
    [{ fields: ["customer_id", "created_at"] }]
  );

  // One row per like / wishlist add / paid order, with an approximate place
  // (from the delivery or saved address, else the IP address — never stored).
  await create(
    qi,
    "Divalora_geo_events",
    {
      id,
      type: { type: DataTypes.STRING(10), allowNull: false }, // like | wishlist | order
      customer_id: { type: DataTypes.INTEGER },
      product_id: { type: DataTypes.INTEGER },
      order_id: { type: DataTypes.INTEGER },
      amount: money(),
      country: { type: DataTypes.STRING(2) }, // ISO 3166-1 alpha-2
      region: { type: DataTypes.STRING(60) }, // Indian state / UT name (India only)
      source: { type: DataTypes.STRING(8) }, // address | ip
    },
    [{ fields: ["type", "created_at"] }, { fields: ["customer_id", "product_id", "type"] }, { fields: ["order_id"] }]
  );
}

export async function down({ context: qi }) {
  for (const t of ["Divalora_geo_events", "Divalora_chat_messages", "Divalora_scratch_cards", "Divalora_coupon_redemptions", "Divalora_coupons", "Divalora_product_likes", "Divalora_reviews"]) {
    await qi.dropTable(t);
  }
  for (const c of ["compare_at_price", "badge", "rating_avg", "rating_count", "like_count"]) await qi.removeColumn("Divalora_products", c);
  for (const c of ["coupon_code", "discount_label"]) await qi.removeColumn("Divalora_orders", c);
  await qi.removeColumn("Divalora_order_items", "discount");
}
