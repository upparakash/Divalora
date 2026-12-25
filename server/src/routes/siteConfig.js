import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getPublicSettings, getSettings, updateSettings } from "../services/settings.js";
import { mediaBaseUrl } from "../services/storage.js";
import { authOptions } from "./account.js";
import { getAllContent } from "../services/content.js";
import { assistantConfigured } from "../services/assistant.js";
import { requireAdminAuth, requireRole } from "../middleware/requireAdminAuth.js";
import { publicMarkets, shipsTo, getMarketConfig, saveCurrencies, saveZones, fetchLiveRates } from "../services/markets.js";
import { CURRENCIES, ROUNDING_RULES } from "../utils/currencies.js";

export const siteConfigRouter = Router();

// What the storefront needs at start-up. In production the server also
// inlines this into the HTML (see services/renderPage.js) so there's no
// extra round trip.
export async function buildSiteConfig() {
  return { mediaBaseUrl: mediaBaseUrl(), settings: await getPublicSettings(), auth: authOptions(), content: await getAllContent(), assistant: assistantConfigured(), markets: await publicMarkets() };
}

siteConfigRouter.get(
  "/site-config",
  asyncHandler(async (_req, res) => {
    res.set("Cache-Control", "public, max-age=60");
    res.json(await buildSiteConfig());
  })
);

// The shopper's market as the server sees it: from the X-Country / X-Currency
// headers, or (first visit) the offline IP lookup. Never cached.
siteConfigRouter.get(
  "/market",
  asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    const m = req.market;
    res.json({ country: m.country, currency: m.code, detected: m.detected, shipsHere: await shipsTo(m.country) });
  })
);

siteConfigRouter.get(
  "/admin/settings",
  requireAdminAuth,
  requireRole("owner", "manager"),
  asyncHandler(async (_req, res) => {
    res.json(await getSettings());
  })
);

siteConfigRouter.put(
  "/admin/settings",
  requireAdminAuth,
  requireRole("owner", "manager"),
  asyncHandler(async (req, res) => {
    const { settings, errors } = await updateSettings(req.body);
    if (errors) return res.status(400).json({ error: "Please fix the highlighted fields", fields: errors });
    res.json(settings);
  })
);

// ---- Markets (Admin → Markets): currencies and shipping zones ----------------------------

const marketsAdmin = [requireAdminAuth, requireRole("owner", "manager")];

async function marketsJson() {
  const cfg = await getMarketConfig();
  return {
    currencies: Object.entries(cfg.currencies).map(([code, c]) => ({ code, name: CURRENCIES[code].name, symbol: CURRENCIES[code].symbol, decimals: CURRENCIES[code].decimals, defaultRate: CURRENCIES[code].rate, ...c })),
    roundingRules: ROUNDING_RULES,
    zones: cfg.zones,
    ratesUpdatedAt: cfg.ratesUpdatedAt,
    settings: await getSettings(),
  };
}

siteConfigRouter.get(
  "/admin/markets",
  ...marketsAdmin,
  asyncHandler(async (_req, res) => {
    res.json(await marketsJson());
  })
);

siteConfigRouter.put(
  "/admin/markets/currencies",
  ...marketsAdmin,
  asyncHandler(async (req, res) => {
    const { errors } = await saveCurrencies(req.body?.currencies);
    if (errors) return res.status(400).json({ error: "Please fix the highlighted currencies", fields: errors });
    res.json(await marketsJson());
  })
);

siteConfigRouter.put(
  "/admin/markets/zones",
  ...marketsAdmin,
  asyncHandler(async (req, res) => {
    const { errors } = await saveZones(req.body?.zones);
    if (errors) return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
    res.json(await marketsJson());
  })
);

// Suggests today's rates (the admin reviews them, then saves). Only the
// currency list is sent to the public FX service.
siteConfigRouter.get(
  "/admin/markets/live-rates",
  ...marketsAdmin,
  asyncHandler(async (_req, res) => {
    try {
      res.json({ rates: await fetchLiveRates() });
    } catch (err) {
      res.status(502).json({ error: err.message });
    }
  })
);
