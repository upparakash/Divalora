import { DataTypes } from "sequelize";
import { sequelize } from "../db/sequelize.js";

export const CATEGORIES = [
  "Tote",
  "Shoulder Bag",
  "Top Handle",
  "Crossbody",
  "Mini Bag",
  "Clutch",
  "Travel",
  "Wallet",
];

export const Product = sequelize.define(
  "Product",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    styleCode: {
      type: DataTypes.STRING(32),
      allowNull: false,
      unique: true,
      field: "style_code",
    },
    slug: {
      type: DataTypes.STRING(160),
      allowNull: false,
      unique: true,
    },
    name: {
      type: DataTypes.STRING(160),
      allowNull: false,
    },
    category: {
      type: DataTypes.ENUM(...CATEGORIES),
      allowNull: false,
    },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    currency: {
      type: DataTypes.STRING(3),
      allowNull: false,
      defaultValue: "INR",
    },
    colorway: {
      type: DataTypes.STRING(80),
    },
    material: {
      type: DataTypes.STRING(160),
    },
    dimensions: {
      type: DataTypes.STRING(160),
    },
    description: {
      type: DataTypes.TEXT,
    },
    details: {
      type: DataTypes.JSON,
      defaultValue: [],
    },
    images: {
      type: DataTypes.JSON,
      defaultValue: [],
    },
    // Filenames from `images` that have WebP size variants (see
    // services/images.js). Images added by hand get them from
    // `npm run images:optimize --prefix server`.
    imageVariants: {
      type: DataTypes.JSON,
      defaultValue: [],
      field: "image_variants",
    },
    isFeatured: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: "is_featured",
    },
    isNew: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: "is_new",
    },
    sortOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: "sort_order",
    },
    // "Was" price: when set above the price, cards show a sale sticker and
    // the old price struck through.
    compareAtPrice: {
      type: DataTypes.DECIMAL(10, 2),
      field: "compare_at_price",
    },
    // Optional sticker text on cards and the product page ("Bestseller").
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: "is_active",
    },
    // No confirmed price yet: shown as "Price on request" and can't be bought online.
    priceOnRequest: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: "price_on_request",
    },
    badge: {
      type: DataTypes.STRING(24),
    },
    // Hand-set prices per currency, e.g. { "USD": 1250, "EUR": 1150 }; the
    // rest are converted from the INR price (Admin → Markets).
    priceOverrides: {
      type: DataTypes.JSON,
      field: "price_overrides",
    },
    // Published reviews summary (updated whenever a review is published,
    // hidden or deleted — see services/reviews.js).
    ratingAvg: {
      type: DataTypes.DECIMAL(3, 2),
      allowNull: false,
      defaultValue: 0,
      field: "rating_avg",
    },
    ratingCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: "rating_count",
    },
    likeCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: "like_count",
    },
  },
  {
    tableName: "Divalora_products",
    underscored: true,
  }
);
