// Writes names, copy and proposed prices; leaves priceOnRequest on until approved.
import fs from "fs";
const S = "file:///C:/Users/ADMIN/OneDrive/Desktop/Divelora/server/src";
const { Product } = await import(`${S}/models/index.js`);
const d = JSON.parse(fs.readFileSync("C:/Users/ADMIN/OneDrive/Desktop/Divelora/product-import/details.json", "utf8"));
for (const [slug, v] of Object.entries(d)) {
  if (slug.startsWith("_")) continue;
  const p = await Product.findOne({ where: { slug } });
  if (!p) { console.log("missing", slug); continue; }
  await p.update({ name: v.name, price: v.price, material: v.material, dimensions: v.dimensions, description: v.description, details: v.details });
  console.log("updated", slug, "->", v.name, v.price);
}
process.exit(0);
