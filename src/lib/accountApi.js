import { marketHeaders } from "./market.js";

// Customer-facing account, wishlist and bag API (session cookie). Prices come
// back in the shopper's currency (X-Country / X-Currency, see lib/market.js).
async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, { credentials: "same-origin", ...options, headers: { ...marketHeaders(), ...options.headers } });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const error = new Error(body.error || `Request failed: ${res.status}`);
    error.status = res.status;
    Object.assign(error, body);
    throw error;
  }
  return res.status === 204 ? null : res.json();
}

const json = (method, data) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data ?? {}) });

export const accountApi = {
  me: () => request("/account/me"),
  lookup: (email) => request("/account/lookup", json("POST", { email })),
  register: (data) => request("/account/register", json("POST", data)),
  login: (email, password) => request("/account/login", json("POST", { email, password })),
  logout: () => request("/account/logout", { method: "POST" }),
  sendOtp: (phone) => request("/account/otp/send", json("POST", { phone })),
  verifyOtp: (data) => request("/account/otp/verify", json("POST", data)),
  google: (credential) => request("/account/google", json("POST", { credential })),
  forgotPassword: (email) => request("/account/password/forgot", json("POST", { email })),
  resetPassword: (token, password) => request("/account/password/reset", json("POST", { token, password })),
  updateMe: (data) => request("/account/me", json("PUT", data)),
  changePassword: (currentPassword, newPassword) => request("/account/password", json("PUT", { currentPassword, newPassword })),
  addresses: () => request("/account/addresses"),
  addAddress: (data) => request("/account/addresses", json("POST", data)),
  updateAddress: (id, data) => request(`/account/addresses/${id}`, json("PUT", data)),
  deleteAddress: (id) => request(`/account/addresses/${id}`, { method: "DELETE" }),

  cartPreview: (items) => request("/cart/preview", json("POST", { items })),
  cart: () => request("/account/cart"),
  setCartQty: (variantId, quantity) => request(`/account/cart/${variantId}`, json("PUT", { quantity })),
  mergeCart: (items) => request("/account/cart/merge", json("POST", { items })),

  wishlistPreview: (productIds) => request("/wishlist/preview", json("POST", { productIds })),
  wishlist: () => request("/account/wishlist"),
  addWishlist: (productId) => request(`/account/wishlist/${productId}`, { method: "PUT" }),
  removeWishlist: (productId) => request(`/account/wishlist/${productId}`, { method: "DELETE" }),
  mergeWishlist: (productIds) => request("/account/wishlist/merge", json("POST", { productIds })),

  orderRequest: (data) => request("/order-requests", json("POST", data)),
  stockAlert: (data) => request("/stock-alerts", json("POST", data)),
};

export const engagementApi = {
  reviews: (slug, params = {}) => request(`/products/${encodeURIComponent(slug)}/reviews?${new URLSearchParams(params)}`),
  submitReview: (slug, data) => request(`/products/${encodeURIComponent(slug)}/reviews`, json("POST", data)),
  like: (slug) => request(`/products/${encodeURIComponent(slug)}/like`),
  setLike: (slug, liked) => request(`/products/${encodeURIComponent(slug)}/like`, json("PUT", { liked })),
  recommendations: (productIds, limit = 6) => request(`/recommendations?productIds=${productIds.join(",")}&limit=${limit}`),
  scratchCard: () => request("/account/scratch-card"),
  scratch: (id) => request(`/account/scratch-card/${id}/scratch`, { method: "POST" }),
  chatHistory: () => request("/assistant/history"),
  clearChat: () => request("/assistant/history", { method: "DELETE" }),
};

// Streams an assistant reply. Calls onEvent({type:"text"|"replace"|"done"|"error", ...}).
export async function streamChat(message, onEvent, signal, context) {
  const body = json("POST", { message, context });
  const res = await fetch("/api/assistant/chat", { ...body, headers: { ...marketHeaders(), ...body.headers }, credentials: "same-origin", signal });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    onEvent({ type: "error", error: body.error || "The assistant is unavailable right now", handoff: body.handoff || body.offline, offline: body.offline });
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let i;
    while ((i = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, i);
      buffer = buffer.slice(i + 2);
      const line = chunk.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      try {
        onEvent(JSON.parse(line.slice(6)));
      } catch {
        // ignore a malformed piece
      }
    }
  }
}

export const ordersApi = {
  quote: (data) => request("/checkout/quote", json("POST", data)),
  place: (data) => request("/checkout/place", json("POST", data)),
  verify: (data) => request("/checkout/verify", json("POST", data)),
  retry: (orderNumber) => request("/checkout/retry", json("POST", { orderNumber })),
  fakePay: (orderNumber, outcome) => request("/checkout/fake-pay", json("POST", { orderNumber, outcome })),
  list: () => request("/account/orders"),
  get: (number) => request(`/account/orders/${encodeURIComponent(number)}`),
  cancel: (number, reason) => request(`/account/orders/${encodeURIComponent(number)}/cancel`, json("POST", { reason })),
  requestReturn: (number, data) => request(`/account/orders/${encodeURIComponent(number)}/return`, json("POST", data)),
  invoiceUrl: (number) => `/api/account/orders/${encodeURIComponent(number)}/invoice.pdf`,
};
