import { Op } from "sequelize";
import { Product, Order, OrderItem } from "../models/index.js";
import { withVariants } from "./catalog.js";
import { getSettings } from "./settings.js";
import { formatInr, formatMoney } from "../utils/money.js";
import { COUNTRIES, countryName } from "../utils/countries.js";
import { zoneFor, inrAmount } from "./markets.js";

// Guided mode for the shopping assistant: answers from the live catalogue,
// Store settings and the customer's own orders, without an AI model. Used when
// no Claude credentials are configured, and as the safety net when the AI
// request fails. Replies use the same tokens as the AI:
//   [[product:slug]] or [[product:slug:Colour]]  a product card
//   [[handoff]]                                   Client Advisor buttons
//   [[chips:A|B|C]]                               suggested replies

const CATEGORY_WORDS = [
  [/\btotes?\b|\bshopper\b|\blaptop\b|\bwork\b|\boffice\b/, "Tote"],
  [/\bshoulder\b|\bhobo\b|\bcrescent\b|\bdrawstring\b/, "Shoulder Bag"],
  [/\btop[\s-]?handle\b|\bhandbag\b|\bstructured\b|\bevenings?\b|\bweddings?\b|\bparty\b|\bparties\b|\bdinners?\b/, "Top Handle"],
  [/\bmini\b|\bsmall(er)?\b|\btiny\b|\bcompact\b/, "Mini Bag"],
  [/\bwallet\b|\bsmaller\b|\bpouch\b|\bphone\b|\bcard ?holder\b|\bsmall leather\b/, "Wallet"],
  [/\bcrossbody\b|\bcross-body\b|\bsling\b/, "Crossbody"],
  [/\bclutch\b/, "Clutch"],
  [/\btravel\b|\bweekend(er)?\b|\bduffle\b/, "Travel"],
];

const COLOUR_WORDS = {
  red: ["red", "cherry", "oxblood", "watermelon", "raspberry"],
  pink: ["pink", "fuchsia", "rose", "blush", "raspberry", "watermelon"],
  orange: ["orange", "tangerine", "apricot", "peach", "coral", "cognac"],
  yellow: ["yellow", "sunflower", "neon", "sunlit", "gold"],
  green: ["green", "lime", "forest", "teal", "aqua", "turquoise"],
  blue: ["blue", "cobalt", "azure", "sky", "cornflower", "turquoise", "aqua", "teal"],
  purple: ["purple", "violet", "lilac"],
  black: ["black", "noir"],
  white: ["white", "ivory", "cream"],
  brown: ["brown", "cognac", "tan", "chocolate", "bronze"],
  neutral: ["ivory", "black", "cognac", "tan", "cream"],
  leopard: ["leopard"],
  print: ["watercolour", "garden", "leopard", "checker"],
};

const CARE_TIPS = [
  "Keep your bag stuffed with tissue and in its dust bag when you're not using it, so it holds its shape.",
  "Wipe smooth and pebbled leather with a soft, dry cloth. Avoid water, oils, perfume and hand cream on the leather.",
  "Woven and suede-look leathers dislike rain: if one gets wet, blot gently and let it dry naturally, away from heat and sunlight.",
  "Metallic and printed finishes stay brightest away from rough surfaces and long, direct sun.",
];

const has = (text, re) => re.test(text);
const norm = (s) => String(s || "").toLowerCase();
const chips = (...list) => `[[chips:${list.filter(Boolean).slice(0, 4).join("|")}]]`;

async function catalogue(market) {
  const products = await withVariants(await Product.findAll({ where: { isActive: true }, order: [["sortOrder", "ASC"], ["id", "ASC"]] }), market);
  return products.map((p) => ({
    slug: p.slug,
    name: p.name,
    category: p.category,
    price: Number(p.price),
    priceOnRequest: p.priceOnRequest,
    currency: p.currency,
    material: p.material,
    dimensions: p.dimensions,
    description: p.description,
    details: p.details || [],
    colours: [...new Set(p.variants.map((v) => v.colorway).filter(Boolean))],
    available: !p.soldOut,
  }));
}

const priceText = (p) => (p.priceOnRequest ? "price on request" : formatMoney(p.price, p.currency));

// "under 30000", "below $400", "max 25k", "budget 300"
function budgetFrom(text) {
  const m = /(?:under|below|less than|upto|up to|max(?:imum)?|budget(?: of| is)?|within)\s*(?:rs\.?|inr|₹|\$|€|£|usd|eur|gbp|aed)?\s*([\d,.]+)\s*(k)?/i.exec(text);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function countryIn(text) {
  const t = ` ${norm(text)} `;
  const aliases = { uk: "GB", "united kingdom": "GB", england: "GB", britain: "GB", usa: "US", "u.s.": "US", america: "US", "united states": "US", uae: "AE", dubai: "AE", emirates: "AE" };
  for (const [a, code] of Object.entries(aliases)) if (t.includes(` ${a} `) || t.includes(` ${a}?`) || t.includes(` ${a}.`)) return code;
  const found = COUNTRIES.filter((c) => c.name.length > 3 && t.includes(` ${c.name.toLowerCase()}`)).sort((a, b) => b.name.length - a.name.length)[0];
  return found?.code || null;
}

export async function deliveryLine(countryCode, market) {
  const s = await getSettings();
  const where = countryName(countryCode);
  if (countryCode === "IN") {
    const fee =
      s.freeShippingAbove != null
        ? `complimentary on orders above ${formatInr(s.freeShippingAbove)}, otherwise ${formatInr(s.shippingFee || 0)}`
        : s.shippingFee
          ? `${formatInr(s.shippingFee)}`
          : "complimentary";
    return `We deliver across India: ${fee}.${s.dispatchDays != null ? ` Orders leave us within ${s.dispatchDays} business days.` : ""}${s.codEnabled ? " Cash on Delivery is available." : ""}`;
  }
  const zone = await zoneFor(countryCode);
  if (!zone) return `We don't deliver to ${where} yet. A Client Advisor can let you know when we do.`;
  const fmt = (inr) => formatMoney(inrAmount(inr, market), market.code);
  return `We deliver to ${where}: ${zone.freeAbove != null ? `complimentary on orders above ${fmt(zone.freeAbove)}, otherwise ` : ""}${fmt(zone.rate || 0)}${zone.estimate ? `, usually ${zone.estimate}` : ""}. Prices are in your currency, and import duties or taxes may be charged on delivery.`;
}

async function ordersReply(customer) {
  const orders = await Order.findAll({ where: { customerId: customer.id, status: { [Op.ne]: "pending_payment" } }, order: [["createdAt", "DESC"]], limit: 3 });
  if (!orders.length) return `You haven't placed an order with us yet. When you do, you can follow it here or in My Orders.\n${chips("Help me choose a bag", "Delivery & returns")}`;
  const STATUS = { placed: "placed", confirmed: "confirmed", packed: "packed and ready", shipped: "on its way", delivered: "delivered", cancelled: "cancelled", returned: "returned" };
  const lines = [];
  for (const o of orders) {
    const items = await OrderItem.findAll({ where: { orderId: o.id }, attributes: ["name", "quantity"] });
    const what = items.map((i) => (i.quantity > 1 ? `${i.quantity} × ${i.name}` : i.name)).join(", ");
    const track = o.courier ? ` with ${o.courier}${o.awb ? ` (tracking ${o.awb})` : ""}` : "";
    const eta = o.expectedDelivery && o.status === "shipped" ? `, expected ${o.expectedDelivery}` : "";
    lines.push(`- **${o.number}**: ${what}. ${STATUS[o.status] || o.status}${track}${eta}.`);
  }
  return `Here are your latest orders:\n\n${lines.join("\n")}\n\nYou'll find full details, invoices and returns in My Orders.\n${chips("Return or exchange", "Speak to a Client Advisor")}`;
}

// "A, B and C"
function listJoin(items) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function describe(p, colour) {
  const bits = [p.priceOnRequest ? `The **${p.name}** is offered on request: a Client Advisor can share the price.` : `The **${p.name}** is ${priceText(p)}.`];
  if (p.colours.length > 1) bits.push(`It comes in ${listJoin(p.colours)}.`);
  if (p.material) bits.push(`Made in ${p.material.charAt(0).toLowerCase()}${p.material.slice(1)}.`);
  if (p.dimensions) bits.push(`Size: ${p.dimensions}.`);
  const highlights = p.details.filter((d) => !/^care:/i.test(d)).slice(0, 3);
  return `${bits.join(" ")}${highlights.length ? `\n\n${highlights.map((d) => `- ${d}`).join("\n")}` : ""}\n\n[[product:${p.slug}${colour ? `:${colour}` : ""}]]`;
}

// Bags that match what the shopper asked for, best first.
function findBags(text, list) {
  const t = norm(text);
  const cats = CATEGORY_WORDS.filter(([re]) => re.test(t)).map(([, c]) => c);
  const colourWords = new Set();
  for (const [key, words] of Object.entries(COLOUR_WORDS)) if (new RegExp(`\\b${key}\\b`).test(t)) words.forEach((w) => colourWords.add(w));
  // "something colourful", "bright", "another colour"
  if (/\bcolou?rful\b|\bbright\b|\bvibrant\b|\bbold\b|\banother colou?r\b|\bpop of colou?r\b/.test(t))
    for (const k of ["red", "pink", "orange", "yellow", "green", "blue", "purple"]) (COLOUR_WORDS[k] || []).forEach((w) => colourWords.add(w));
  // Exact colour names mentioned ("lime", "cobalt").
  for (const p of list) for (const c of p.colours) for (const w of norm(c).split(/[^a-z]+/)) if (w.length > 2 && new RegExp(`\\b${w}\\b`).test(t)) colourWords.add(w);
  const budget = budgetFrom(t);
  const byName = list.filter((p) => t.includes(norm(p.name).split(" ")[0]));
  const scored = list
    .map((p) => {
      let score = 0;
      if (cats.length) score += cats.includes(p.category) ? 3 : -5;
      const colour = p.colours.find((c) => norm(c).split(/[^a-z]+/).some((w) => colourWords.has(w)));
      if (colourWords.size) score += colour ? 3 : -3;
      if (budget && !p.priceOnRequest) score += p.price <= budget ? 2 : -4;
      if (p.available) score += 0.5;
      const full = (!cats.length || cats.includes(p.category)) && (!colourWords.size || !!colour) && (!budget || p.priceOnRequest || p.price <= budget);
      return { p, score, colour, full };
    })
    .filter((s) => s.score > 0 || s.colour)
    .sort((a, b) => b.score - a.score);
  return { byName, scored, asked: cats.length > 0 || colourWords.size > 0 || budget != null, budget };
}

export async function guidedReply({ customer, message, market, context = {} }) {
  const t = norm(message);
  const list = await catalogue(market);
  const first = (customer?.name || "").split(" ")[0];
  const viewing = context.product ? list.find((p) => p.slug === context.product) : null;

  if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b/.test(t) && t.length < 30) {
    return `Hello${first ? ` ${first}` : ""}, lovely to see you. I can help you choose a bag, check delivery to your country, follow an order or care for your leather.\n${chips("Help me choose a bag", viewing ? "Tell me about this bag" : "Show me what's new", "Delivery & returns", "Track my order")}`;
  }

  if (has(t, /\b(human|person|someone|advisor|adviser|agent|speak|talk to|call me|call back|callback|whatsapp|complain|unhappy|problem)\b/)) {
    return `Of course. A Client Advisor will be glad to help you personally; choose how you'd like to reach us below.\n[[handoff]]`;
  }

  if (has(t, /\b(track|tracking|where is my|my order|my orders|order status|awb|dispatched|shipped)\b/) || /\bdv-?\d/.test(t)) {
    return ordersReply(customer);
  }

  if (has(t, /\b(return|returns|refund|exchange|cancel)\b/)) {
    const s = await getSettings();
    return `${s.returnWindowDays != null ? `You can return or exchange a piece within ${s.returnWindowDays} days of delivery, unused and with its tags, dust bag and box.` : "You can request a return or exchange for an unused piece with its tags, dust bag and box."} Start it from My Orders on the website, and we'll arrange the collection. Refunds go back to your original payment method once the piece is checked.\n${chips("Track my order", "Speak to a Client Advisor")}`;
  }

  if (has(t, /\b(deliver|delivery|shipping|ship|dispatch|how long|courier|international|duty|duties|customs|abroad)\b/)) {
    const code = countryIn(message) || market.country || "IN";
    return `${await deliveryLine(code, market)}\n${chips("Return policy", "Help me choose a bag", code === "IN" ? "Do you ship abroad?" : null)}`;
  }

  if (has(t, /\b(pay|payment|cod|cash on delivery|upi|card|cards|emi|net ?banking)\b/)) {
    const s = await getSettings();
    const india = market.country === "IN";
    return `${india ? "You can pay online by UPI, card, net banking or wallet" : "You can pay online by international card, in your own currency"}${india && s.codEnabled ? `, or choose Cash on Delivery${s.codMaxAmount ? ` for orders up to ${formatInr(s.codMaxAmount)}` : ""}` : ""}. Payments are processed securely; we never see your card details.\n${chips("Delivery & returns", "Help me choose a bag")}`;
  }

  if (has(t, /\b(care|clean|cleaning|stain|wet|rain|storage|store it|look after)\b/)) {
    return `A few ways to keep your DIVELORA beautiful:\n\n${CARE_TIPS.map((c) => `- ${c}`).join("\n")}\n\nOur Care Guide has more detail, and a Client Advisor can help with anything specific.\n${chips("Help me choose a bag", "Speak to a Client Advisor")}`;
  }

  // About the bag on screen.
  if (viewing && has(t, /\b(this|it|its|it's)\b/)) {
    if (has(t, /\b(colou?rs?|shades?)\b/)) return `The ${viewing.name} comes in ${listJoin(viewing.colours)}. Tap a colour on the page to see it.\n${chips("What size is it?", "Delivery & returns")}`;
    if (has(t, /\b(size|big|large|small|fit|dimension|laptop|ipad|phone)\b/)) return `${viewing.dimensions ? `The ${viewing.name} measures ${viewing.dimensions}.` : `A Client Advisor can confirm the exact size of the ${viewing.name}.`} ${viewing.details.find((d) => /pocket|compartment|interior/i.test(d)) || ""}\n${chips("What colours does it come in?", "Speak to a Client Advisor")}`;
    if (has(t, /\b(price|cost|how much)\b/)) return viewing.priceOnRequest ? `The ${viewing.name} is offered on request for now. A Client Advisor can share the price and reserve one for you.\n[[handoff]]` : `The ${viewing.name} is ${priceText(viewing)}.\n${chips("Delivery & returns", "What colours does it come in?")}`;
    return `${describe(viewing, context.colour)}\n${chips("What colours does it come in?", "Delivery & returns", "Show me similar bags")}`;
  }

  if (has(t, /\b(similar|like this|alternatives?)\b/) && viewing) {
    const others = list.filter((p) => p.category === viewing.category && p.slug !== viewing.slug).slice(0, 3);
    if (others.length) return `If you like the ${viewing.name}, you may also love these:\n\n${others.map((p) => `[[product:${p.slug}]]`).join("\n")}\n${chips("Help me choose a bag")}`;
  }

  // Product finder.
  const { byName, scored, asked, budget } = findBags(message, list);
  // A bag named, maybe with one of its colours: "tell me about the Demi in Apricot".
  const named = byName.length === 1 ? byName[0] : null;
  const namedColour = named && named.colours.find((c) => norm(message).includes(norm(c)));
  if (named && (!asked || namedColour)) {
    return `${describe(named, namedColour)}\n${chips("What colours does it come in?", "Delivery & returns", "Show me similar bags")}`;
  }
  if (/\bwhat'?s new\b|\bnew (in|arrivals?|season)\b|\blatest\b/.test(norm(message))) {
    return `From the new season, a few favourites:\n\n${list.slice(0, 3).map((p) => `[[product:${p.slug}]]`).join("\n")}\n${chips("Show me totes", "Something for evenings", "Something colourful")}`;
  }
  if (byName.length && !asked) {
    return `${describe(byName[0])}\n${chips("What colours does it come in?", "Delivery & returns")}`;
  }
  if (asked) {
    if (!scored.length) {
      return `I couldn't find a bag that matches all of that${budget ? " within that budget" : ""}. Here are a few favourites instead, or tell me more about what you need.\n\n${list.slice(0, 3).map((p) => `[[product:${p.slug}]]`).join("\n")}\n${chips("Show me totes", "Show me something colourful", "Speak to a Client Advisor")}`;
    }
    const exact = scored.filter((x) => x.full);
    // Nothing ticks every box: say so, then show the closest (colour first, as that's usually the wish).
    const partial = !exact.length;
    const picks = (exact.length ? exact : [...scored].sort((a, b) => !!b.colour - !!a.colour || b.score - a.score)).slice(0, 3);
    if (partial) {
      return `I don't have exactly that right now, but these come closest:\n\n${picks.map(({ p, colour }) => `[[product:${p.slug}${colour ? `:${colour}` : ""}]]`).join("\n")}\n${chips("Something colourful", "Speak to a Client Advisor")}`;
    }
    const onRequest = budget && picks.some(({ p }) => p.priceOnRequest);
    return `Here ${picks.length === 1 ? "is one I think you'll love" : "are a few I think you'll love"}${onRequest ? ". Their prices are shared on request, and a Client Advisor can confirm what fits your budget" : ""}:\n\n${picks.map(({ p, colour }) => `[[product:${p.slug}${colour ? `:${colour}` : ""}]]`).join("\n")}\n${chips(...["Something smaller", "Something for work", "Something colourful"].filter((c) => norm(c) !== norm(message)))}`;
  }

  if (has(t, /\b(choose|recommend|suggest|gift|help me|looking for|which bag|new|what's new|show me)\b/)) {
    return `With pleasure. What will you carry it for, and do you have a colour in mind? For example: "a tote for work", "something small for evenings" or "a blue bag under ₹35,000".\n${chips("A tote for work", "Something for evenings", "A small everyday bag", "Something colourful")}`;
  }

  return `I'm not sure I've understood. I can help you choose a bag, check delivery to your country, follow an order, or care for your leather. If you'd rather speak to someone, a Client Advisor is happy to help.\n${chips("Help me choose a bag", "Delivery & returns", "Track my order", "Speak to a Client Advisor")}`;
}
