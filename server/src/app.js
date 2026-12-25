import { marketMiddleware } from "./services/markets.js";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import compression from "compression";
import helmet from "helmet";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { env } from "./config/env.js";
import { healthRouter } from "./routes/health.js";
import { productsRouter } from "./routes/products.js";
import { categoriesRouter } from "./routes/categories.js";
import { searchRouter } from "./routes/search.js";
import { sitemapRouter } from "./routes/sitemap.js";
import { bannersRouter } from "./routes/banners.js";
import { adminAuthRouter } from "./routes/adminAuth.js";
import { adminRouter } from "./routes/admin.js";
import { adminBannersRouter } from "./routes/adminBanners.js";
import { leadsRouter } from "./routes/leads.js";
import { siteConfigRouter } from "./routes/siteConfig.js";
import { clientErrorsRouter } from "./routes/clientErrors.js";
import { accountRouter } from "./routes/account.js";
import { shopRouter } from "./routes/shop.js";
import { adminVariantsRouter } from "./routes/adminVariants.js";
import { adminContentRouter } from "./routes/adminContent.js";
import { checkoutRouter } from "./routes/checkout.js";
import { adminOrdersRouter } from "./routes/adminOrders.js";
import { staffRouter } from "./routes/crm/staff.js";
import { contactsRouter } from "./routes/crm/contacts.js";
import { tasksRouter } from "./routes/crm/tasks.js";
import { dashboardRouter } from "./routes/crm/dashboard.js";
import { templatesRouter } from "./routes/crm/templates.js";
import { engagementRouter } from "./routes/engagement.js";
import { assistantRouter } from "./routes/assistant.js";
import { adminEngagementRouter } from "./routes/adminEngagement.js";
import { requireAdminAuth, requireRole } from "./middleware/requireAdminAuth.js";
import { DIST_DIR } from "./config/paths.js";
import { localUploadsDir } from "./services/storage.js";
import { renderPage } from "./services/renderPage.js";

export const app = express();

// Behind a reverse proxy / load balancer in production, rate limits need the
// real visitor IP from X-Forwarded-For. Set TRUST_PROXY to the number of
// proxy hops (usually 1). Left off locally so the header can't be spoofed.
if (env.trustProxy) app.set("trust proxy", env.trustProxy);

app.disable("x-powered-by");

// Per-request nonce so the one inline <script> the server writes into the
// page (the site config) is allowed, while any injected script is not.
app.use((_req, res, next) => {
  res.locals.cspNonce = crypto.randomBytes(16).toString("base64");
  next();
});

const mediaOrigin = env.storage.mediaBaseUrl ? new URL(env.storage.mediaBaseUrl).origin : null;
// Google Sign-In loads a script, styles and an iframe from accounts.google.com.
const google = env.auth.googleClientId ? ["https://accounts.google.com"] : [];
// Razorpay Checkout opens its payment window from these hosts.
const razorpay = env.razorpay.keyId ? ["https://checkout.razorpay.com", "https://api.razorpay.com"] : [];
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", (_req, res) => `'nonce-${res.locals.cspNonce}'`, "https://www.googletagmanager.com", ...google, ...razorpay],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", ...google],
        frameSrc: ["'self'", ...google, ...razorpay],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:", ...(razorpay.length ? ["https://*.razorpay.com"] : []), "https://*.google-analytics.com", "https://*.googletagmanager.com", ...(mediaOrigin ? [mediaOrigin] : [])],
        mediaSrc: ["'self'", "blob:", ...(mediaOrigin ? [mediaOrigin] : [])],
        connectSrc: ["'self'", "https://*.google-analytics.com", "https://*.analytics.google.com", "https://*.googletagmanager.com", ...google, ...(razorpay.length ? ["https://*.razorpay.com"] : [])],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: env.isProduction ? [] : null,
      },
    },
    // The storefront links out to wa.me etc.; keep referrers to our origin only.
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    // Only send HSTS in production (it would pin localhost to HTTPS).
    strictTransportSecurity: env.isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
  })
);
app.use(compression());
// The storefront and admin call the API from the site's own origin (via the
// Vite proxy locally, or the same domain in production), so only that origin
// is allowed to make credentialed cross-origin calls.
app.use(cors({ origin: env.siteUrl, credentials: true }));
// Webhooks are verified against the exact bytes received, so they get the
// raw body (and express.json below skips them).
app.use("/api/webhooks", express.raw({ type: "*/*", limit: "1mb" }));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
// Shopper country + currency for every API request (req.market).
app.use("/api", marketMiddleware);

app.use("/api", healthRouter);
app.use("/api", productsRouter);
app.use("/api", categoriesRouter);
app.use("/api", searchRouter);
app.use("/api", sitemapRouter);
app.use("/api", bannersRouter);
app.use("/api", leadsRouter);
app.use("/api", clientErrorsRouter);
app.use("/api", accountRouter); // customer accounts (own session cookie)
app.use("/api", shopRouter); // wishlist, bag, order requests, stock alerts
app.use("/api", checkoutRouter); // checkout, my orders, payment & shipping webhooks
app.use("/api", engagementRouter); // reviews, likes, bag recommendations, scratch cards
app.use("/api", assistantRouter); // AI shopping assistant (streams replies)
app.use("/api", siteConfigRouter); // /site-config public; /admin/settings guards itself
app.use("/api", adminAuthRouter); // /admin/login, /admin/logout, /admin/me — not protected as a group; /me guards itself

// Everything below requires a signed-in staff member. ORDER MATTERS: these
// routers are all mounted at /api, so a role gate runs for every request
// that reaches it. The CRM (open to every role) is mounted first; the
// catalogue routers, gated to owner/manager, come after it.
app.use("/api", requireAdminAuth);
app.use("/api", staffRouter);
app.use("/api", contactsRouter);
app.use("/api", tasksRouter);
app.use("/api", dashboardRouter);
app.use("/api", adminOrdersRouter); // view: all roles; changes: owner/manager (checked inside)
app.use("/api", templatesRouter);
app.use("/api", adminEngagementRouter); // offers & reviews: owner/manager (checked inside); map: all roles
app.use("/api", requireRole("owner", "manager"), adminRouter);
app.use("/api", requireRole("owner", "manager"), adminBannersRouter);
app.use("/api", requireRole("owner", "manager"), adminVariantsRouter);
app.use("/api", requireRole("owner", "manager"), adminContentRouter);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Production: this server also serves the storefront and uploaded media.
if (env.serveClient) {
  if (!fs.existsSync(path.join(DIST_DIR, "index.html"))) {
    console.warn("SERVE_CLIENT is on but dist/index.html is missing — run `npm run build` first.");
  }
  // Hashed build files never change, so browsers may cache them for a year.
  app.use("/assets", express.static(path.join(DIST_DIR, "assets"), { immutable: true, maxAge: "1y", index: false }));
  // Uploaded product/banner media (local storage driver); names are unique per upload.
  if (env.storage.driver === "local") {
    for (const dir of ["products", "banners", "content"]) {
      app.use(`/${dir}`, express.static(path.join(localUploadsDir(), dir), { immutable: true, maxAge: "1y", index: false, fallthrough: false }));
    }
  }
  app.use("/", sitemapRouter); // /sitemap.xml and /robots.txt at the site root
  app.use(express.static(DIST_DIR, { index: false, maxAge: "1d" }));
  app.get(/^\/(?!api\/).*/, renderPage);
}

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((err, req, res, _next) => {
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Request is too large" });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON" });
  }
  // e.g. a missing static file (express.static with fallthrough: false).
  const status = err.status || err.statusCode;
  if (status >= 400 && status < 500) {
    return res.status(status).json({ error: status === 404 ? "Not found" : "Bad request" });
  }
  console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: "Internal server error" });
});
