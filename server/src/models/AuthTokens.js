import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// One-time login codes sent by SMS (stored hashed).
export const OtpCode = sequelize.define(
  "OtpCode",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    phone: { type: DataTypes.STRING(20), allowNull: false },
    codeHash: { type: DataTypes.STRING(100), allowNull: false, field: "code_hash" },
    expiresAt: { type: DataTypes.DATE, allowNull: false, field: "expires_at" },
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    consumedAt: { type: DataTypes.DATE, field: "consumed_at" },
    ip: { type: DataTypes.STRING(64) },
  },
  { tableName: "Divalora_otp_codes", underscored: true }
);

// Password-reset links (token stored as a SHA-256 hash).
export const PasswordReset = sequelize.define(
  "PasswordReset",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    customerId: { type: DataTypes.INTEGER, allowNull: false, field: "customer_id" },
    tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true, field: "token_hash" },
    expiresAt: { type: DataTypes.DATE, allowNull: false, field: "expires_at" },
    usedAt: { type: DataTypes.DATE, field: "used_at" },
  },
  { tableName: "Divalora_password_resets", underscored: true }
);
