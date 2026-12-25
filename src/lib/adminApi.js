// Talks to /api/admin/* — protected by a session cookie set on login
// (see development.md's Phase 3 / auth entries). Internal tool only.

const API_BASE = "/api/admin";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, { ...options, credentials: "include" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const error = new Error(body.error || `Request failed: ${res.status}`);
    error.status = res.status;
    if (body.clashId) error.clashId = body.clashId;
    if (body.fields) error.fields = body.fields;
    throw error;
  }
  if (res.status === 204) return null;
  return res.json();
}

function jsonBody(method, data) {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  };
}

export function login(username, password) {
  return request("/login", jsonBody("POST", { username, password }));
}

export function logout() {
  return request("/logout", { method: "POST" });
}

export function me() {
  return request("/me");
}

export function listProducts() {
  return request("/products");
}

export function getProduct(id) {
  return request(`/products/${id}`);
}

export function createProduct(data) {
  return request("/products", jsonBody("POST", data));
}

export function updateProduct(id, data) {
  return request(`/products/${id}`, jsonBody("PUT", data));
}

export function setProductFlags(id, flags) {
  return request(`/products/${id}/flags`, jsonBody("PATCH", flags));
}

export function reorderProducts(order) {
  return request("/products/reorder", jsonBody("PATCH", { order }));
}

export function deleteProduct(id) {
  return request(`/products/${id}`, { method: "DELETE" });
}

export function uploadProductImage(id, file) {
  const formData = new FormData();
  formData.append("image", file);
  return request(`/products/${id}/images`, { method: "POST", body: formData });
}

export function deleteProductImage(id, filename) {
  return request(`/products/${id}/images/${encodeURIComponent(filename)}`, { method: "DELETE" });
}

export function listBanners() {
  return request("/banners");
}

export function getBanner(id) {
  return request(`/banners/${id}`);
}

export function createBanner(data) {
  return request("/banners", jsonBody("POST", data));
}

export function updateBanner(id, data) {
  return request(`/banners/${id}`, jsonBody("PUT", data));
}

export function setBannerFlags(id, flags) {
  return request(`/banners/${id}/flags`, jsonBody("PATCH", flags));
}

export function reorderBanners(order) {
  return request("/banners/reorder", jsonBody("PATCH", { order }));
}

export function deleteBanner(id) {
  return request(`/banners/${id}`, { method: "DELETE" });
}

export function uploadBannerMedia(id, file) {
  const formData = new FormData();
  formData.append("media", file);
  return request(`/banners/${id}/media`, { method: "POST", body: formData });
}

export function deleteBannerMedia(id) {
  return request(`/banners/${id}/media`, { method: "DELETE" });
}

export function uploadBannerPoster(id, file) {
  const formData = new FormData();
  formData.append("poster", file);
  return request(`/banners/${id}/poster`, { method: "POST", body: formData });
}

function qs(params = {}) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") search.set(k, v);
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

// ---- Account -------------------------------------------------------------

export function changePassword(currentPassword, newPassword) {
  return request("/me/password", jsonBody("PUT", { currentPassword, newPassword }));
}

// ---- Staff ---------------------------------------------------------------

export function listStaff(params) {
  return request(`/staff${qs(params)}`);
}

export function createStaff(data) {
  return request("/staff", jsonBody("POST", data));
}

export function updateStaff(id, data) {
  return request(`/staff/${id}`, jsonBody("PUT", data));
}

// ---- CRM -----------------------------------------------------------------

export function getCrmBadges() {
  return request("/crm/badges");
}

export function getCrmDashboard(days) {
  return request(`/crm/dashboard${qs({ days })}`);
}

export function listContacts(params) {
  return request(`/contacts${qs(params)}`);
}

export function listContactTags() {
  return request("/contacts/tags");
}

export function contactsExportUrl(params) {
  return `${API_BASE}/contacts-export.csv${qs(params)}`;
}

export function getContact(id) {
  return request(`/contacts/${id}`);
}

export function createContact(data) {
  return request("/contacts", jsonBody("POST", data));
}

export function updateContact(id, data) {
  return request(`/contacts/${id}`, jsonBody("PUT", data));
}

export function deleteContact(id) {
  return request(`/contacts/${id}`, { method: "DELETE" });
}

export function addActivity(contactId, type, body) {
  return request(`/contacts/${contactId}/activities`, jsonBody("POST", { type, body }));
}

export function deleteActivity(id) {
  return request(`/activities/${id}`, { method: "DELETE" });
}

export function getPipeline(params) {
  return request(`/pipeline${qs(params)}`);
}

export function listTasks(params) {
  return request(`/tasks${qs(params)}`);
}

export function createTask(data) {
  return request("/tasks", jsonBody("POST", data));
}

export function updateTask(id, data) {
  return request(`/tasks/${id}`, jsonBody("PATCH", data));
}

export function deleteTask(id) {
  return request(`/tasks/${id}`, { method: "DELETE" });
}

// ---- CRM extras ------------------------------------------------------------

export function updateMe(data) {
  return request("/me", jsonBody("PUT", data));
}

export function getNotificationStatus() {
  return request("/notifications/status");
}

export function sendTestEmail(kind) {
  return request("/me/test-email", jsonBody("POST", { kind }));
}

export function listTemplates(params) {
  return request(`/templates${qs(params)}`);
}

export function createTemplate(data) {
  return request("/templates", jsonBody("POST", data));
}

export function updateTemplate(id, data) {
  return request(`/templates/${id}`, jsonBody("PUT", data));
}

export function deleteTemplate(id) {
  return request(`/templates/${id}`, { method: "DELETE" });
}

export function bulkContacts(ids, action, value) {
  return request("/contacts/bulk", jsonBody("POST", { ids, action, value }));
}

export function listDuplicates() {
  return request("/contacts/duplicates");
}

export function mergeContacts(targetId, sourceId) {
  return request(`/contacts/${targetId}/merge`, jsonBody("POST", { sourceId }));
}

export function getStoreSettings() {
  return request("/settings");
}

export function saveStoreSettings(data) {
  return request("/settings", jsonBody("PUT", data));
}

// ---- Product options & stock ------------------------------------------------

export function listVariants(productId) {
  return request(`/products/${productId}/variants`);
}

export function createVariant(productId, data) {
  return request(`/products/${productId}/variants`, jsonBody("POST", data));
}

export function updateVariant(id, data) {
  return request(`/variants/${id}`, jsonBody("PUT", data));
}

export function deleteVariant(id) {
  return request(`/variants/${id}`, { method: "DELETE" });
}

// ---- Website content ----------------------------------------------------------

export function getContentDoc(key) {
  return request(`/content/${encodeURIComponent(key)}`);
}

export function saveContentDoc(key, value) {
  return request(`/content/${encodeURIComponent(key)}`, jsonBody("PUT", { value }));
}

export function listContentRevisions(key) {
  return request(`/content/${encodeURIComponent(key)}/revisions`);
}

export function restoreContentRevision(key, id) {
  return request(`/content/${encodeURIComponent(key)}/revisions/${id}/restore`, { method: "POST" });
}

export function resetContentDoc(key) {
  return request(`/content/${encodeURIComponent(key)}/reset`, { method: "POST" });
}

export function listMedia() {
  return request("/media");
}

export function uploadMedia(file, alt) {
  const formData = new FormData();
  formData.append("image", file);
  if (alt) formData.append("alt", alt);
  return request("/media", { method: "POST", body: formData });
}

export function updateMedia(id, alt) {
  return request(`/media/${id}`, jsonBody("PUT", { alt }));
}

export function deleteMedia(id) {
  return request(`/media/${id}`, { method: "DELETE" });
}

// ---- Orders ----------------------------------------------------------------------

export function listOrders(params) {
  return request(`/orders${qs(params)}`);
}

export function getOrder(number) {
  return request(`/orders/${encodeURIComponent(number)}`);
}

export function orderAction(number, action, data) {
  return request(`/orders/${encodeURIComponent(number)}/${action}`, jsonBody("POST", data || {}));
}

export function orderLabel(number) {
  return request(`/orders/${encodeURIComponent(number)}/label`);
}

export function orderInvoiceUrl(number) {
  return `${API_BASE}/orders/${encodeURIComponent(number)}/invoice.pdf`;
}

export function listReturns(params) {
  return request(`/returns${qs(params)}`);
}

export function returnAction(id, action, data) {
  return request(`/returns/${id}/${action}`, jsonBody("POST", data || {}));
}

export function getSalesSummary(days) {
  return request(`/sales/summary${qs({ days })}`);
}

// ---- Offers, reviews ------------------------------------------------------------

export function listCoupons() {
  return request("/coupons");
}

export function createCoupon(data) {
  return request("/coupons", jsonBody("POST", data));
}

export function updateCoupon(id, data) {
  return request(`/coupons/${id}`, jsonBody("PUT", data));
}

export function deleteCoupon(id) {
  return request(`/coupons/${id}`, { method: "DELETE" });
}

export function listReviews(status) {
  return request(`/reviews?status=${encodeURIComponent(status)}`);
}

export function moderateReview(id, data) {
  return request(`/reviews/${id}`, jsonBody("PATCH", data));
}

export function deleteReview(id) {
  return request(`/reviews/${id}`, { method: "DELETE" });
}

// ---- Markets (currencies & shipping zones) ----

export function getMarkets() {
  return request("/markets");
}

export function saveMarketCurrencies(currencies) {
  return request("/markets/currencies", jsonBody("PUT", { currencies }));
}

export function saveShippingZones(zones) {
  return request("/markets/zones", jsonBody("PUT", { zones }));
}

export function liveRates() {
  return request("/markets/live-rates");
}
