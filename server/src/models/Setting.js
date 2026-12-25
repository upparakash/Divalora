import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// Store-wide settings edited in Admin → Settings → Store settings.
export const Setting = sequelize.define(
  "Setting",
  {
    key: { type: DataTypes.STRING(60), primaryKey: true },
    value: { type: DataTypes.JSON },
  },
  { tableName: "Divalora_settings", underscored: true }
);
