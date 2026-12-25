// Store-wide config (WhatsApp number, social links, policy values, media
// address…). In production the server inlines it into the page as
// window.__SITE_CONFIG__; in development it's fetched once at start-up.
let config = { mediaBaseUrl: "", settings: {} };
let loaded = false;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The pages' content comes with the config, so a failed load would leave the
// site blank. Retry a few times (the server may be restarting or the database
// waking up) before giving up.
export async function loadSiteConfig() {
  if (typeof window !== "undefined" && window.__SITE_CONFIG__) {
    config = window.__SITE_CONFIG__;
    loaded = true;
    return config;
  }
  const delays = [0, 800, 1600, 3200, 5000];
  for (const delay of delays) {
    if (delay) await wait(delay);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch("/api/site-config", { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        config = await res.json();
        loaded = true;
        return config;
      }
    } catch {
      // try again
    }
  }
  return config;
}

// False when the store's settings and content couldn't be loaded at all.
export function siteConfigLoaded() {
  return loaded;
}

export function siteConfig() {
  return config;
}

export function siteSetting(key) {
  return config.settings?.[key] ?? null;
}

export function siteSettings() {
  return config.settings || {};
}

// Full URL for an uploaded file ("products/<slug>/a.jpg").
export function mediaUrl(key) {
  return `${config.mediaBaseUrl || ""}/${key}`;
}

// Which customer sign-in options are switched on: { google: clientId|null, phone: bool }.
export function siteConfigAuth() {
  return config.auth || { google: null, phone: false };
}

// Editable website content (Admin → Website): "page:home", "page:about",
// "page:handbags", "announcement", "faq".
export function siteContent(key) {
  return config.content?.[key] ?? null;
}
