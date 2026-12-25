import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// One editable document per key: "page:home", "page:about", "page:handbags",
// "announcement", "faq".
export const Content = sequelize.define(
  "Content",
  {
    key: { type: DataTypes.STRING(60), primaryKey: true },
    value: { type: DataTypes.JSON, allowNull: false },
    updatedById: { type: DataTypes.INTEGER, field: "updated_by_id" },
  },
  { tableName: "Divalora_content", underscored: true }
);

// Previous versions, so a mistake can be undone from the admin.
export const ContentRevision = sequelize.define(
  "ContentRevision",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    key: { type: DataTypes.STRING(60), allowNull: false },
    value: { type: DataTypes.JSON, allowNull: false },
    staffId: { type: DataTypes.INTEGER, field: "staff_id" },
  },
  { tableName: "Divalora_content_revisions", underscored: true }
);

// Image library for page sections (stored at content/<filename>).
export const Media = sequelize.define(
  "Media",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    filename: { type: DataTypes.STRING(120), allowNull: false },
    alt: { type: DataTypes.STRING(200) },
    width: { type: DataTypes.INTEGER },
    height: { type: DataTypes.INTEGER },
    uploadedById: { type: DataTypes.INTEGER, field: "uploaded_by_id" },
  },
  { tableName: "Divalora_media", underscored: true }
);
