import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// Ready-made WhatsApp messages. The body can use placeholders that are
// filled in per customer: {name} {product} {staff} {store}.
export const MessageTemplate = sequelize.define(
  "MessageTemplate",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(80), allowNull: false },
    body: { type: DataTypes.TEXT, allowNull: false },
    sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: "sort_order" },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "is_active" },
  },
  { tableName: "Divalora_message_templates", underscored: true }
);

export const DEFAULT_TEMPLATES = [
  {
    name: "Thank you for your enquiry",
    body: "Hello {name}, thank you for your interest in the {product}. This is {staff} from {store}. I'd be happy to share more photos, the price and availability — when is a good time to talk?",
  },
  {
    name: "Price & availability",
    body: "Hello {name}, the {product} is available. I can share the price, colours and delivery details here. Would you like me to reserve one for you?",
  },
  {
    name: "Invite to visit the store",
    body: "Hello {name}, this is {staff} from {store}. We would love to welcome you to our store to see the collection in person. Which day would suit you?",
  },
  {
    name: "Back in stock",
    body: "Good news, {name}! The {product} you asked about is back in stock. Shall I keep one aside for you?",
  },
  {
    name: "Following up",
    body: "Hello {name}, just following up on your enquiry about the {product}. Do let me know if you have any questions — happy to help. {staff}, {store}",
  },
  {
    name: "Thank you for your purchase",
    body: "Thank you for choosing {store}, {name}! We hope you love your new bag. Please reach out anytime for care tips or anything else you need. — {staff}",
  },
];
