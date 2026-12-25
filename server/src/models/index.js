// Loads every model and wires up associations. Import models from here
// whenever you need to `include` related records.
import { Product } from "./Product.js";
import { Banner } from "./Banner.js";
import { Lead } from "./Lead.js";
import { Staff } from "./Staff.js";
import { Contact } from "./Contact.js";
import { Activity } from "./Activity.js";
import { Task } from "./Task.js";
import { MessageTemplate } from "./MessageTemplate.js";
import { Setting } from "./Setting.js";
import { ProductVariant } from "./ProductVariant.js";
import { Customer } from "./Customer.js";
import { CustomerAddress } from "./CustomerAddress.js";
import { OtpCode, PasswordReset } from "./AuthTokens.js";
import { WishlistItem, CartItem, StockAlert } from "./Shopping.js";
import { Content, ContentRevision, Media } from "./Content.js";
import { Order, OrderItem, OrderEvent, ReturnRequest, Counter } from "./Order.js";
import { Review, ProductLike, Coupon, CouponRedemption, ScratchCard, ChatMessage, GeoEvent } from "./Engagement.js";

// constraints: false — the tables are synced independently on a shared
// database, so relations are enforced in code rather than with FK constraints.
const loose = { constraints: false };

Contact.belongsTo(Staff, { as: "assignedTo", foreignKey: "assignedToId", ...loose });
Contact.hasMany(Lead, { as: "submissions", foreignKey: "contactId", ...loose });
Contact.hasMany(Activity, { as: "activities", foreignKey: "contactId", ...loose });
Contact.hasMany(Task, { as: "tasks", foreignKey: "contactId", ...loose });

Lead.belongsTo(Contact, { as: "contact", foreignKey: "contactId", ...loose });

Activity.belongsTo(Staff, { as: "staff", foreignKey: "staffId", ...loose });
Activity.belongsTo(Contact, { as: "contact", foreignKey: "contactId", ...loose });

Task.belongsTo(Contact, { as: "contact", foreignKey: "contactId", ...loose });
Task.belongsTo(Staff, { as: "assignedTo", foreignKey: "assignedToId", ...loose });
Task.belongsTo(Staff, { as: "createdBy", foreignKey: "createdById", ...loose });

Product.hasMany(ProductVariant, { as: "variants", foreignKey: "productId", ...loose });
ProductVariant.belongsTo(Product, { as: "product", foreignKey: "productId", ...loose });

Customer.belongsTo(Contact, { as: "contact", foreignKey: "contactId", ...loose });
Contact.hasOne(Customer, { as: "customer", foreignKey: "contactId", ...loose });
Customer.hasMany(CustomerAddress, { as: "addresses", foreignKey: "customerId", ...loose });
Customer.hasMany(WishlistItem, { as: "wishlist", foreignKey: "customerId", ...loose });
Customer.hasMany(CartItem, { as: "cart", foreignKey: "customerId", ...loose });
WishlistItem.belongsTo(Product, { as: "product", foreignKey: "productId", ...loose });
CartItem.belongsTo(ProductVariant, { as: "variant", foreignKey: "variantId", ...loose });
StockAlert.belongsTo(ProductVariant, { as: "variant", foreignKey: "variantId", ...loose });

Order.hasMany(OrderItem, { as: "items", foreignKey: "orderId", ...loose });
Order.hasMany(OrderEvent, { as: "events", foreignKey: "orderId", ...loose });
Order.hasMany(ReturnRequest, { as: "returns", foreignKey: "orderId", ...loose });
Order.belongsTo(Customer, { as: "customer", foreignKey: "customerId", ...loose });
OrderEvent.belongsTo(Staff, { as: "staff", foreignKey: "staffId", ...loose });
ReturnRequest.belongsTo(Order, { as: "order", foreignKey: "orderId", ...loose });

Review.belongsTo(Product, { as: "product", foreignKey: "productId", ...loose });
Review.belongsTo(Customer, { as: "customer", foreignKey: "customerId", ...loose });
ScratchCard.belongsTo(Coupon, { as: "coupon", foreignKey: "couponId", ...loose });
ScratchCard.belongsTo(Coupon, { as: "template", foreignKey: "templateId", ...loose });

export {
  Review,
  ProductLike,
  Coupon,
  CouponRedemption,
  ScratchCard,
  ChatMessage,
  GeoEvent,
  Order,
  OrderItem,
  OrderEvent,
  ReturnRequest,
  Counter,
  Product,
  Banner,
  Lead,
  Staff,
  Contact,
  Activity,
  Task,
  MessageTemplate,
  Setting,
  ProductVariant,
  Customer,
  CustomerAddress,
  OtpCode,
  PasswordReset,
  WishlistItem,
  CartItem,
  StockAlert,
  Content,
  ContentRevision,
  Media,
};
