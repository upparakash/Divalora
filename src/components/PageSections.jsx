import { useEffect, useState } from "react";
import BannerCarousel from "./BannerCarousel.jsx";
import CategoryShowcase from "./CategoryShowcase.jsx";
import CollectionGrid from "./CollectionGrid.jsx";
import EditorialSplit from "./EditorialSplit.jsx";
import ProductGrid from "./ProductGrid.jsx";
import ProductSlider from "./ProductSlider.jsx";
import { getProducts } from "../lib/api.js";
import { contentImage } from "../lib/contentImage.js";
import "../pages/About.css";
import "./PageSections.css";

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

// Renders a page built in Admin → Website → Pages. `placement` ties the hero
// to that page's Banners (uploaded slides show first; the hero section's own
// text and image are used when there are none).
export default function PageSections({ sections, placement }) {
  let heroDone = false;
  return (sections || [])
    .filter((s) => s.visible !== false)
    .map((s) => {
      switch (s.type) {
        case "hero": {
          const first = !heroDone;
          heroDone = true;
          const imgInfo = contentImage(s.image);
          const fallback = {
            title: s.title,
            subtitle: s.subtitle,
            ctaLabel: s.ctaLabel,
            ctaTo: s.ctaLink,
            tone: s.tone,
            mediaUrl: imgInfo.src,
            posterUrl: imgInfo.src,
            mediaSrcSet: imgInfo.srcSet,
          };
          // Only the first hero is linked to the page's banner slides.
          return first ? (
            <div key={s.id} className={placement === "home" ? "home-hero-bleed" : undefined}>
              <BannerCarousel placement={placement} fallback={fallback} />
            </div>
          ) : (
            <BannerCarousel key={s.id} placement={null} fallback={fallback} />
          );
        }
        case "categoryTiles":
          return (
            <CollectionGrid
              key={s.id}
              heading={s.heading}
              subheading={s.subheading}
              items={s.tiles.map((t, i) => {
                const im = contentImage(t.image);
                return {
                  title: t.title,
                  caption: t.caption,
                  to: t.link,
                  tone: ["cream", "charcoal", "gold", "line", "ink"][i % 5],
                  image: im.src,
                  imageSrcSet: im.srcSet,
                  imageAlt: im.alt,
                };
              })}
            />
          );
        case "categoryShowcase":
          return <CategoryShowcase key={s.id} section={s} />;
        case "featuredProducts":
          return s.layout === "grid" ? <FeaturedProducts key={s.id} section={s} /> : <ProductSlider key={s.id} section={s} />;
        case "editorial": {
          const im = contentImage(s.image);
          return (
            <EditorialSplit
              key={s.id}
              title={s.title}
              copy={s.body}
              ctaLabel={s.ctaLabel}
              ctaTo={s.ctaLink}
              tone={s.tone}
              image={im.src}
              imageSrcSet={im.srcSet}
              imageAlt={im.alt}
              reverse={s.imageSide === "right"}
            />
          );
        }
        case "text":
          return (
            <div key={s.id} className="about-intro">
              {s.heading && <h2>{s.heading}</h2>}
              {s.body
                .split(/\n\s*\n/)
                .filter(Boolean)
                .map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
            </div>
          );
        case "pillars":
          return (
            <div key={s.id} className="pillars container">
              {s.items.map((p, i) => (
                <div key={i} className="pillar">
                  <span className="pillar__num">{ROMAN[i]}</span>
                  <h3>{p.title}</h3>
                  <p>{p.body}</p>
                </div>
              ))}
            </div>
          );
        case "quote":
          return (
            <div key={s.id} className="quote container">
              <blockquote>&ldquo;{s.text}&rdquo;</blockquote>
              {s.cite && <cite>{s.cite}</cite>}
            </div>
          );
        default:
          return null;
      }
    });
}

function FeaturedProducts({ section }) {
  const [items, setItems] = useState(null);

  useEffect(() => {
    const query =
      section.source === "new"
        ? { isNew: true, sort: "curated", limit: 12 }
        : section.source === "newest"
          ? { sort: "newest", limit: 12 }
          : { featured: true, sort: "curated", limit: 12 };
    getProducts(query)
      .then((data) => {
        // Prefer photographed products so the section never looks empty.
        const photographed = data.items.filter((p) => p.images?.length > 0);
        setItems((photographed.length ? photographed : data.items).slice(0, section.limit));
      })
      .catch(() => setItems([]));
  }, [section.source, section.limit]);

  if (items && items.length === 0) return null;
  return (
    <section className="home-featured">
      {section.heading && (
        <div className="collection__head container">
          {section.heading && <h2>{section.heading}</h2>}
        </div>
      )}
      {items ? <ProductGrid items={items} /> : <div className="products-skeleton" aria-hidden="true" />}
    </section>
  );
}
