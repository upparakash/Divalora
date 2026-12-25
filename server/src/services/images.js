import crypto from "crypto";
import sharp from "sharp";

// Responsive widths served via srcset. 400 = phone grid, 800 = desktop grid
// / phone detail, 1600 = desktop detail & retina.
export const PRODUCT_WIDTHS = [400, 800, 1600];
export const BANNER_WIDTHS = [960, 1920];

// Short unique name so a replaced image never reuses a cached URL.
export function uniqueName(prefix = "") {
  return `${prefix}${Date.now().toString(36)}${crypto.randomBytes(3).toString("hex")}`;
}

// "1a2b3c.jpg" -> "1a2b3c-800.webp"
export function variantName(filename, width) {
  return `${filename.replace(/\.[^.]+$/, "")}-${width}.webp`;
}

// Turns any uploaded photo into:
//  - a fallback JPEG (max 2000px, used for <img src>, social previews, Google)
//  - WebP copies at each width (what modern browsers actually download)
// EXIF is dropped (so no phone GPS location leaks) after applying rotation.
export async function processImage(buffer, { base, widths }) {
  const input = sharp(buffer, { failOn: "error" }).rotate();
  const meta = await input.metadata();
  const outputs = [];

  const jpeg = await input
    .clone()
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
  // Re-encoding an already well-compressed JPEG only loses quality (and is
  // often bigger), so keep the original when it's a clean JPEG — no EXIF
  // (location), no rotation flag, not oversized — and no larger.
  const keepOriginal =
    meta.format === "jpeg" && !meta.exif && !meta.orientation && meta.width <= 2000 && meta.height <= 2000 && buffer.length <= jpeg.length;
  const filename = `${base}.jpg`;
  outputs.push({ name: filename, buffer: keepOriginal ? buffer : jpeg, contentType: "image/jpeg" });

  for (const width of widths) {
    const webp = await input
      .clone()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    outputs.push({ name: variantName(filename, width), buffer: webp, contentType: "image/webp" });
  }
  return { filename, outputs, width: meta.width, height: meta.height };
}
