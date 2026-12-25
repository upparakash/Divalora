export const STATUS_LABEL = {
  pending_payment: "Awaiting payment",
  placed: "New",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};

export const PAYMENT_LABEL = {
  pending: "Unpaid",
  paid: "Paid",
  failed: "Failed",
  cancelled: "Not charged",
  cod_pending: "COD — to collect",
  cod_collected: "COD — collected",
  refunded: "Refunded",
  partially_refunded: "Part refunded",
};

export const RETURN_REASON = {
  changed_mind: "Changed mind",
  damaged: "Arrived damaged",
  wrong_item: "Wrong item",
  not_as_described: "Not as described",
  quality: "Quality issue",
  other: "Other",
};

export const inr = (n) => Number(n).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

// An amount in the order's own currency ("US$1,250.00"); INR keeps Indian grouping.
export const money = (n, currency = "INR") =>
  currency === "INR" ? inr(n) : Number(n).toLocaleString("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: 2 }) + ` ${currency}`;
