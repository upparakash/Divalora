// React 19 hoists <title>/<meta>/<link> rendered anywhere in the tree into
// <head> automatically — no head-management library needed for this SPA.
// In production the server also writes these tags into the HTML before it's
// sent (server/src/services/renderPage.js), so link previews on WhatsApp,
// Facebook etc. — which don't run JavaScript — show the right title/image.
export default function Seo({ title, description, image, type = "website", noindex = false, jsonLd }) {
  const fullTitle = title ? `${title} | DIVELORA` : "DIVELORA — Luxury Leather Handbags";
  const url = typeof window !== "undefined" ? `${window.location.origin}${window.location.pathname}` : undefined;

  return (
    <>
      <title>{fullTitle}</title>
      {description && <meta name="description" content={description} />}
      {noindex && <meta name="robots" content="noindex" />}
      {url && !noindex && <link rel="canonical" href={url} />}
      <meta property="og:title" content={fullTitle} />
      {description && <meta property="og:description" content={description} />}
      <meta property="og:type" content={type} />
      {url && <meta property="og:url" content={url} />}
      {image && <meta property="og:image" content={image} />}
      <meta name="twitter:card" content={image ? "summary_large_image" : "summary"} />
      {jsonLd && (
        <script
          type="application/ld+json"
          // JSON.stringify output with "<" escaped can't break out of the script tag.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\u003c") }}
        />
      )}
    </>
  );
}
