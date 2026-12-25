// Creates the WebP size variants (and a compressed fallback JPEG) for any
// product or banner image that doesn't have them yet — e.g. photos copied
// into public/products/<slug>/ by hand, or uploaded before optimisation
// existed. Safe to run any time; already-optimised images are skipped.
//
//   npm run images:optimize --prefix server
import { sequelize } from "../db/sequelize.js";
import { Product, Banner } from "../models/index.js";
import { storage } from "../services/storage.js";
import { processImage, PRODUCT_WIDTHS, BANNER_WIDTHS } from "../services/images.js";

async function optimise(prefix, filename, widths) {
  const original = await storage.get(`${prefix}/${filename}`);
  const base = filename.replace(/\.[^.]+$/, "");
  const processed = await processImage(original, { base, widths });
  for (const out of processed.outputs) await storage.put(`${prefix}/${out.name}`, out.buffer, out.contentType);
  // A PNG/WEBP original becomes "<base>.jpg"; drop the old file.
  if (processed.filename !== filename) await storage.remove(`${prefix}/${filename}`);
  return { filename: processed.filename, before: original.length, after: processed.outputs[0].buffer.length };
}

async function run() {
  let done = 0;
  let saved = 0;

  for (const product of await Product.findAll()) {
    const variants = new Set(product.imageVariants || []);
    const images = [...(product.images || [])];
    let changed = false;
    for (let i = 0; i < images.length; i++) {
      if (variants.has(images[i])) continue;
      try {
        const r = await optimise(`products/${product.slug}`, images[i], PRODUCT_WIDTHS);
        images[i] = r.filename;
        variants.add(r.filename);
        saved += r.before - r.after;
        done++;
        changed = true;
        console.log(`  ✓ ${product.slug}/${r.filename}  ${Math.round(r.before / 1024)} KB → ${Math.round(r.after / 1024)} KB (+ WebP sizes)`);
      } catch (err) {
        console.warn(`  ✗ ${product.slug}/${images[i]}: ${err.message}`);
      }
    }
    if (changed) {
      product.images = images;
      product.imageVariants = [...variants];
      await product.save();
    }
  }

  for (const banner of await Banner.findAll()) {
    if (banner.mediaType !== "image" || !banner.mediaFilename || banner.mediaVariants) continue;
    try {
      const r = await optimise(`banners/${banner.id}`, banner.mediaFilename, BANNER_WIDTHS);
      banner.mediaFilename = r.filename;
      banner.mediaVariants = true;
      await banner.save();
      done++;
      console.log(`  ✓ banner ${banner.id}/${r.filename}`);
    } catch (err) {
      console.warn(`  ✗ banner ${banner.id}: ${err.message}`);
    }
  }

  console.log(done ? `Optimised ${done} image(s); fallback JPEGs ${Math.round(saved / 1024)} KB smaller in total.` : "All images are already optimised.");
  await sequelize.close();
}

run().catch((err) => {
  console.error("Image optimisation failed:", err.message);
  process.exit(1);
});
