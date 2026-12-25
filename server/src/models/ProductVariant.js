import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// One buyable option of a product (a colour and/or size), with its own SKU
// and stock. `stock` null = not tracked (always shown as available).
export const ProductVariant = sequelize.define(
  "ProductVariant",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    productId: { type: DataTypes.INTEGER, allowNull: false, field: "product_id" },
    sku: { type: DataTypes.STRING(48), allowNull: false, unique: true },
    colorway: { type: DataTypes.STRING(80) },
    size: { type: DataTypes.STRING(40) },
    stock: { type: DataTypes.INTEGER },
    priceOverride: { type: DataTypes.DECIMAL(10, 2), field: "price_override" },
    // Filenames from the product's `images` that show this option (empty = all).
    images: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: "sort_order" },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "is_active" },
  },
  { tableName: "Divalora_product_variants", underscored: true }
);

export const LOW_STOCK = 3;
