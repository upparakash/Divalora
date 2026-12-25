const S = "file:///C:/Users/ADMIN/OneDrive/Desktop/Divelora/server/src";
const { Banner } = await import(`${S}/models/index.js`);
const fix = {
  1: { eyebrow: "The New Collection", subtitle: "Discover DIVELORA: woven, pebbled and croc-embossed leathers in bold colour, each finished with signature charms and a twilly scarf." },
  2: { title: "Handbags & Small Leather Goods", subtitle: "Totes, shoulder bags, top handles, minis and phone wallets in bold colour." },
  3: { title: "Colour, Craft and Character", subtitle: "DIVELORA makes handbags for people who carry colour with confidence." },
};
for (const [id, v] of Object.entries(fix)) { await Banner.update(v, { where: { id } }); console.log("banner", id, "updated"); }
process.exit(0);
