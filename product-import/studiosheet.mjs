import fs from "fs"; import path from "path"; import { createRequire } from "module";
const require = createRequire(path.resolve("package.json")); const sharp = require("sharp");
const ROOT = "C:/Users/ADMIN/OneDrive/Desktop/Divelora/product-import";
const list = JSON.parse(fs.readFileSync(`${ROOT}/studio/studio.json`, "utf8")).slice(0, 16);
const T = 220, Hh = 275, parts = [];
for (let i = 0; i < list.length; i++) parts.push({ input: await sharp(`${ROOT}/studio/${list[i].studio}`).resize(T, Hh).toBuffer(), left: (i % 8) * (T + 6), top: Math.floor(i / 8) * (Hh + 6) });
await sharp({ create: { width: 8 * (T + 6), height: 2 * (Hh + 6), channels: 3, background: "#fff" } }).composite(parts).png().toFile(`${ROOT}/studiosheet.png`);
