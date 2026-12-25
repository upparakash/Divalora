import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// A single website form submission. Where the lead came from on the storefront:
export const LEAD_TYPES = ["newsletter", "contact", "enquiry", "order_request"];

export const Lead = sequelize.define(
  "Lead",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    type: {
      type: DataTypes.ENUM(...LEAD_TYPES),
      allowNull: false,
    },
    // The CRM contact this submission belongs to (one person, many submissions).
    contactId: {
      type: DataTypes.INTEGER,
      field: "contact_id",
    },
    name: {
      type: DataTypes.STRING(120),
    },
    email: {
      type: DataTypes.STRING(160),
    },
    phone: {
      type: DataTypes.STRING(20),
    },
    message: {
      type: DataTypes.TEXT,
    },
    // Snapshot of the product at enquiry time, so the lead still reads
    // correctly if the product is later renamed or deleted.
    productId: {
      type: DataTypes.INTEGER,
      field: "product_id",
    },
    productName: {
      type: DataTypes.STRING(160),
      field: "product_name",
    },
    productSlug: {
      type: DataTypes.STRING(160),
      field: "product_slug",
    },
    // Bag contents for an order request: [{ sku, name, colorway, size, quantity, price }].
    items: {
      type: DataTypes.JSON,
    },
    pagePath: {
      type: DataTypes.STRING(255),
      field: "page_path",
    },
  },
  {
    tableName: "Divalora_leads",
    underscored: true,
    indexes: [{ fields: ["type"] }, { fields: ["contact_id"] }, { fields: ["email"] }, { fields: ["created_at"] }],
  }
);
