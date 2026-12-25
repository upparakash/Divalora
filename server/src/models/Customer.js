import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

export const Customer = sequelize.define(
  "Customer",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(120) },
    email: { type: DataTypes.STRING(160), unique: true },
    phone: { type: DataTypes.STRING(20), unique: true },
    passwordHash: { type: DataTypes.STRING(100), field: "password_hash" },
    googleSub: { type: DataTypes.STRING(64), unique: true, field: "google_sub" },
    emailVerifiedAt: { type: DataTypes.DATE, field: "email_verified_at" },
    phoneVerifiedAt: { type: DataTypes.DATE, field: "phone_verified_at" },
    contactId: { type: DataTypes.INTEGER, field: "contact_id" },
    tokenVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: "token_version" },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "is_active" },
    lastLoginAt: { type: DataTypes.DATE, field: "last_login_at" },
  },
  {
    tableName: "Divalora_customers",
    underscored: true,
    defaultScope: { attributes: { exclude: ["passwordHash"] } },
    scopes: { withPassword: { attributes: { include: ["passwordHash"] } } },
  }
);
