// Phase 3: product variants & stock, customer accounts, addresses, login
// codes, password resets, wishlist, cart and back-in-stock alerts.
import { DataTypes } from "sequelize";
import { tableExists, addColumnIfMissing } from "../migrationHelpers.js";

const id = { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true };
const timestamps = {
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false },
};

const CONTACT_SOURCES_V2 = ["newsletter", "contact", "enquiry", "whatsapp", "instagram", "phone", "walk_in", "referral", "other", "account", "order_request"];
const LEAD_TYPES_V2 = ["newsletter", "contact", "enquiry", "order_request"];

async function createTable(qi, name, columns, indexes = []) {
  if (await tableExists(qi, name)) return;
  await qi.createTable(name, { ...columns, ...timestamps });
  for (const ix of indexes) await qi.addIndex(name, ix.fields, { unique: !!ix.unique, name: `${name}_${ix.fields.join("_")}` });
}

export async function up({ context: qi, sequelize }) {
  // Product variants: one row per colour/size combination, with its own stock.
  await createTable(
    qi,
    "Divalora_product_variants",
    {
      id,
      product_id: { type: DataTypes.INTEGER, allowNull: false },
      sku: { type: DataTypes.STRING(48), allowNull: false },
      colorway: { type: DataTypes.STRING(80) },
      size: { type: DataTypes.STRING(40) },
      // null = stock not tracked (shown as available)
      stock: { type: DataTypes.INTEGER },
      price_override: { type: DataTypes.DECIMAL(10, 2) },
      images: { type: DataTypes.JSON, allowNull: false },
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    },
    [{ fields: ["sku"], unique: true }, { fields: ["product_id"] }]
  );

  await createTable(
    qi,
    "Divalora_customers",
    {
      id,
      name: { type: DataTypes.STRING(120) },
      email: { type: DataTypes.STRING(160) },
      phone: { type: DataTypes.STRING(20) },
      password_hash: { type: DataTypes.STRING(100) },
      google_sub: { type: DataTypes.STRING(64) },
      email_verified_at: { type: DataTypes.DATE },
      phone_verified_at: { type: DataTypes.DATE },
      contact_id: { type: DataTypes.INTEGER },
      // Bumped on password change / "log out everywhere" to invalidate sessions.
      token_version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      last_login_at: { type: DataTypes.DATE },
    },
    [{ fields: ["email"], unique: true }, { fields: ["phone"], unique: true }, { fields: ["google_sub"], unique: true }, { fields: ["contact_id"] }]
  );

  await createTable(
    qi,
    "Divalora_customer_addresses",
    {
      id,
      customer_id: { type: DataTypes.INTEGER, allowNull: false },
      label: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "home" },
      full_name: { type: DataTypes.STRING(120), allowNull: false },
      phone: { type: DataTypes.STRING(20), allowNull: false },
      line1: { type: DataTypes.STRING(200), allowNull: false },
      line2: { type: DataTypes.STRING(200) },
      landmark: { type: DataTypes.STRING(120) },
      city: { type: DataTypes.STRING(80), allowNull: false },
      state: { type: DataTypes.STRING(60), allowNull: false },
      pincode: { type: DataTypes.STRING(6), allowNull: false },
      is_default: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    },
    [{ fields: ["customer_id"] }]
  );

  await createTable(
    qi,
    "Divalora_otp_codes",
    {
      id,
      phone: { type: DataTypes.STRING(20), allowNull: false },
      code_hash: { type: DataTypes.STRING(100), allowNull: false },
      expires_at: { type: DataTypes.DATE, allowNull: false },
      attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      consumed_at: { type: DataTypes.DATE },
      ip: { type: DataTypes.STRING(64) },
    },
    [{ fields: ["phone", "created_at"] }]
  );

  await createTable(
    qi,
    "Divalora_password_resets",
    {
      id,
      customer_id: { type: DataTypes.INTEGER, allowNull: false },
      token_hash: { type: DataTypes.STRING(64), allowNull: false },
      expires_at: { type: DataTypes.DATE, allowNull: false },
      used_at: { type: DataTypes.DATE },
    },
    [{ fields: ["token_hash"], unique: true }, { fields: ["customer_id"] }]
  );

  await createTable(
    qi,
    "Divalora_wishlist_items",
    {
      id,
      customer_id: { type: DataTypes.INTEGER, allowNull: false },
      product_id: { type: DataTypes.INTEGER, allowNull: false },
    },
    [{ fields: ["customer_id", "product_id"], unique: true }, { fields: ["product_id"] }]
  );

  await createTable(
    qi,
    "Divalora_cart_items",
    {
      id,
      customer_id: { type: DataTypes.INTEGER, allowNull: false },
      variant_id: { type: DataTypes.INTEGER, allowNull: false },
      quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    },
    [{ fields: ["customer_id", "variant_id"], unique: true }]
  );

  await createTable(
    qi,
    "Divalora_stock_alerts",
    {
      id,
      variant_id: { type: DataTypes.INTEGER, allowNull: false },
      customer_id: { type: DataTypes.INTEGER },
      email: { type: DataTypes.STRING(160) },
      phone: { type: DataTypes.STRING(20) },
      notified_at: { type: DataTypes.DATE },
    },
    [{ fields: ["variant_id", "notified_at"] }]
  );

  // New CRM sources/types: customers who sign up, and bag "order requests".
  await qi.changeColumn("Divalora_contacts", "source", {
    type: DataTypes.ENUM(...CONTACT_SOURCES_V2),
    allowNull: false,
    defaultValue: "other",
  });
  await qi.changeColumn("Divalora_leads", "type", { type: DataTypes.ENUM(...LEAD_TYPES_V2), allowNull: false });
  await addColumnIfMissing(qi, "Divalora_leads", "items", { type: DataTypes.JSON });

  // Every existing product gets one default variant (its current colour),
  // with stock untracked so nothing suddenly shows as sold out.
  const [products] = await sequelize.query(
    "SELECT p.id, p.style_code, p.colorway FROM Divalora_products p LEFT JOIN Divalora_product_variants v ON v.product_id = p.id WHERE v.id IS NULL"
  );
  const now = new Date();
  if (products.length) {
    await qi.bulkInsert(
      "Divalora_product_variants",
      products.map((p) => ({
        product_id: p.id,
        sku: p.style_code,
        colorway: p.colorway,
        size: null,
        stock: null,
        price_override: null,
        images: JSON.stringify([]),
        sort_order: 0,
        is_active: true,
        created_at: now,
        updated_at: now,
      }))
    );
  }
}

export async function down({ context: qi }) {
  for (const t of [
    "Divalora_stock_alerts",
    "Divalora_cart_items",
    "Divalora_wishlist_items",
    "Divalora_password_resets",
    "Divalora_otp_codes",
    "Divalora_customer_addresses",
    "Divalora_customers",
    "Divalora_product_variants",
  ]) {
    await qi.dropTable(t);
  }
}
