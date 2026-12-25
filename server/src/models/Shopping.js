import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

export const WishlistItem = sequelize.define(
  "WishlistItem",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    customerId: { type: DataTypes.INTEGER, allowNull: false, field: "customer_id" },
    productId: { type: DataTypes.INTEGER, allowNull: false, field: "product_id" },
  },
  { tableName: "Divalora_wishlist_items", underscored: true }
);

export const MAX_QTY_PER_ITEM = 5;

export const CartItem = sequelize.define(
  "CartItem",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    customerId: { type: DataTypes.INTEGER, allowNull: false, field: "customer_id" },
    variantId: { type: DataTypes.INTEGER, allowNull: false, field: "variant_id" },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  },
  { tableName: "Divalora_cart_items", underscored: true }
);

// "Notify me when it's back" requests for sold-out options.
export const StockAlert = sequelize.define(
  "StockAlert",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    variantId: { type: DataTypes.INTEGER, allowNull: false, field: "variant_id" },
    customerId: { type: DataTypes.INTEGER, field: "customer_id" },
    email: { type: DataTypes.STRING(160) },
    phone: { type: DataTypes.STRING(20) },
    notifiedAt: { type: DataTypes.DATE, field: "notified_at" },
  },
  { tableName: "Divalora_stock_alerts", underscored: true }
);
