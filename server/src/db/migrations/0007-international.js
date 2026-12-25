// Selling worldwide: per-currency price overrides on products, the FX rate
// used on each order (INR reporting), and delivery addresses for any country
// (country code, wider postal code, state optional outside India).
import { DataTypes } from "sequelize";
import { addColumnIfMissing } from "../migrationHelpers.js";

export async function up({ context: qi }) {
  await addColumnIfMissing(qi, "Divalora_products", "price_overrides", { type: DataTypes.JSON, allowNull: true });
  // INR per one unit of the order currency at the time of the order (1 for INR).
  await addColumnIfMissing(qi, "Divalora_orders", "fx_rate", { type: DataTypes.DECIMAL(14, 6), allowNull: false, defaultValue: 1 });
  await addColumnIfMissing(qi, "Divalora_customer_addresses", "country", { type: DataTypes.STRING(2), allowNull: false, defaultValue: "IN" });
  await qi.changeColumn("Divalora_customer_addresses", "state", { type: DataTypes.STRING(80), allowNull: true });
  await qi.changeColumn("Divalora_customer_addresses", "pincode", { type: DataTypes.STRING(12), allowNull: true });
}

export async function down({ context: qi }) {
  await qi.sequelize.query("UPDATE Divalora_customer_addresses SET state = '' WHERE state IS NULL");
  await qi.sequelize.query("UPDATE Divalora_customer_addresses SET pincode = LEFT(COALESCE(pincode, ''), 6)");
  await qi.changeColumn("Divalora_customer_addresses", "pincode", { type: DataTypes.STRING(6), allowNull: false });
  await qi.changeColumn("Divalora_customer_addresses", "state", { type: DataTypes.STRING(60), allowNull: false });
  await qi.removeColumn("Divalora_customer_addresses", "country");
  await qi.removeColumn("Divalora_orders", "fx_rate");
  await qi.removeColumn("Divalora_products", "price_overrides");
}
