import "dotenv/config";

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const isProduction = process.env.NODE_ENV === "production";

export const env = {
  port: process.env.PORT || 4001,
  isProduction,
  isDev: !isProduction,
  // Serve the built storefront (dist/) from this server. On by default in
  // production; locally Vite serves the storefront instead.
  serveClient: process.env.SERVE_CLIENT ? process.env.SERVE_CLIENT === "true" : isProduction,
  // Public origin of the site as visitors see it — the API server itself
  // usually sits behind a proxy/CDN or on a different host in production, so
  // req.protocol/req.get('host') would resolve to the wrong (internal) origin.
  siteUrl: (process.env.SITE_URL || "http://localhost:5173").replace(/\/$/, ""),
  // Number of reverse-proxy hops in front of the API (0 = none / local dev).
  trustProxy: Number.parseInt(process.env.TRUST_PROXY || "0", 10) || 0,
  db: {
    host: required("DB_HOST"),
    user: required("DB_USER"),
    password: required("DB_PASSWORD"),
    name: required("DB_NAME"),
  },
  jwtSecret: required("JWT_SECRET"),
  // Outgoing email (any SMTP provider: Amazon SES, Resend, Zoho, Gmail…).
  // Leave SMTP_HOST empty to disable — emails are then only logged.
  mail: {
    host: process.env.SMTP_HOST || "",
    port: Number.parseInt(process.env.SMTP_PORT || "587", 10),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.MAIL_FROM || "DIVELORA CRM <no-reply@localhost>",
  },
  // Where uploaded product/banner media lives. "local" writes to UPLOADS_DIR
  // (default: the project's public/ folder, which Vite serves in dev and the
  // API serves in production). "s3" uses any S3-compatible bucket
  // (Amazon S3, Cloudflare R2) and MEDIA_BASE_URL as the public address.
  storage: {
    driver: process.env.STORAGE_DRIVER === "s3" ? "s3" : "local",
    uploadsDir: process.env.UPLOADS_DIR || "",
    mediaBaseUrl: (process.env.MEDIA_BASE_URL || "").replace(/\/$/, ""),
    s3: {
      bucket: process.env.S3_BUCKET || "",
      region: process.env.S3_REGION || "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
    },
  },
  // Customer login options. Each is switched on by its settings.
  auth: {
    // Google Sign-In "Web client ID" from Google Cloud Console.
    googleClientId: process.env.GOOGLE_CLIENT_ID || "",
    // MSG91 for SMS login codes (template must contain the ##OTP## variable).
    msg91AuthKey: process.env.MSG91_AUTH_KEY || "",
    msg91TemplateId: process.env.MSG91_OTP_TEMPLATE_ID || "",
  },
  // Online payments (Razorpay). Test keys start rzp_test_, live keys rzp_live_.
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || "",
    keySecret: process.env.RAZORPAY_KEY_SECRET || "",
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",
  },
  // Shiprocket courier aggregator (API user from Shiprocket → Settings → API).
  shiprocket: {
    email: process.env.SHIPROCKET_EMAIL || "",
    password: process.env.SHIPROCKET_PASSWORD || "",
    pickupLocation: process.env.SHIPROCKET_PICKUP_LOCATION || "Primary",
    // Shared secret Shiprocket sends with tracking webhooks (x-api-key header).
    webhookToken: process.env.SHIPROCKET_WEBHOOK_TOKEN || "",
  },
  // Development only: a pretend payment gateway so checkout can be tested
  // without Razorpay keys. Never available in production.
  fakePayments: !isProduction && process.env.FAKE_PAYMENTS !== "false",
  // Hour (India time, 0-23) the daily follow-up summary is emailed.
  digestHour: Math.min(23, Math.max(0, Number.parseInt(process.env.DIGEST_HOUR_IST || "9", 10) || 9)),
  admin: {
    username: required("ADMIN_USERNAME"),
    passwordHash: required("ADMIN_PASSWORD_HASH"),
  },
};
