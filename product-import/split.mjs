// Splits composite product photos into single views, then pads each image
// onto its own background colour to a 4:5 portrait frame. Run from server/.
import fs from "fs";
import path from "path";
import { createRequire } from "module";
const require = createRequire(path.resolve("package.json"));
const sharp = require("sharp");

const ROOT = "C:/Users/ADMIN/OneDrive/Desktop/Divelora/product-import";
const manifest = JSON.parse(fs.readFileSync(`${ROOT}/manifest.json`, "utf8"));

// Panel boxes as fractions [x, y, w, h], row-major.
const grid = (cols, rows) => {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push([c / cols, r / rows, 1 / cols, 1 / rows]);
  return out;
};
const CUSTOM = {
  // top full width, bottom-left, bottom-right
  "10csLSEAVN7iXpuSWX215KdSeU7hJyZlM": [[0, 0, 1, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
  // left third, middle third, right column top / bottom
  "1eOxqSNN6iqjXcw46XCuL52eHDk6S_0x3": [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 0.5], [2 / 3, 0.5, 1 / 3, 0.5]],
  // left large, right top, right bottom
  "1mD7iW0iqa15ZxiWHmWY9HcVLx7s8F_d3": [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
};
function layoutFor(img) {
  if (CUSTOM[img.id]) return CUSTOM[img.id];
  const l = (img.compositeLayout || "").toLowerCase();
  if (l.includes("10-panel")) return grid(5, 2);
  if (l.includes("2x2")) return grid(2, 2);
  if (l.includes("3 stacked")) return grid(1, 3);
  if (l.includes("2 stacked")) return grid(1, 2);
  if (l.startsWith("3 side-by-side") || l.startsWith("3 panels")) return grid(3, 1);
  if (l.startsWith("2 side-by-side") || l.startsWith("2-panel")) return grid(2, 1);
  throw new Error(`No layout for ${img.id}: ${img.compositeLayout}`);
}

// Average colour of the image border = the studio background.
async function background(buf) {
  // Median of the border pixels: the studio backdrop, ignoring any bag edge.
  const { data, info } = await sharp(buf).resize(64, 64, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const ch = [[], [], []];
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      if (x > 1 && x < info.width - 2 && y > 1 && y < info.height - 2) continue;
      const i = (y * info.width + x) * 3;
      for (let k = 0; k < 3; k++) ch[k].push(data[i + k]);
    }
  const med = (arr) => arr.sort((m, n) => m - n)[Math.floor(arr.length / 2)];
  return { r: med(ch[0]), g: med(ch[1]), b: med(ch[2]) };
}

// Pad to 4:5 portrait (the frame used on cards and the product page).
async function frame(buf) {
  const meta = await sharp(buf).metadata();
  const bg = await background(buf);
  const targetW = Math.max(meta.width, Math.round((meta.height * 4) / 5));
  const targetH = Math.round((targetW * 5) / 4);
  const padX = targetW - meta.width, padY = targetH - meta.height;
  return sharp(buf)
    .extend({ left: Math.floor(padX / 2), right: Math.ceil(padX / 2), top: Math.floor(padY / 2), bottom: Math.ceil(padY / 2), background: bg })
    .flatten({ background: bg })
    .png()
    .toBuffer();
}

// Grid panels aren't always equal: move each inner boundary to the sharpest
// straight colour step within ±12% of where an even split would put it.
async function refine(src, meta, boxes) {
  const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const colMean = (x) => { let r = 0, g = 0, b = 0; for (let y = 0; y < H; y += 2) { const i = (y * W + x) * 3; r += data[i]; g += data[i + 1]; b += data[i + 2]; } return [r, g, b]; };
  const rowMean = (y) => { let r = 0, g = 0, b = 0; for (let x = 0; x < W; x += 2) { const i = (y * W + x) * 3; r += data[i]; g += data[i + 1]; b += data[i + 2]; } return [r, g, b]; };
  const step = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  function best(nominal, size, mean) {
    const lo = Math.max(2, Math.round(nominal - size * 0.12)), hi = Math.min(size - 3, Math.round(nominal + size * 0.12));
    let bestPos = Math.round(nominal), bestVal = -1, prev = mean(lo - 1);
    for (let p = lo; p <= hi; p++) { const cur = mean(p); const v = step(cur, prev); if (v > bestVal) { bestVal = v; bestPos = p; } prev = cur; }
    return bestPos / size;
  }
  const xs = [...new Set(boxes.flatMap(([x, , w]) => [x, x + w]).map((v) => +v.toFixed(4)))].filter((v) => v > 0.01 && v < 0.99);
  const ys = [...new Set(boxes.flatMap(([, y, , h]) => [y, y + h]).map((v) => +v.toFixed(4)))].filter((v) => v > 0.01 && v < 0.99);
  const mapX = new Map(xs.map((v) => [v, best(v * W, W, colMean)]));
  const mapY = new Map(ys.map((v) => [v, best(v * H, H, rowMean)]));
  const fx = (v) => mapX.get(+v.toFixed(4)) ?? v, fy = (v) => mapY.get(+v.toFixed(4)) ?? v;
  return boxes.map(([x, y, w, h]) => { const x0 = fx(x), y0 = fy(y), x1 = fx(x + w), y1 = fy(y + h); return [x0, y0, x1 - x0, y1 - y0]; });
}

// Several bags on one seamless background (no panel lines): cut at the empty
// background columns between the bags instead.
const EVEN = new Set(["1HWteIymeV4d5UqenkBEqNeXrs9Hb2O-K", "1YPfvmeShWFZbYDM098qjJ7-ZiSr5LE7O"]);
const SEAMLESS = new Set(["1t4-NSltpbQnZgdBNQxinQUvoqMielBwp", "1p2MlvSEVl3LSHKDtJKzpFRZekeueQvw5", "1nqlaSG2EaNdJYtTp6mPSflo5QLghTJAA", "1WblYyi1E4ZG8Ljl1c4s3cwyXNextEnq1"]);
async function objectBoxes(src, count) {
  const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const px = (x, y) => { const i = (y * W + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };
  const c = [px(2, 2), px(W - 3, 2), px(2, H - 3), px(W - 3, H - 3)];
  const bg = [0, 1, 2].map((k) => c.reduce((s, p) => s + p[k], 0) / 4);
  const busy = [];
  for (let x = 0; x < W; x++) {
    let n = 0;
    for (let y = 0; y < H; y += 2) { const p = px(x, y); if (Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]) > 45) n++; }
    busy.push(n > H * 0.004);
  }
  let runs = [];
  for (let x = 0; x < W; x++) if (busy[x]) { if (runs.length && x - runs[runs.length - 1][1] <= W * 0.01) runs[runs.length - 1][1] = x; else runs.push([x, x]); }
  runs = runs.filter(([a, b]) => b - a > W * 0.02);
  while (runs.length > count) {
    let k = 0, gap = Infinity;
    for (let i = 0; i < runs.length - 1; i++) if (runs[i + 1][0] - runs[i][1] < gap) { gap = runs[i + 1][0] - runs[i][1]; k = i; }
    runs.splice(k, 2, [runs[k][0], runs[k + 1][1]]);
  }
  // Cut halfway through each gap so every bag keeps its breathing room.
  const cuts = [0];
  for (let i = 0; i < runs.length - 1; i++) cuts.push(Math.round((runs[i][1] + runs[i + 1][0]) / 2));
  cuts.push(W);
  return cuts.slice(0, -1).map((a, i) => [a / W, 0, (cuts[i + 1] - a) / W, 1]);
}

const out = {};
for (const p of manifest.products)
  for (const c of p.colourways)
    for (const img of c.images) {
      const src = fs.readFileSync(`${ROOT}/${img.file}`);
      const meta = await sharp(src).metadata();
      const boxes = !img.composite ? [[0, 0, 1, 1]] : SEAMLESS.has(img.id) ? await objectBoxes(src, layoutFor(img).length) : EVEN.has(img.id) ? layoutFor(img) : await refine(src, meta, layoutFor(img));
      out[img.id] = [];
      for (let i = 0; i < boxes.length; i++) {
        const [fx, fy, fw, fh] = boxes[i];
        // Inset a few pixels so panel gutters / divider lines don't show.
        // Panels aren't always exactly equal, so trim 2% off each side.
        const ix = img.composite && !SEAMLESS.has(img.id) ? Math.round(fw * meta.width * (EVEN.has(img.id) ? 0.04 : 0.02)) : 0;
        const iy = img.composite && !SEAMLESS.has(img.id) ? Math.round(fh * meta.height * (EVEN.has(img.id) ? 0.04 : 0.02)) : 0;
        const left = Math.round(fx * meta.width) + ix, top = Math.round(fy * meta.height) + iy;
        const width = Math.round(fw * meta.width) - ix * 2, height = Math.round(fh * meta.height) - iy * 2;
        const piece = await sharp(src).extract({ left, top, width, height }).png().toBuffer();
        const framed = await frame(piece);
        const name = `${img.id}-${i}.png`;
        fs.writeFileSync(`${ROOT}/panels/${name}`, framed);
        out[img.id].push({ file: `panels/${name}`, w: width, h: height });
      }
    }
fs.writeFileSync(`${ROOT}/panels.json`, JSON.stringify(out, null, 1));
console.log("images", Object.keys(out).length, "panels", Object.values(out).reduce((n, a) => n + a.length, 0));
