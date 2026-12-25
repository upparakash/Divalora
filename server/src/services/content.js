import { Content, ContentRevision } from "../models/index.js";

// ---------------------------------------------------------------------------
// Editable website content. Each key holds one JSON document. Until staff
// edit a document, the DEFAULTS below (the site's original wording) are used.
// Every save is validated against the schema here — unknown fields are
// dropped, text is length-limited, links must be site paths or https URLs,
// and images must be site files or library uploads.
// ---------------------------------------------------------------------------

const img = (src, alt = "") => ({ src, alt });

const DEFAULTS = {
  "page:home": {
    seo: {
      title: "Designer Handbags & Leather Goods",
      description: "Discover DIVELORA: leather handbags in bold colour, finished with signature charms and twilly scarves. Totes, shoulder bags, top handles and small leather goods.",
    },
    sections: [
      {
        id: "hero",
        type: "hero",
        visible: true,
        eyebrow: "Fall / Winter 2026",
        title: "Crafted Rarity, Carried Daily",
        subtitle: "Discover DIVELORA: woven, pebbled and croc-embossed leathers in bold colour, each finished with signature charms and a twilly scarf.",
        ctaLabel: "Discover the Collection",
        ctaLink: "/handbags",
        tone: "charcoal",
        image: img("/editorial/hero-zebra.webp"),
      },
      {
        id: "categories",
        type: "categoryTiles",
        visible: true,
        heading: "Shop by Category",
        subheading: "One house, one craft — explore the silhouettes that define the DIVELORA handbag this season.",
        tiles: [
          { title: "Totes", caption: "Structured Leather", link: "/handbags/totes", image: img("/editorial/totes.webp") },
          { title: "Shoulder Bags", caption: "Everyday Carry", link: "/handbags/shoulder-bags", image: img("/editorial/shoulder-bags.webp") },
          { title: "Top Handle", caption: "The Icons", link: "/handbags/top-handle", image: img("/editorial/top-handle.webp") },
        ],
      },
      { id: "featured", type: "featuredProducts", visible: true, eyebrow: "The New Season", heading: "The Season's Edit", source: "featured", limit: 4, layout: "slider", tabs: true },
      {
        id: "galleria",
        type: "editorial",
        visible: true,
        eyebrow: "The Icons",
        title: "Dressed in Charms",
        body: "Every DIVELORA bag arrives dressed: a printed twilly scarf and a cluster of charms (coins, pearls, flowers and stars) chosen to suit its colour. Wear them as they come, or make them your own.",
        ctaLabel: "Explore Handbags",
        ctaLink: "/handbags",
        image: img("/editorial/galleria.webp"),
        imageSide: "left",
        tone: "gold",
      },
      {
        id: "atelier",
        type: "editorial",
        visible: true,
        eyebrow: "Atelier",
        title: "Made by Hand, Meant to Last",
        body: "Woven, pebbled, croc-embossed or printed, each DIVELORA leather is chosen for its colour and character and finished with hardware made to last. These bags are designed to be carried every day and loved for years.",
        ctaLabel: "Discover the Maison",
        ctaLink: "/about",
        image: img("/editorial/atelier-interior.webp"),
        imageSide: "right",
        tone: "line",
      },
    ],
  },
  "page:about": {
    seo: {
      title: "The Maison",
      description: "DIVELORA makes handbags and small leather goods in bold colour, finished with signature charms and twilly scarves.",
    },
    sections: [
      {
        id: "hero",
        type: "hero",
        visible: true,
        eyebrow: "The Maison",
        title: "Colour, Craft and Character",
        subtitle: "DIVELORA was founded on a simple belief: that rarity is not an accident, it is made by hand.",
        ctaLabel: "",
        ctaLink: "",
        tone: "ink",
        image: img("/editorial/hero-zebra.webp"),
      },
      {
        id: "story",
        type: "text",
        visible: true,
        eyebrow: "Our Story",
        heading: "Our Story",
        body: "DIVELORA began with a simple idea: a handbag can be joyful and refined at the same time. Our designs pair saturated colour with considered shapes, from woven crescents and drawstring hobos to structured top handles. Each one is finished with the charms and twilly scarves that have become our signature.",
      },
      {
        id: "pillars",
        type: "pillars",
        visible: true,
        items: [
          { title: "Colour", body: "From sunflower yellow to cobalt checkerboard, colour is where every DIVELORA design begins." },
          { title: "Craft", body: "Woven, pebbled, croc-embossed and printed leathers, finished with hardware chosen to last and inspected before every piece leaves us." },
          { title: "Character", body: "Charms, pearls and twilly scarves come with every bag. They're small details that make each piece feel personal." },
        ],
      },
      {
        id: "ateliers",
        type: "editorial",
        visible: true,
        eyebrow: "Ateliers",
        title: "Where Every Piece Begins",
        body: "Our artisans train for years before a single stitch bears the DIVELORA name — a standard of quality we have never compromised, regardless of scale.",
        ctaLabel: "",
        ctaLink: "",
        image: img("/editorial/mint-tote.webp"),
        imageSide: "left",
        tone: "charcoal",
      },
      {
        id: "sustainability",
        type: "editorial",
        visible: false,
        eyebrow: "Sustainability",
        title: "Craft Without Compromise",
        body: "Tell your sustainability story here: materials, partners and packaging. Hidden until it's written.",
        ctaLabel: "",
        ctaLink: "",
        image: img("/editorial/hero-green.webp"),
        imageSide: "right",
        tone: "cream",
      },
      { id: "quote", type: "quote", visible: true, text: "Luxury is not what you add. It is what you dare to leave out.", cite: "Founding Design Philosophy, DIVELORA" },
    ],
  },
  "page:handbags": {
    seo: {
      title: "Handbags",
      description: "Shop DIVELORA handbags: totes, shoulder bags, top handles, minis and phone wallets in bold colour, finished with signature charms.",
    },
    hero: {
      eyebrow: "Bags & Accessories",
      title: "Leather Goods, Fall / Winter 2026",
      subtitle: "Totes, shoulder bags, top handles, minis and phone wallets in bold colour.",
      tone: "gold",
      image: img("/editorial/hero-green.webp"),
    },
    intro: {
      eyebrow: "The Selection",
      body: "Woven, pebbled, croc-embossed and printed leathers, each finished with the charms and twilly scarf that make a DIVELORA bag.",
    },
  },
  announcement: { enabled: false, text: "Complimentary delivery across India", link: "", linkLabel: "" },
  // Welcome pop-up after sign-in. "scratch" shows the scratch card when a
  // scratch-card campaign is running (Admin → Offers), otherwise falls back
  // to the newsletter sign-up.
  popup: {
    enabled: true,
    mode: "scratch",
    eyebrow: "A welcome gift",
    title: "Something rare, just for you",
    body: "Scratch the card to reveal a private code for your next DIVELORA piece.",
    ctaLabel: "Discover the collection",
    ctaLink: "/handbags",
    image: img("/editorial/galleria.webp"),
    delaySeconds: 3,
    showAgainDays: 7,
  },
  // Automatic bag offer with the "add ₹X more" prompt.
  cartOffer: { enabled: true, percent: 20, threshold: 50000, nudgeWithin: 0, maxDiscount: 0 },
  // AI shopping assistant (needs ANTHROPIC_API_KEY on the server).
  assistant: {
    enabled: true,
    name: "Lora",
    greeting: "Hello, I'm Lora, your DIVELORA style advisor. How may I help you today?",
    suggestions: ["Help me choose a bag", "Delivery & returns", "Track my order", "Care for my leather"],
  },
  faq: {
    items: [
      { q: "How do I buy a DIVELORA bag?", a: "Add it to your bag and choose \"Request This Order\", or use \"Enquire About This Bag\" on any product. A Client Advisor will confirm availability, delivery and payment with you." },
      { q: "Are prices inclusive of GST?", a: "Yes — prices shown are in Indian Rupees and include applicable taxes unless stated otherwise." },
      { q: "Do you deliver across India?", a: "Yes. See Shipping & Delivery for dispatch times and charges." },
      { q: "Can I return or exchange my bag?", a: "See Returns & Exchanges for the full policy, including the return window and conditions." },
      { q: "Will my bag look exactly like the photos?", a: "Our photographs are true to the product, but natural leather means each piece has its own grain and slight variations — part of what makes it yours." },
      { q: "How should I care for my bag?", a: "Our Care Guide covers everyday care, storage and what to do if it gets wet." },
      { q: "Is my bag authentic?", a: "Every DIVELORA piece comes with its dust bag, box and authenticity card. Buy only from DIVELORA or our authorised partners." },
    ],
  },
};

export const CONTENT_KEYS = Object.keys(DEFAULTS);
export const PUBLIC_KEYS = CONTENT_KEYS;

// ---- Validation ------------------------------------------------------------

const TONES = ["charcoal", "cream", "gold", "ink", "line"];
export const SECTION_TYPES = ["hero", "categoryTiles", "categoryShowcase", "featuredProducts", "editorial", "text", "pillars", "quote"];

class ContentError extends Error {}
const fail = (msg) => {
  throw new ContentError(msg);
};

function hex(v, fallback) {
  return /^#[0-9a-f]{6}$/i.test(v || "") ? v : fallback;
}

// Bags shown as cut-outs: [{ product slug, colour it opens on, image }].
function bagItems(list, max, at) {
  return (Array.isArray(list) ? list : [])
    .slice(0, max)
    .map((it, j) => ({
      product: typeof it?.product === "string" && /^[a-z0-9-]{1,160}$/.test(it.product) ? it.product : "",
      colour: str(it?.colour, 60),
      image: image(it?.image, `${at}, bag ${j + 1}: Image`),
    }))
    .filter((it) => it.product && it.image.src);
}

// The colour-block tile that opens a product slider.
function story(v, at) {
  if (!v || typeof v !== "object") return null;
  return {
    enabled: v.enabled !== false,
    eyebrow: str(v.eyebrow, 80),
    title: str(v.title, 120),
    text: str(v.text, 400),
    ctaLabel: str(v.ctaLabel, 40),
    ctaLink: link(v.ctaLink, `${at}: Button link`),
    accent: hex(v.accent, "#8c1c2b"),
    items: bagItems(v.items, 6, at),
  };
}

function str(v, max, { required = false, label = "Text" } = {}) {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  if (required && !s) fail(`${label} is required`);
  return s;
}

// Site paths (/handbags), anchors, or full https:// / wa.me / tel: / mailto: links.
function link(v, label = "Link") {
  const s = str(v, 300);
  if (!s) return "";
  if (/^\/(?!\/)[^\s]*$/.test(s) || /^https:\/\/[^\s]+$/i.test(s) || /^(mailto|tel):[^\s]+$/i.test(s)) return s;
  fail(`${label} must start with / (a page on this site) or https://`);
}

// Images: a bundled site file (/editorial/x.webp, /products/...) or a library upload (content/x.jpg).
function image(v, label = "Image") {
  if (!v || typeof v !== "object" || !v.src) return { src: "", alt: "" };
  const src = String(v.src);
  if (!/^\/(editorial|products|banners)\/[\w./-]+$/.test(src) && !/^content\/[\w.-]+$/.test(src)) fail(`${label} isn't a valid image`);
  return { src, alt: str(v.alt, 200) };
}

const tone = (v) => (TONES.includes(v) ? v : "charcoal");
const sectionId = (v) => (typeof v === "string" && /^[\w-]{1,40}$/.test(v) ? v : Math.random().toString(36).slice(2, 10));

function section(s, i) {
  const at = `Section ${i + 1}`;
  if (!s || !SECTION_TYPES.includes(s.type)) fail(`${at}: unknown section type`);
  const base = { id: sectionId(s.id), type: s.type, visible: s.visible !== false };
  switch (s.type) {
    case "hero":
      return {
        ...base,
        eyebrow: str(s.eyebrow, 80),
        title: str(s.title, 120, { required: true, label: `${at}: Title` }),
        subtitle: str(s.subtitle, 300),
        ctaLabel: str(s.ctaLabel, 40),
        ctaLink: link(s.ctaLink, `${at}: Button link`),
        tone: tone(s.tone),
        image: image(s.image, `${at}: Image`),
      };
    case "categoryTiles": {
      const tiles = (Array.isArray(s.tiles) ? s.tiles : []).slice(0, 8).map((t, j) => ({
        title: str(t?.title, 60, { required: true, label: `${at}, tile ${j + 1}: Title` }),
        caption: str(t?.caption, 80),
        link: link(t?.link, `${at}, tile ${j + 1}: Link`) || "/handbags",
        image: image(t?.image, `${at}, tile ${j + 1}: Image`),
      }));
      if (!tiles.length) fail(`${at}: add at least one tile`);
      return { ...base, heading: str(s.heading, 120), subheading: str(s.subheading, 300), tiles };
    }
    case "categoryShowcase": {
      const items = bagItems(s.items, 60, at);
      if (!items.length) fail(`${at}: add at least one bag with a photo and a product`);
      return {
        ...base,
        eyebrow: str(s.eyebrow, 80),
        heading: str(s.heading, 120),
        accent: hex(s.accent, "#8c1c2b"),
        speed: ["slow", "normal", "fast"].includes(s.speed) ? s.speed : "normal",
        items,
      };
    }
    case "featuredProducts":
      return {
        ...base,
        eyebrow: str(s.eyebrow, 80),
        heading: str(s.heading, 120),
        source: ["featured", "new", "newest"].includes(s.source) ? s.source : "featured",
        limit: Math.min(12, Math.max(2, Number.parseInt(s.limit, 10) || 4)),
        layout: s.layout === "grid" ? "grid" : "slider",
        tabs: s.tabs !== false,
        intro: str(s.intro, 280),
        story: story(s.story, `${at}, opening tile`),
      };
    case "editorial":
      return {
        ...base,
        eyebrow: str(s.eyebrow, 80),
        title: str(s.title, 120, { required: true, label: `${at}: Title` }),
        body: str(s.body, 1500),
        ctaLabel: str(s.ctaLabel, 40),
        ctaLink: link(s.ctaLink, `${at}: Button link`),
        image: image(s.image, `${at}: Image`),
        imageSide: s.imageSide === "right" ? "right" : "left",
        tone: tone(s.tone),
      };
    case "text":
      return { ...base, eyebrow: str(s.eyebrow, 80), heading: str(s.heading, 160), body: str(s.body, 4000) };
    case "pillars": {
      const items = (Array.isArray(s.items) ? s.items : []).slice(0, 6).map((it, j) => ({
        title: str(it?.title, 60, { required: true, label: `${at}, item ${j + 1}: Title` }),
        body: str(it?.body, 600),
      }));
      if (!items.length) fail(`${at}: add at least one item`);
      return { ...base, items };
    }
    case "quote":
      return { ...base, text: str(s.text, 400, { required: true, label: `${at}: Quote` }), cite: str(s.cite, 120) };
    default:
      return fail(`${at}: unknown section type`);
  }
}

function seo(v) {
  return { title: str(v?.title, 70), description: str(v?.description, 170) };
}

function validate(key, value) {
  if (!value || typeof value !== "object") fail("Nothing to save");
  if (key === "page:home" || key === "page:about") {
    const sections = (Array.isArray(value.sections) ? value.sections : []).slice(0, 30).map(section);
    const ids = new Set();
    for (const s of sections) {
      while (ids.has(s.id)) s.id = sectionId();
      ids.add(s.id);
    }
    return { seo: seo(value.seo), sections };
  }
  if (key === "page:handbags") {
    const h = value.hero || {};
    return {
      seo: seo(value.seo),
      hero: {
        eyebrow: str(h.eyebrow, 80),
        title: str(h.title, 120, { required: true, label: "Banner title" }),
        subtitle: str(h.subtitle, 300),
        tone: tone(h.tone),
        image: image(h.image, "Banner image"),
      },
      intro: { eyebrow: str(value.intro?.eyebrow, 80), body: str(value.intro?.body, 600) },
    };
  }
  if (key === "announcement") {
    const text = str(value.text, 140);
    if (value.enabled && !text) fail("Write the announcement text");
    return { enabled: !!value.enabled, text, link: link(value.link), linkLabel: str(value.linkLabel, 30) };
  }
  if (key === "popup") {
    const int = (v, min, max, dflt) => {
      const n = Number.parseInt(v, 10);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
    };
    const title = str(value.title, 90);
    if (value.enabled && !title) fail("Write the pop-up title");
    return {
      enabled: !!value.enabled,
      mode: value.mode === "newsletter" ? "newsletter" : "scratch",
      eyebrow: str(value.eyebrow, 60),
      title,
      body: str(value.body, 300),
      ctaLabel: str(value.ctaLabel, 40),
      ctaLink: link(value.ctaLink, "Button link"),
      image: image(value.image, "Pop-up image"),
      delaySeconds: int(value.delaySeconds, 0, 60, 3),
      showAgainDays: int(value.showAgainDays, 0, 365, 7),
    };
  }
  if (key === "cartOffer") {
    const num = (v, min, max) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : min;
    };
    const percent = num(value.percent, 1, 90);
    const threshold = num(value.threshold, 0, 10000000);
    if (value.enabled && !threshold) fail("Set the bag value that unlocks the offer");
    return { enabled: !!value.enabled, percent, threshold, nudgeWithin: num(value.nudgeWithin, 0, 10000000), maxDiscount: num(value.maxDiscount, 0, 10000000) };
  }
  if (key === "assistant") {
    return {
      enabled: !!value.enabled,
      name: str(value.name, 30) || "Lora",
      greeting: str(value.greeting, 300),
      suggestions: (Array.isArray(value.suggestions) ? value.suggestions : []).map((s) => str(s, 50)).filter(Boolean).slice(0, 6),
    };
  }
  if (key === "faq") {
    const items = (Array.isArray(value.items) ? value.items : []).slice(0, 60).map((it, j) => ({
      q: str(it?.q, 200, { required: true, label: `Question ${j + 1}` }),
      a: str(it?.a, 2000, { required: true, label: `Answer ${j + 1}` }),
    }));
    return { items };
  }
  return fail("Unknown content");
}

// ---- Read / write -------------------------------------------------------------

let cache = null;
let cacheAt = 0;
const TTL_MS = 30 * 1000;

export async function getAllContent() {
  if (cache && Date.now() - cacheAt < TTL_MS) return cache;
  const rows = await Content.findAll({ where: { key: CONTENT_KEYS } });
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  cache = Object.fromEntries(CONTENT_KEYS.map((k) => [k, stored[k] ?? DEFAULTS[k]]));
  cacheAt = Date.now();
  return cache;
}

export async function getContent(key) {
  return (await getAllContent())[key];
}

export function defaultContent(key) {
  return DEFAULTS[key];
}

const MAX_REVISIONS = 30;

// Validates and saves; the version being replaced goes into the history.
export async function saveContent(key, value, staffId) {
  if (!CONTENT_KEYS.includes(key)) return { error: "Unknown content" };
  let clean;
  try {
    clean = validate(key, value);
  } catch (err) {
    if (err instanceof ContentError) return { error: err.message };
    throw err;
  }
  const current = await getContent(key);
  if (JSON.stringify(current) === JSON.stringify(clean)) return { value: clean, unchanged: true };
  await ContentRevision.create({ key, value: current, staffId });
  await Content.upsert({ key, value: clean, updatedById: staffId });
  // Keep the history bounded.
  const old = await ContentRevision.findAll({ where: { key }, order: [["id", "DESC"]], offset: MAX_REVISIONS, attributes: ["id"] });
  if (old.length) await ContentRevision.destroy({ where: { id: old.map((r) => r.id) } });
  cache = null;
  return { value: clean };
}
