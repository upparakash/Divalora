import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

// Reviews, likes, coupons, scratch cards, assistant chat and the location log
// for the admin world map. See migration 0005-engagement.

export const REVIEW_STATUSES = ["pending", "published", "rejected"];

export const Review = sequelize.define(
  "Review",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    productId: { type: DataTypes.INTEGER, allowNull: false, field: "product_id" },
    customerId: { type: DataTypes.INTEGER, allowNull: false, field: "customer_id" },
    rating: { type: DataTypes.TINYINT, allowNull: false },
    title: { type: DataTypes.STRING(120) },
    body: { type: DataTypes.TEXT, allowNull: false },
    authorName: { type: DataTypes.STRING(80), allowNull: false, field: "author_name" },
    status: { type: DataTypes.STRING(12), allowNull: false, defaultValue: "pending" },
    verifiedBuyer: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "verified_buyer" },
    staffNote: { type: DataTypes.STRING(300), field: "staff_note" },
    publishedAt: { type: DataTypes.DATE, field: "published_at" },
  },
  { tableName: "Divalora_reviews", underscored: true }
);

export const ProductLike = sequelize.define(
  "ProductLike",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    productId: { type: DataTypes.INTEGER, allowNull: false, field: "product_id" },
    customerId: { type: DataTypes.INTEGER, allowNull: false, field: "customer_id" },
  },
  { tableName: "Divalora_product_likes", underscored: true }
);

const money = (field, allowNull = false) => ({ type: DataTypes.DECIMAL(12, 2), allowNull, ...(allowNull ? {} : { defaultValue: 0 }), ...(field ? { field } : {}) });

export const Coupon = sequelize.define(
  "Coupon",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    code: { type: DataTypes.STRING(32), allowNull: false, unique: true },
    description: { type: DataTypes.STRING(160) },
    kind: { type: DataTypes.STRING(8), allowNull: false },
    value: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    maxDiscount: money("max_discount", true),
    minSubtotal: money("min_subtotal", true),
    startsAt: { type: DataTypes.DATE, field: "starts_at" },
    endsAt: { type: DataTypes.DATE, field: "ends_at" },
    usageLimit: { type: DataTypes.INTEGER, field: "usage_limit" },
    perCustomerLimit: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, field: "per_customer_limit" },
    firstOrderOnly: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "first_order_only" },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "is_active" },
    isScratchTemplate: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "is_scratch_template" },
    customerId: { type: DataTypes.INTEGER, field: "customer_id" },
    templateId: { type: DataTypes.INTEGER, field: "template_id" },
    validDays: { type: DataTypes.INTEGER, field: "valid_days" },
  },
  { tableName: "Divalora_coupons", underscored: true }
);

export const CouponRedemption = sequelize.define(
  "CouponRedemption",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    couponId: { type: DataTypes.INTEGER, allowNull: false, field: "coupon_id" },
    customerId: { type: DataTypes.INTEGER, allowNull: false, field: "customer_id" },
    orderId: { type: DataTypes.INTEGER, allowNull: false, field: "order_id" },
    amount: money(),
  },
  { tableName: "Divalora_coupon_redemptions", underscored: true }
);

export const ScratchCard = sequelize.define(
  "ScratchCard",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    customerId: { type: DataTypes.INTEGER, allowNull: false, field: "customer_id" },
    templateId: { type: DataTypes.INTEGER, allowNull: false, field: "template_id" },
    couponId: { type: DataTypes.INTEGER, allowNull: false, field: "coupon_id" },
    scratchedAt: { type: DataTypes.DATE, field: "scratched_at" },
  },
  { tableName: "Divalora_scratch_cards", underscored: true }
);

export const ChatMessage = sequelize.define(
  "ChatMessage",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    customerId: { type: DataTypes.INTEGER, allowNull: false, field: "customer_id" },
    role: { type: DataTypes.STRING(10), allowNull: false },
    content: { type: DataTypes.TEXT, allowNull: false },
  },
  { tableName: "Divalora_chat_messages", underscored: true }
);

export const GEO_EVENT_TYPES = ["like", "wishlist", "order"];

export const GeoEvent = sequelize.define(
  "GeoEvent",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    type: { type: DataTypes.STRING(10), allowNull: false },
    customerId: { type: DataTypes.INTEGER, field: "customer_id" },
    productId: { type: DataTypes.INTEGER, field: "product_id" },
    orderId: { type: DataTypes.INTEGER, field: "order_id" },
    amount: money(),
    country: { type: DataTypes.STRING(2) },
    region: { type: DataTypes.STRING(60) },
    source: { type: DataTypes.STRING(8) },
  },
  { tableName: "Divalora_geo_events", underscored: true }
);
