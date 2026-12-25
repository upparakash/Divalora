// Honest, global-ready copy + the moving category showcase on the homepage.
import fs from "fs";
const S = "file:///C:/Users/ADMIN/OneDrive/Desktop/Divelora/server/src";
const { getAllContent, saveContent } = await import(`${S}/services/content.js`);
const all = structuredClone(await getAllContent());
const items = JSON.parse(fs.readFileSync("C:/Users/ADMIN/OneDrive/Desktop/Divelora/product-import/showcase-items.json", "utf8"));
const sec = (page, id) => page.sections.find((s) => s.id === id);

// ---- Home
const home = all["page:home"];
home.seo = { title: "Designer Handbags & Leather Goods", description: "Discover DIVELORA: leather handbags in bold colour, finished with signature charms and twilly scarves. Totes, shoulder bags, top handles and small leather goods." };
Object.assign(sec(home, "hero"), {
  eyebrow: "The New Collection",
  subtitle: "Discover DIVELORA: woven, pebbled and croc-embossed leathers in bold colour, each finished with signature charms and a twilly scarf.",
});
sec(home, "categories").visible = false;
if (!home.sections.some((s) => s.type === "categoryShowcase")) {
  const at = home.sections.findIndex((s) => s.id === "hero") + 1;
  home.sections.splice(at, 0, { id: "showcase", type: "categoryShowcase", visible: true, eyebrow: "", heading: "", accent: "#8c1c2b", speed: "normal", items });
}
Object.assign(sec(home, "galleria"), {
  eyebrow: "The Signature",
  title: "Dressed in Charms",
  body: "Every DIVELORA bag arrives dressed: a printed twilly scarf and a cluster of charms (coins, pearls, flowers and stars) chosen to suit its colour. Wear them as they come, or make them your own.",
  ctaLabel: "Explore Handbags",
});
Object.assign(sec(home, "atelier"), {
  eyebrow: "The Leathers",
  title: "Made to Be Carried",
  body: "Woven, pebbled, croc-embossed or printed, each DIVELORA leather is chosen for its colour and character and finished with hardware made to last. These bags are designed to be carried every day and loved for years.",
  ctaLabel: "Discover DIVELORA",
});

// ---- About (placeholder heritage removed; the owner should supply the real story)
const about = all["page:about"];
about.seo = { title: "About DIVELORA", description: "DIVELORA makes handbags and small leather goods in bold colour, finished with signature charms and twilly scarves." };
Object.assign(sec(about, "hero"), { title: "Colour, Craft and Character", subtitle: "DIVELORA makes handbags for people who carry colour with confidence." });
Object.assign(sec(about, "story"), {
  heading: "Our Story",
  body: "DIVELORA began with a simple idea: a handbag can be joyful and refined at the same time. Our designs pair saturated colour with considered shapes, from woven crescents and drawstring hobos to structured top handles. Each one is finished with the charms and twilly scarves that have become our signature.",
});
sec(about, "pillars").items = [
  { title: "Colour", body: "From sunflower yellow to cobalt checkerboard, colour is where every DIVELORA design begins." },
  { title: "Craft", body: "Woven, pebbled, croc-embossed and printed leathers, finished with hardware chosen to last and inspected before every piece leaves us." },
  { title: "Character", body: "Charms, pearls and twilly scarves come with every bag. They're small details that make each piece feel personal." },
];
Object.assign(sec(about, "ateliers"), {
  title: "Where Every Piece Begins",
  body: "Every design is sampled, refined and quality-checked before it carries the DIVELORA name. We hold the last stitch to the same standard as the first.",
});
sec(about, "sustainability").visible = false;

// ---- Handbags page
const hb = all["page:handbags"];
hb.seo = { title: "Handbags", description: "Shop DIVELORA handbags: totes, shoulder bags, top handles, minis and phone wallets in bold colour, finished with signature charms." };
hb.hero = { ...hb.hero, eyebrow: "Bags & Accessories", title: "Handbags & Small Leather Goods", subtitle: "Totes, shoulder bags, top handles, minis and phone wallets in bold colour." };
hb.intro = { ...hb.intro, eyebrow: "The Selection", body: "Woven, pebbled, croc-embossed and printed leathers, each finished with the charms and twilly scarf that make a DIVELORA bag." };

// ---- FAQ (global)
const faq = all.faq.items;
const q = (start) => faq.find((f) => f.q.startsWith(start));
Object.assign(q("How do I buy"), { a: "Choose your colour, add it to your bag and check out securely. For pieces marked “Price on request”, use Enquire on the product page and a Client Advisor will help you." });
Object.assign(q("Are prices inclusive"), { q: "Are taxes and duties included?", a: "For delivery in India, prices include GST. For international orders, prices are shown in your local currency; import duties and taxes may be charged by your country's customs on delivery." });
Object.assign(q("Do you deliver"), { q: "Where do you deliver?", a: "We deliver across India and to many countries worldwide. Choose your country to see prices in your currency, and see Shipping & Delivery for delivery times and charges." });

for (const key of ["page:home", "page:about", "page:handbags", "faq"]) {
  const r = await saveContent(key, all[key], null);
  console.log(key, r?.error || "saved");
}
process.exit(0);
