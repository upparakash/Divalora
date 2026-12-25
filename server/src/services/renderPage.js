import fs from "fs/promises";
import path from "path";
import { env } from "../config/env.js";
import { DIST_DIR } from "../config/paths.js";
import { Product } from "../models/index.js";
import { getPublicSettings } from "./settings.js";
import { mediaBaseUrl } from "./storage.js";
import { authOptions } from "../routes/account.js";
import { getAllContent } from "./content.js";

// Serves the built storefront's index.html for every page route, with that
// page's <title>, description, social-preview tags, canonical URL and
// structured data written in, plus the site config inlined. Crawlers and link
// previews (WhatsApp, Facebook, X) see the right content without running JS.
// Tags carry data-ssr so the app removes them once React takes over
// (src/main.jsx), avoiding duplicate <title>s.

const CATEGORY_LABELS = {
  totes: "Totes",
  "shoulder-bags": "Shoulder Bags",
  "top-handle": "Top Handle",
  crossbody: "Crossbody",
  "mini-bags": "Mini Bags",
  clutches: "Clutches",
  travel: "Travel",
  wallets: "Wallets & Small Leather Goods",
};
const CATEGORY_DB = {
  totes: "Tote",
  "shoulder-bags": "Shoulder Bag",
  "top-handle": "Top Handle",
  crossbody: "Crossbody",
  "mini-bags": "Mini Bag",
  clutches: "Clutch",
  travel: "Travel",
  wallets: "Wallet",
};

const STATIC_PAGES = {
  "/": { title: null, description: "Discover the DIVELORA handbag collection — luxury leather handbags." },
  "/handbags": { title: "Handbags", description: "Shop the DIVELORA handbag collection — totes, shoulder bags, top handles, clutches and more." },
  "/about": { title: "Our Story", description: "The story and craftsmanship behind DIVELORA handbags." },
  "/contact": { title: "Contact Us", description: "Get in touch with DIVELORA Client Services for product advice, orders, care and repairs." },
  "/faq": { title: "Frequently Asked Questions", description: "Answers to common questions about DIVELORA handbags, ordering, delivery and care." },
  "/policies/shipping": { title: "Shipping & Delivery", description: "How DIVELORA ships across India — dispatch times, delivery charges and tracking." },
  "/policies/returns": { title: "Returns & Exchanges", description: "DIVELORA's returns and exchange policy for handbags purchased in India." },
  "/policies/privacy": { title: "Privacy Policy", description: "How DIVELORA collects, uses and protects your personal information." },
  "/policies/terms": { title: "Terms & Conditions", description: "The terms that apply when you use the DIVELORA website." },
  "/policies/care": { title: "Care Guide", description: "How to care for your DIVELORA leather handbag so it lasts for years." },
};

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// JSON safe to place inside <script>.
const jsonForScript = (v) =>
  JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

let templatePromise = null;
function template() {
  if (!templatePromise || env.isDev) templatePromise = fs.readFile(path.join(DIST_DIR, "index.html"), "utf8");
  return templatePromise;
}

function absoluteMedia(key) {
  const base = mediaBaseUrl() || env.siteUrl;
  return `${base}/${key}`;
}

function productJsonLd(p) {
  const images = (p.images || []).map((f) => absoluteMedia(`products/${p.slug}/${f}`));
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    sku: p.styleCode,
    mpn: p.styleCode,
    description: p.description || undefined,
    image: images.length ? images : undefined,
    category: p.category,
    color: p.colorway || undefined,
    material: p.material || undefined,
    brand: { "@type": "Brand", name: "DIVELORA" },
    aggregateRating:
      p.ratingCount > 0
        ? { "@type": "AggregateRating", ratingValue: Number(p.ratingAvg).toFixed(1), reviewCount: p.ratingCount, bestRating: 5, worstRating: 1 }
        : undefined,
    offers: p.priceOnRequest ? undefined : {
      "@type": "Offer",
      url: `${env.siteUrl}/product/${p.slug}`,
      priceCurrency: p.currency,
      price: Number(p.price).toFixed(2),
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };
}

// Works out the page's meta tags and HTTP status from its path.
async function describe(pathname) {
  const clean = pathname.replace(/\/+$/, "") || "/";

  if (clean.startsWith("/admin")) return { status: 200, title: "Staff Sign In", noindex: true };
  if (clean === "/search") return { status: 200, title: "Search", noindex: true };
  const pageKey = { "/": "page:home", "/about": "page:about", "/handbags": "page:handbags" }[clean];
  if (pageKey) {
    const { seo } = (await getAllContent())[pageKey];
    return { status: 200, ...STATIC_PAGES[clean], title: clean === "/" ? seo.title || null : seo.title || STATIC_PAGES[clean].title, description: seo.description || STATIC_PAGES[clean].description };
  }
  if (STATIC_PAGES[clean]) return { status: 200, ...STATIC_PAGES[clean] };

  const cat = /^\/handbags\/([a-z-]+)$/.exec(clean);
  if (cat && CATEGORY_LABELS[cat[1]]) {
    return {
      status: 200,
      title: `${CATEGORY_LABELS[cat[1]]} — Handbags`,
      description: `Shop DIVELORA ${CATEGORY_LABELS[cat[1]].toLowerCase()} — luxury leather handbags.`,
      category: CATEGORY_DB[cat[1]],
    };
  }

  const prod = /^\/product\/([a-z0-9-]+)$/.exec(clean);
  if (prod) {
    const p = await Product.findOne({ where: { slug: prod[1], isActive: true } });
    if (!p) return { status: 404, title: "Page Not Found", noindex: true };
    return {
      status: 200,
      title: p.name,
      description: p.description || `${p.name} — ${p.category} by DIVELORA.`,
      image: p.images?.length ? absoluteMedia(`products/${p.slug}/${p.images[0]}`) : null,
      type: "product",
      jsonLd: productJsonLd(p),
    };
  }

  return { status: 404, title: "Page Not Found", noindex: true };
}

export async function renderPage(req, res, next) {
  try {
    const [html, meta, settings, content] = await Promise.all([template(), describe(req.path), getPublicSettings(), getAllContent()]);
    const fullTitle = meta.title ? `${meta.title} | DIVELORA` : "DIVELORA — Luxury Leather Handbags";
    const url = `${env.siteUrl}${req.path === "/" ? "" : req.path.replace(/\/+$/, "")}`;
    const image = meta.image || `${env.siteUrl}/editorial/hero-zebra.jpg`;

    const tags = [
      `<title data-ssr>${esc(fullTitle)}</title>`,
      meta.description && `<meta data-ssr name="description" content="${esc(meta.description)}">`,
      meta.noindex ? `<meta data-ssr name="robots" content="noindex">` : `<link data-ssr rel="canonical" href="${esc(url)}">`,
      `<meta data-ssr property="og:site_name" content="DIVELORA">`,
      `<meta data-ssr property="og:title" content="${esc(fullTitle)}">`,
      meta.description && `<meta data-ssr property="og:description" content="${esc(meta.description)}">`,
      `<meta data-ssr property="og:type" content="${meta.type || "website"}">`,
      `<meta data-ssr property="og:url" content="${esc(url)}">`,
      `<meta data-ssr property="og:image" content="${esc(image)}">`,
      `<meta data-ssr name="twitter:card" content="summary_large_image">`,
      meta.jsonLd && `<script data-ssr type="application/ld+json">${jsonForScript(meta.jsonLd)}</script>`,
      `<script nonce="${res.locals.cspNonce}">window.__SITE_CONFIG__=${jsonForScript({ mediaBaseUrl: mediaBaseUrl(), settings, auth: authOptions(), content })}</script>`,
    ]
      .filter(Boolean)
      .join("\n    ");

    const out = html
      .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
      .replace(/<meta name="description"[^>]*>\s*/i, "")
      .replace("</head>", `    ${tags}\n  </head>`);

    res.status(meta.status);
    res.set("Cache-Control", "no-cache");
    res.type("html").send(out);
  } catch (err) {
    next(err);
  }
}
