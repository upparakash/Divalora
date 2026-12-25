import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// Sales pipeline stages, in board order.
export const CONTACT_STAGES = ["new", "contacted", "interested", "converted", "lost"];

// How the person first reached DIVELORA. The first three come from website
// forms automatically; the rest are for contacts staff add by hand.
export const CONTACT_SOURCES = ["newsletter", "contact", "enquiry", "whatsapp", "instagram", "phone", "walk_in", "referral", "other", "account", "order_request"];

export const Contact = sequelize.define(
  "Contact",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(120) },
    email: { type: DataTypes.STRING(160), unique: true },
    phone: { type: DataTypes.STRING(20), unique: true },
    city: { type: DataTypes.STRING(80) },
    stage: { type: DataTypes.ENUM(...CONTACT_STAGES), allowNull: false, defaultValue: "new" },
    source: { type: DataTypes.ENUM(...CONTACT_SOURCES), allowNull: false, defaultValue: "other" },
    tags: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    // Newsletter-only subscribers are kept as contacts but stay off the sales
    // pipeline until they enquire, message or are added by staff.
    isProspect: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "is_prospect" },
    newsletter: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    assignedToId: { type: DataTypes.INTEGER, field: "assigned_to_id" },
    lastActivityAt: { type: DataTypes.DATE, field: "last_activity_at" },
  },
  {
    tableName: "Divalora_contacts",
    underscored: true,
    indexes: [{ fields: ["stage"] }, { fields: ["assigned_to_id"] }, { fields: ["last_activity_at"] }, { fields: ["is_prospect"] }],
  }
);
