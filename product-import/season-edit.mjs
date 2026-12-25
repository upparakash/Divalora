// Adds the intro line and the opening colour-block tile to the homepage's
// "Season's Edit" slider.
import { getContent, saveContent } from "../server/src/services/content.js";

const home = await getContent("page:home");
const s = home.sections.find((x) => x.type === "featuredProducts");
if (!s) throw new Error("No featured section");
s.intro = "New shapes in saturated leather and woven textures, made to be carried every day.";
s.story = {
  enabled: true,
  eyebrow: "In focus",
  title: "Colour, carried lightly.",
  text: "Polished top handles in ivory and cognac, and a ring-handle bag in gold leopard.",
  ctaLabel: "Discover the edit",
  ctaLink: "/handbags",
  accent: "#8c1c2b",
  items: [
    { product: "turnlock-top-handle", colour: "Ivory", image: { src: "content/img-my01r3ng63e16f.jpg", alt: "Juno Top Handle in Ivory" } },
    { product: "leopard-ring-handle-bag", colour: "Gold Leopard", image: { src: "content/img-my01r3d37bc0fc.jpg", alt: "Fauve Ring Bag in Gold Leopard" } },
    { product: "turnlock-top-handle", colour: "Cognac", image: { src: "content/img-my01r3wk299aa6.jpg", alt: "Juno Top Handle in Cognac" } },
  ],
};
await saveContent("page:home", home, null);
const after = (await getContent("page:home")).sections.find((x) => x.type === "featuredProducts");
console.log(JSON.stringify({ intro: after.intro, story: { ...after.story, items: after.story.items.length } }));
process.exit(0);
