// Carries the new bag names into image-library alt text, the showcase and the popup.
import fs from "fs";
const S = "file:///C:/Users/ADMIN/OneDrive/Desktop/Divelora/server/src";
const { Media } = await import(`${S}/models/index.js`);
const { getAllContent, saveContent } = await import(`${S}/services/content.js`);
const OLD = { "Kamal Woven Shoulder Bag": "Daisy Woven Shoulder Bag", "Chandra Half-Moon Hobo": "Demi Hobo", "Mira East-West Flap Bag": "Vela Flap Bag", "Rani Top Handle": "Remi Top Handle", "Saanjh Drawstring Hobo": "Dusk Drawstring Hobo", "Noor Zip Tote": "Atlas Zip Tote", "Raat Zip Tote": "Noir Zip Tote", "Ratna Chain Flap Bag": "Opal Chain Bag", "Ratna Large Flap Bag": "Opal Large Flap Bag", "Ira Woven Crescent": "Halo Woven Hobo", "Zoya Charm Tote": "Muse Tote", "Lehar Woven Tote": "Tide Woven Tote", "Sherni Ring-Handle Bag": "Fauve Ring Bag", "Tara Top Handle": "Juno Top Handle", "Shatranj Woven Mini": "Gambit Woven Mini", "Gulmohar Phone Wallet": "Flora Phone Pouch" };
const swap = (t) => { for (const [a, b] of Object.entries(OLD)) t = t.split(a).join(b); return t; };
let n = 0;
for (const m of await Media.findAll()) { const alt = swap(m.alt || ""); if (alt !== m.alt) { m.alt = alt; await m.save(); n++; } }
console.log("media alts", n);
const all = await getAllContent();
for (const key of ["page:home", "popup"]) {
  const v = JSON.parse(swap(JSON.stringify(all[key])));
  console.log(key, (await saveContent(key, v, null))?.error || "saved");
}
process.exit(0);
