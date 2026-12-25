// Adds the Drive catalogue to the shop (run from server/). Safe to re-run:
// products whose slug already exists are skipped.
import fs from "fs";
const S = "file:///C:/Users/ADMIN/OneDrive/Desktop/Divelora/server/src";
const { Product, ProductVariant } = await import(`${S}/models/index.js`);
const { processImage, uniqueName, PRODUCT_WIDTHS } = await import(`${S}/services/images.js`);
const { storage } = await import(`${S}/services/storage.js`);

const ROOT = "C:/Users/ADMIN/OneDrive/Desktop/Divelora/product-import";
const manifest = JSON.parse(fs.readFileSync(`${ROOT}/manifest.json`, "utf8"));
const plan = JSON.parse(fs.readFileSync(`${ROOT}/plan.json`, "utf8"));
const CATEGORY = { Totes: "Tote", "Shoulder Bags": "Shoulder Bag", "Top Handle": "Top Handle", "Crossbody Bags": "Crossbody", "Mini Bags": "Mini Bag", Clutches: "Clutch", Wallets: "Wallet", Travel: "Travel" };
const abbr = (s) => s.split(/[^A-Za-z]+/).filter(Boolean).map((w) => w[0]).join("").toUpperCase().slice(0, 4);

const maxSort = (await Product.max("sortOrder")) || 0;
const log = [];
let n = 0;
for (const p of manifest.products) {
  n++;
  if (await Product.findOne({ where: { slug: p.key } })) { log.push(`skip ${p.key} (exists)`); continue; }
  const styleCode = `DV26-${String(n).padStart(3, "0")}`;
  const colours = plan[p.key];
  const product = await Product.create({
    styleCode,
    slug: p.key,
    name: p.suggestedName,
    category: CATEGORY[p.category],
    price: 0,
    priceOnRequest: true,
    currency: "INR",
    colorway: Object.keys(colours)[0],
    description: p.description,
    details: p.details,
    isFeatured: true,
    isNew: true,
    isActive: true,
    sortOrder: maxSort + n,
    images: [],
    imageVariants: [],
  });
  const all = [];
  let vi = 0;
  for (const [colour, refs] of Object.entries(colours)) {
    const files = [];
    for (const ref of refs) {
      const [id, k] = ref.split("#");
      const buf = fs.readFileSync(`${ROOT}/panels/${id}-${k}.png`);
      const out = await processImage(buf, { base: uniqueName(), widths: PRODUCT_WIDTHS });
      for (const o of out.outputs) await storage.put(`products/${product.slug}/${o.name}`, o.buffer, o.contentType);
      files.push(out.filename);
    }
    all.push(...files);
    await ProductVariant.create({ productId: product.id, sku: `${styleCode}-${abbr(colour) || vi}`, colorway: colour, stock: null, images: files, sortOrder: vi++ });
  }
  product.images = all;
  product.imageVariants = all;
  await product.save();
  log.push(`added ${p.key}: ${Object.keys(colours).length} colours, ${all.length} photos`);
  console.log(log[log.length - 1]);
}
fs.writeFileSync(`${ROOT}/import-log.txt`, log.join("\n"));
process.exit(0);
