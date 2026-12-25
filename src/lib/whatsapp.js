import { siteSetting } from "./siteConfig.js";

// wa.me link to the store's WhatsApp, or null when no number is configured.
export function storeWhatsAppUrl(text) {
  const number = siteSetting("whatsappNumber");
  if (!number) return null;
  return `https://wa.me/${number.replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
