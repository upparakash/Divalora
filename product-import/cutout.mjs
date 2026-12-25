// Background removal for the category showcase: flood-fills the studio
// background from the image border (colour distance to the border median),
// softens the edge, trims to the bag and writes a transparent PNG.
import fs from "fs";
import path from "path";
import { createRequire } from "module";
const require = createRequire(path.resolve("package.json"));
const sharp = require("sharp");
const ROOT = "C:/Users/ADMIN/OneDrive/Desktop/Divelora/product-import";
const plan = JSON.parse(fs.readFileSync(`${ROOT}/plan.json`, "utf8"));
const T = Number(process.env.T || 34); // colour distance treated as background
const only = process.argv.slice(2);
const out = [];
for (const [key, cols] of Object.entries(plan)) {
  if (only.length && !only.includes(key)) continue;
  for (const [colour, refs] of Object.entries(cols)) {
    const pick = process.env[`PICK_${key}_${colour}`.replace(/\W/g, "_")] || refs[0];
    const [id, n] = pick.split("#");
    const img = sharp(`${ROOT}/panels/${id}-${n}.png`).resize({ height: 900, withoutEnlargement: true }).removeAlpha();
    const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    const border = [];
    for (let x = 0; x < w; x += 2) border.push(px(x), px((h - 1) * w + x));
    for (let y = 0; y < h; y += 2) border.push(px(y * w), px(y * w + w - 1));
    const med = [0, 1, 2].map((c) => border.map((p) => p[c]).sort((a, b) => a - b)[border.length >> 1]);
    const dist = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const [r, g, b] = px(i);
      dist[i] = Math.sqrt(0.3 * (r - med[0]) ** 2 + 0.59 * (g - med[1]) ** 2 + 0.11 * (b - med[2]) ** 2);
    }
    const bg = new Uint8Array(w * h);
    const q = new Int32Array(w * h);
    let qh = 0, qt = 0;
    const seed = (i) => { if (!bg[i] && dist[i] < T) { bg[i] = 1; q[qt++] = i; } };
    for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
    while (qh < qt) {
      const i = q[qh++], x = i % w, y = (i / w) | 0;
      if (x > 0) seed(i - 1); if (x < w - 1) seed(i + 1); if (y > 0) seed(i - w); if (y < h - 1) seed(i + w);
    }
    // Alpha: background 0, bag 255; soft ramp near the threshold on the boundary.
    const alpha = Buffer.alloc(w * h);
    for (let i = 0; i < w * h; i++) alpha[i] = bg[i] ? 0 : 255;
    const soft = await sharp(alpha, { raw: { width: w, height: h, channels: 1 } }).blur(0.8).raw().toBuffer();
    // Drop specks: keep the bounding box of pixels that are clearly the bag.
    let x0 = w, y0 = h, x1 = 0, y1 = 0, fg = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (soft[y * w + x] > 200) { fg++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (fg < w * h * 0.03) { out.push({ key, colour, ref: pick, failed: "background swallowed the bag", coverage: +(fg / (w * h)).toFixed(3) }); continue; }
    const rgba = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) { rgba[i * 4] = data[i * 3]; rgba[i * 4 + 1] = data[i * 3 + 1]; rgba[i * 4 + 2] = data[i * 3 + 2]; rgba[i * 4 + 3] = soft[i]; }
    const file = `${ROOT}/cutouts/${key}--${colour.replace(/\W+/g, "-").toLowerCase()}.png`;
    await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toFile(file);
    const touches = x0 <= 1 || y0 <= 1 || x1 >= w - 2 || y1 >= h - 2;
    out.push({ key, colour, ref: pick, file: path.basename(file), coverage: +(fg / (w * h)).toFixed(3), touchesEdge: touches });
  }
}
fs.writeFileSync(`${ROOT}/cutouts/cutouts.json`, JSON.stringify(out, null, 1));
for (const o of out) console.log(o.coverage, o.failed ? "FAILED " + o.key + " " + o.colour : o.touchesEdge ? "EDGE" : "", o.file || "");
