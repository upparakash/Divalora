// Real catalogue: a show/hide switch for products (the old sample bags are
// hidden, not deleted), "price on request" for bags without a confirmed
// price yet, and a Wallet category.
import { DataTypes } from "sequelize";
import { addColumnIfMissing } from "../migrationHelpers.js";

const OLD = ["Tote", "Shoulder Bag", "Top Handle", "Crossbody", "Mini Bag", "Clutch", "Travel"];
const NEW = [...OLD, "Wallet"];

export async function up({ context: qi }) {
  await addColumnIfMissing(qi, "Divalora_products", "is_active", { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true });
  await addColumnIfMissing(qi, "Divalora_products", "price_on_request", { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false });
  await qi.changeColumn("Divalora_products", "category", { type: DataTypes.ENUM(...NEW), allowNull: false });
}

export async function down({ context: qi }) {
  await qi.sequelize.query("UPDATE Divalora_products SET category = 'Mini Bag' WHERE category = 'Wallet'");
  await qi.changeColumn("Divalora_products", "category", { type: DataTypes.ENUM(...OLD), allowNull: false });
  await qi.removeColumn("Divalora_products", "price_on_request");
  await qi.removeColumn("Divalora_products", "is_active");
}
