import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

export const ADDRESS_LABELS = ["home", "work", "other"];

export const CustomerAddress = sequelize.define(
  "CustomerAddress",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    customerId: { type: DataTypes.INTEGER, allowNull: false, field: "customer_id" },
    label: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "home" },
    fullName: { type: DataTypes.STRING(120), allowNull: false, field: "full_name" },
    phone: { type: DataTypes.STRING(20), allowNull: false },
    line1: { type: DataTypes.STRING(200), allowNull: false },
    line2: { type: DataTypes.STRING(200) },
    landmark: { type: DataTypes.STRING(120) },
    city: { type: DataTypes.STRING(80), allowNull: false },
    // ISO 3166-1 alpha-2. State is required (from a list) for India, optional elsewhere.
    country: { type: DataTypes.STRING(2), allowNull: false, defaultValue: "IN" },
    state: { type: DataTypes.STRING(80) },
    pincode: { type: DataTypes.STRING(12) },
    isDefault: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "is_default" },
  },
  { tableName: "Divalora_customer_addresses", underscored: true }
);
