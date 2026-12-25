import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// Logged by staff: note, call, whatsapp, email, meeting.
// Logged automatically: form (website submission), stage, assignment, created.
export const MANUAL_ACTIVITY_TYPES = ["note", "call", "whatsapp", "email", "meeting"];
export const ACTIVITY_TYPES = [...MANUAL_ACTIVITY_TYPES, "form", "stage", "assignment", "created"];

export const Activity = sequelize.define(
  "Activity",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    contactId: { type: DataTypes.INTEGER, allowNull: false, field: "contact_id" },
    staffId: { type: DataTypes.INTEGER, field: "staff_id" },
    type: { type: DataTypes.ENUM(...ACTIVITY_TYPES), allowNull: false },
    body: { type: DataTypes.TEXT },
    meta: { type: DataTypes.JSON },
  },
  {
    tableName: "Divalora_activities",
    underscored: true,
    indexes: [{ fields: ["contact_id", "created_at"] }],
  }
);
