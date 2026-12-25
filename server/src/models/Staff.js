import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// owner:   everything, including managing staff accounts
// manager: everything except staff accounts
// sales:   CRM only (contacts, pipeline, tasks, dashboard)
export const STAFF_ROLES = ["owner", "manager", "sales"];

export const Staff = sequelize.define(
  "Staff",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(120), allowNull: false },
    username: { type: DataTypes.STRING(60), allowNull: false, unique: true },
    email: { type: DataTypes.STRING(160), unique: true },
    passwordHash: { type: DataTypes.STRING(100), allowNull: false, field: "password_hash" },
    role: { type: DataTypes.ENUM(...STAFF_ROLES), allowNull: false, defaultValue: "sales" },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "is_active" },
    lastLoginAt: { type: DataTypes.DATE, field: "last_login_at" },
    // Email notifications (sent only when the staff member has an email and SMTP is configured).
    notifyNewLeads: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "notify_new_leads" },
    dailyDigest: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "daily_digest" },
    // India-time date the last daily digest went out — stops double sends.
    lastDigestOn: { type: DataTypes.DATEONLY, field: "last_digest_on" },
  },
  {
    tableName: "Divalora_staff",
    underscored: true,
    defaultScope: { attributes: { exclude: ["passwordHash"] } },
    scopes: { withPassword: { attributes: { include: ["passwordHash"] } } },
  }
);
