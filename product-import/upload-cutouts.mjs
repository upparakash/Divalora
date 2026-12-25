// Adds the cut-outs to the image library and writes the showcase item list.
import fs from "fs";
const S = "file:///C:/Users/ADMIN/OneDrive/Desktop/Divelora/server/src";
const { Media, Product } = await import(`${S}/models/index.js`);
const { processImage, uniqueName } = await import(`${S}/services/images.js`);
const { storage } = await import(`${S}/services/storage.js`);
const ROOT = "C:/Users/ADMIN/OneDrive/Desktop/Divelora/product-import";
const list = JSON.parse(fs.readFileSync(`${ROOT}/cutouts/cutouts.json`, "utf8"));
const SKIP = new Set(["croc-large-flap-bag"]);
const items = [];
for (const o of list) {
  if (SKIP.has(o.key)) continue;
  const p = await Product.findOne({ where: { slug: o.key } });
  const out = await processImage(fs.readFileSync(`${ROOT}/cutouts/${o.file}`), { base: uniqueName("img-"), widths: [800, 1600] });
  for (const f of out.outputs) await storage.put(`content/${f.name}`, f.buffer, f.contentType);
  const alt = `${p.name} in ${o.colour}`;
  await Media.create({ filename: out.filename, alt, width: out.width, height: out.height, uploadedById: null });
  items.push({ product: o.key, colour: o.colour, image: { src: `content/${out.filename}`, alt } });
  console.log(alt);
}
fs.writeFileSync(`${ROOT}/showcase-items.json`, JSON.stringify(items, null, 1));
process.exit(0);
