// Contact sheet: one row per colourway, the planned images in order.
import fs from "fs";
import path from "path";
import { createRequire } from "module";
const require = createRequire(path.resolve("package.json"));
const sharp = require("sharp");
const ROOT = "C:/Users/ADMIN/OneDrive/Desktop/Divelora/product-import";
const plan = JSON.parse(fs.readFileSync(`${ROOT}/plan.json`, "utf8"));
const keys = process.argv.slice(2);
const T = 150, H = Math.round(T * 1.25), LABEL = 150;
const rows = [];
for (const [k, cols] of Object.entries(plan)) if (!keys.length || keys.includes(k)) for (const [c, refs] of Object.entries(cols)) rows.push({ label: `${k.slice(0, 18)} ${c.slice(0, 14)}`, refs });
const width = LABEL + 6 * (T + 4), height = rows.length * (H + 4);
const comps = [];
for (let r = 0; r < rows.length; r++) {
  const svg = `<svg width="${LABEL}" height="${H}"><text x="4" y="${H / 2}" font-size="12" font-family="Arial">${rows[r].label.replace(/&/g, "&amp;")}</text></svg>`;
  comps.push({ input: Buffer.from(svg), left: 0, top: r * (H + 4) });
  for (let i = 0; i < rows[r].refs.length && i < 6; i++) {
    const [id, n] = rows[r].refs[i].split("#");
    const buf = await sharp(`${ROOT}/panels/${id}-${n}.png`).resize(T, H, { fit: "contain", background: "#fff" }).png().toBuffer();
    comps.push({ input: buf, left: LABEL + i * (T + 4), top: r * (H + 4) });
  }
}
const out = process.env.OUT || `${ROOT}/sheet.png`;
await sharp({ create: { width, height, channels: 3, background: "#ffffff" } }).composite(comps).png().toFile(out);
console.log(out, width, height, rows.length);
