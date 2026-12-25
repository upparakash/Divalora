const S = "file:///C:/Users/ADMIN/OneDrive/Desktop/Divelora/server/src";
const { getAllContent } = await import(`${S}/services/content.js`);
const all = await getAllContent();
const strip = (o) => JSON.stringify(o, (k, v) => (k === "image" || k === "src" ? undefined : v));
for (const [k, v] of Object.entries(all)) console.log("=====", k, "\n", strip(v));
process.exit(0);
