import { listTemplates } from "../../lib/adminApi.js";

// Templates are shared by every WhatsApp button on the page — fetch once.
let templatesPromise = null;
export function loadTemplates({ refresh = false } = {}) {
  if (!templatesPromise || refresh) templatesPromise = listTemplates().catch(() => []);
  return templatesPromise;
}

export function fillTemplate(body, { contact, product, staffName }) {
  const first = contact?.name?.trim().split(/\s+/)[0] || "there";
  return body
    .replaceAll("{name}", first)
    .replaceAll("{product}", product || "bag")
    .replaceAll("{staff}", staffName)
    .replaceAll("{store}", "DIVELORA")
    .replace(/\s+([,.!?])/g, "$1");
}
