import { mediaUrl } from "./siteConfig.js";

// Content images are either bundled site files ("/editorial/x.webp") or
// image-library uploads ("content/img-abc.jpg", which have WebP sizes).
export function contentImage(image) {
  const src = image?.src;
  if (!src) return { src: null, srcSet: undefined, alt: "" };
  if (src.startsWith("/")) return { src, srcSet: undefined, alt: image.alt || "" };
  const stem = src.replace(/\.[^.]+$/, "");
  return {
    src: mediaUrl(src),
    srcSet: [800, 1600].map((w) => `${mediaUrl(`${stem}-${w}.webp`)} ${w}w`).join(", "),
    alt: image.alt || "",
  };
}
