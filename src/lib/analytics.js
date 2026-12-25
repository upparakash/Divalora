import { siteSetting } from "./siteConfig.js";

// Cookie / local-storage consent, and Google Analytics 4 (loaded only after the
// visitor allows analytics in the cookie banner or preference centre).
//
// Stored under CONSENT_KEY as JSON:
//   { v: 2, necessary: true, analytics: bool, functional: bool, marketing: false, at: ISO }
// Older builds stored the plain strings "granted" / "denied"; those are read as
// granted = analytics + functional on, denied = both off.
const CONSENT_KEY = "divelora_cookie_consent";
const VERSION = 2;
let loaded = false;

export const CONSENT_CATEGORIES = ["necessary", "functional", "analytics", "marketing"];

export function analyticsAvailable() {
  return Boolean(siteSetting("gaMeasurementId"));
}

function normalize(raw) {
  if (!raw) return null;
  if (raw === "granted" || raw === "denied") {
    const on = raw === "granted";
    return { v: VERSION, necessary: true, analytics: on, functional: on, marketing: false, at: null };
  }
  try {
    const c = JSON.parse(raw);
    if (!c || typeof c !== "object") return null;
    return {
      v: VERSION,
      necessary: true,
      analytics: Boolean(c.analytics),
      functional: Boolean(c.functional),
      marketing: false, // Not used at present.
      at: typeof c.at === "string" ? c.at : null,
    };
  } catch {
    return null;
  }
}

// The visitor's saved choice, or null if they haven't chosen yet.
export function getConsent() {
  try {
    return normalize(localStorage.getItem(CONSENT_KEY));
  } catch {
    return null;
  }
}

// True if storage/cookies of this category may be used. "necessary" is always
// allowed; everything else is off until the visitor opts in.
export function hasConsent(category) {
  if (category === "necessary") return true;
  const c = getConsent();
  if (!c) return false;
  return Boolean(c[category]);
}

// Save a choice. Accepts an object ({ analytics, functional }) or the legacy
// strings "granted" / "denied". Dispatches window "cookies:changed".
export function setConsent(value) {
  let next;
  if (value === "granted" || value === "denied") next = normalize(value);
  else next = normalize(JSON.stringify(value || {}));
  next.at = new Date().toISOString();
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(next));
  } catch {
    // Private mode: the choice just isn't remembered.
  }
  if (next.analytics) {
    if (loaded) window.gtag?.("consent", "update", { analytics_storage: "granted" });
    else loadAnalytics();
  } else if (loaded) {
    // Stop further collection for this visit; the script itself stays loaded.
    window.gtag?.("consent", "update", { analytics_storage: "denied" });
  }
  try {
    window.dispatchEvent(new CustomEvent("cookies:changed", { detail: next }));
  } catch {
    // Non-browser environment.
  }
  return next;
}

// Opens the cookie preference centre (rendered by CookieConsent).
export function openCookiePreferences() {
  window.dispatchEvent(new CustomEvent("cookies:open"));
}

export function loadAnalytics() {
  const id = siteSetting("gaMeasurementId");
  if (!id || loaded || !hasConsent("analytics")) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  window.gtag("js", new Date());
  // Page views are sent by trackPageView on every route change.
  window.gtag("config", id, { send_page_view: false, anonymize_ip: true });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(script);
}

function collecting() {
  return loaded && hasConsent("analytics");
}

export function trackPageView(path) {
  if (!collecting()) return;
  window.gtag("event", "page_view", { page_path: path, page_location: window.location.href, page_title: document.title });
}

export function trackEvent(name, params = {}) {
  if (!collecting()) return;
  window.gtag("event", name, params);
}
