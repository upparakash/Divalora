import { storeWhatsAppUrl } from "../lib/whatsapp.js";
import { trackEvent } from "../lib/analytics.js";
import "./WhatsAppButton.css";

const ICON =
  "M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1-.2.3-.8.9-.9 1.1-.2.2-.3.2-.6.1-.3-.1-1.2-.5-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.3zM12 21.8a9.8 9.8 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 1 1 12 21.8zm8.4-18.2A11.8 11.8 0 0 0 1.7 17.8L0 24l6.3-1.7a11.8 11.8 0 0 0 5.7 1.5A11.8 11.8 0 0 0 20.4 3.6z";

export function WhatsAppIcon({ size = 20 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={ICON} fill="currentColor" />
    </svg>
  );
}

// Floating "Chat with us" button, bottom-right on every storefront page.
// Hidden entirely until a WhatsApp number is set in Admin → Store settings.
export default function WhatsAppButton() {
  const url = storeWhatsAppUrl("Hello DIVELORA, I'd like some help choosing a bag.");
  if (!url) return null;
  return (
    <a
      className="wa-fab"
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat with DIVELORA on WhatsApp"
      onClick={() => trackEvent("whatsapp_click", { location: "floating_button" })}
    >
      <WhatsAppIcon size={26} />
      <span className="wa-fab__label">Chat with us</span>
    </a>
  );
}
