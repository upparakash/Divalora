import { productImageUrl } from "./api.js";

// schema.org Product data so Google can show price and availability.
// Also built on the server (renderPage.js) — keep the two in step.
export function productJsonLd(product, origin) {
  const images = (product.images || []).map((_, i) => {
    const u = productImageUrl(product, i);
    return u.startsWith("http") ? u : `${origin}${u}`;
  });
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.styleCode,
    mpn: product.styleCode,
    description: product.description || undefined,
    image: images.length ? images : undefined,
    category: product.category,
    color: product.colorway || undefined,
    material: product.material || undefined,
    brand: { "@type": "Brand", name: "DIVELORA" },
    aggregateRating:
      product.ratingCount > 0
        ? { "@type": "AggregateRating", ratingValue: Number(product.ratingAvg).toFixed(1), reviewCount: product.ratingCount, bestRating: 5, worstRating: 1 }
        : undefined,
    offers: product.priceOnRequest ? undefined : {
      "@type": "Offer",
      url: `${origin}/product/${product.slug}`,
      priceCurrency: product.currency,
      price: Number(product.price).toFixed(2),
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };
}

export function organizationJsonLd(origin, settings = {}) {
  const sameAs = ["instagramUrl", "facebookUrl", "pinterestUrl", "youtubeUrl"].map((k) => settings[k]).filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "DIVELORA",
    legalName: settings.legalName || undefined,
    url: origin,
    logo: `${origin}/favicon-180.png`,
    sameAs: sameAs.length ? sameAs : undefined,
    contactPoint:
      settings.supportPhone || settings.supportEmail
        ? {
            "@type": "ContactPoint",
            contactType: "customer service",
            telephone: settings.supportPhone || undefined,
            email: settings.supportEmail || undefined,
            areaServed: "IN",
          }
        : undefined,
  };
}
