import fs from "fs";
import path from "path";
import { createRequire } from "module";
const require = createRequire(path.resolve("package.json"));
const sharp = require("sharp");
const ROOT = "C:/Users/ADMIN/OneDrive/Desktop/Divelora/product-import";
const list = JSON.parse(fs.readFileSync(`${ROOT}/cutouts/cutouts.json`, "utf8")).filter((o) => o.file);
const C = 7, S = 200, LH = 18;
const comps = [];
list.forEach((o, i) => {
  comps.push({ input: `${ROOT}/cutouts/${o.file}`, x: (i % C) * S, y: Math.floor(i / C) * (S + LH), o });
});
const parts = [];
for (const c of comps) {
  const b = await sharp(c.input).resize(S - 16, S - 16, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } }).png().toBuffer();
  parts.push({ input: b, left: c.x + 8, top: c.y + 8 });
  parts.push({ input: Buffer.from(`<svg width="${S}" height="${LH}"><text x="4" y="13" font-size="11" font-family="Arial">${(list.indexOf(c.o) + ". " + c.o.file).slice(0, 34).replace(/&/g, "&amp;")}</text></svg>`), left: c.x, top: c.y + S });
}
const rows = Math.ceil(list.length / C);
await sharp({ create: { width: C * S, height: rows * (S + LH), channels: 3, background: process.env.BG || "#ffffff" } }).composite(parts).png().toFile(process.env.OUT || `${ROOT}/cutsheet.png`);
