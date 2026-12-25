import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// A follow-up reminder ("Call Priya about the Tote on Friday").
export const Task = sequelize.define(
  "Task",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    title: { type: DataTypes.STRING(200), allowNull: false },
    dueAt: { type: DataTypes.DATE, allowNull: false, field: "due_at" },
    completedAt: { type: DataTypes.DATE, field: "completed_at" },
    contactId: { type: DataTypes.INTEGER, field: "contact_id" },
    assignedToId: { type: DataTypes.INTEGER, field: "assigned_to_id" },
    createdById: { type: DataTypes.INTEGER, field: "created_by_id" },
  },
  {
    tableName: "Divalora_tasks",
    underscored: true,
    indexes: [{ fields: ["assigned_to_id", "completed_at", "due_at"] }, { fields: ["contact_id"] }],
  }
);
