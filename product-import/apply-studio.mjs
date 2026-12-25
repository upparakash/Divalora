// Prepends each colour's studio shot to its photos (safe to re-run: skips colours already done).
import fs from "fs";
const S = "file:///C:/Users/ADMIN/OneDrive/Desktop/Divelora/server/src";
const { Product, ProductVariant } = await import(`${S}/models/index.js`);
const { processImage, uniqueName, PRODUCT_WIDTHS } = await import(`${S}/services/images.js`);
const { storage } = await import(`${S}/services/storage.js`);
const ROOT = "C:/Users/ADMIN/OneDrive/Desktop/Divelora/product-import";
const list = JSON.parse(fs.readFileSync(`${ROOT}/studio/studio.json`, "utf8"));
const doneFile = `${ROOT}/studio/applied.json`;
const done = fs.existsSync(doneFile) ? JSON.parse(fs.readFileSync(doneFile, "utf8")) : {};
for (const o of list) {
  const id = `${o.key}|${o.colour}`;
  if (done[id]) continue;
  const p = await Product.findOne({ where: { slug: o.key }, include: [{ model: ProductVariant, as: "variants" }] });
  const v = p.variants.find((x) => x.colorway === o.colour);
  const out = await processImage(fs.readFileSync(`${ROOT}/studio/${o.studio}`), { base: uniqueName(), widths: PRODUCT_WIDTHS });
  for (const f of out.outputs) await storage.put(`products/${p.slug}/${f.name}`, f.buffer, f.contentType);
  v.images = [out.filename, ...(v.images || [])];
  await v.save();
  done[id] = out.filename;
  fs.writeFileSync(doneFile, JSON.stringify(done, null, 1));
  console.log("studio", id);
}
// Rebuild product photo order: colour by colour, in variant order.
for (const p of await Product.findAll({ where: { slug: [...new Set(list.map((o) => o.key))] }, include: [{ model: ProductVariant, as: "variants" }] })) {
  const vs = [...p.variants].sort((a, b) => a.sortOrder - b.sortOrder);
  const all = vs.flatMap((v) => v.images || []);
  p.images = all; p.imageVariants = all;
  await p.save();
}
process.exit(0);
