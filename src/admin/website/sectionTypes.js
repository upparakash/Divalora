export const TONE_OPTIONS = [
  { value: "charcoal", label: "Charcoal (light text)" },
  { value: "ink", label: "Black (light text)" },
  { value: "gold", label: "Warm (light text)" },
  { value: "cream", label: "Cream (dark text)" },
  { value: "line", label: "White (dark text)" },
];

// Section types the page editor can add, with a starting template for each.
export const SECTION_TYPES = [
  {
    type: "hero",
    label: "Hero banner",
    help: "Large full-width image with a headline and button. The first hero on a page shows that page's Banners slides when there are any.",
    make: () => ({ eyebrow: "", title: "New headline", subtitle: "", ctaLabel: "", ctaLink: "", tone: "charcoal", image: { src: "", alt: "" } }),
  },
  {
    type: "categoryTiles",
    label: "Category tiles",
    help: "A row of image tiles linking to collections.",
    make: () => ({ heading: "Shop by Category", subheading: "", tiles: [{ title: "Totes", caption: "", link: "/handbags/totes", image: { src: "", alt: "" } }] }),
  },
  {
    type: "categoryShowcase",
    label: "Moving category showcase",
    help: "Large category names that roll upwards over a gliding row of cut-out bags. Use photos with a transparent or white background.",
    make: () => ({ eyebrow: "", heading: "", accent: "#8c1c2b", speed: "normal", items: [] }),
  },
  {
    type: "featuredProducts",
    label: "Product showcase",
    help: "A row of products — featured, marked New, or the newest added.",
    make: () => ({ eyebrow: "", heading: "Featured This Season", source: "featured", limit: 4, layout: "slider", tabs: true }),
  },
  {
    type: "editorial",
    label: "Image + text",
    help: "A large image beside a heading, paragraph and optional button.",
    make: () => ({ eyebrow: "", title: "New story", body: "", ctaLabel: "", ctaLink: "", image: { src: "", alt: "" }, imageSide: "left", tone: "cream" }),
  },
  { type: "text", label: "Text block", help: "A centred heading and paragraphs — good for your story.", make: () => ({ eyebrow: "", heading: "", body: "" }) },
  {
    type: "pillars",
    label: "Three pillars",
    help: "Up to six short points with numerals (I, II, III…).",
    make: () => ({ items: [{ title: "First point", body: "" }, { title: "Second point", body: "" }, { title: "Third point", body: "" }] }),
  },
  { type: "quote", label: "Quote", help: "A large quotation with attribution.", make: () => ({ text: "Your quote here.", cite: "" }) },
];

export const SECTION_LABEL = Object.fromEntries(SECTION_TYPES.map((t) => [t.type, t.label]));

export function sectionSummary(s) {
  switch (s.type) {
    case "categoryTiles":
      return `${s.heading || "Tiles"} · ${s.tiles?.length || 0} tile(s)`;
    case "categoryShowcase":
      return `Moving categories · ${s.items?.length || 0} bag(s)`;
    case "featuredProducts":
      return `${s.heading || "Products"} · ${s.layout === "grid" ? s.limit : "slider of"} ${s.source === "new" ? "new" : s.source === "newest" ? "newest" : "featured"}`;
    case "pillars":
      return s.items?.map((i) => i.title).join(" · ");
    case "quote":
      return `“${s.text}”`;
    case "text":
      return s.heading || (s.body || "").slice(0, 80);
    default:
      return s.title;
  }
}
