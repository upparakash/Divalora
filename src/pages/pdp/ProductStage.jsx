import { useEffect, useRef, useState } from "react";
import ImagePanel from "../../components/ImagePanel.jsx";
import { productImageUrl, productImageSrcSet } from "../../lib/api.js";
import ZoomViewer from "./ZoomViewer.jsx";
import "./ProductGallery.css";
import "./ProductStage.css";

const SHOWN_THUMBS = 6;

// The first screen of the product page: one photo filling the screen on its
// own studio colour, with a soft vignette; the bag's name in a pill at the
// bottom (tap it for the details, or the phone for a Client Advisor); photo
// thumbnails and arrows bottom-right. Click the photo to zoom.
export default function ProductStage({ product, indices, priceText, onBroken, onDetails, onContact }) {
  const [pos, setPos] = useState(0);
  const [viewer, setViewer] = useState(null);
  const [ground, setGround] = useState(null);
  const touch = useRef(null);
  const nameRef = useRef(null);
  const [marquee, setMarquee] = useState(false);
  const key = indices.join(",");
  const index = indices[Math.min(pos, indices.length - 1)];

  useEffect(() => setPos(0), [key]);

  // Preload the next photo so the arrows feel instant.
  useEffect(() => {
    if (indices.length < 2) return;
    const img = new Image();
    img.src = productImageUrl(product, indices[(pos + 1) % indices.length]);
  }, [pos, indices, product]);

  // Long names scroll gently inside the pill.
  useEffect(() => {
    const el = nameRef.current;
    if (!el) return;
    const check = () => setMarquee(el.scrollWidth > el.clientWidth + 2);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [product.name, priceText]);

  // Keyboard ←/→ change photo while the stage is on screen.
  useEffect(() => {
    const onKey = (e) => {
      if (viewer !== null || e.target.closest?.("input, textarea, select, [contenteditable]")) return;
      if (window.scrollY > window.innerHeight * 0.6) return;
      if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  function step(d) {
    if (indices.length < 2) return;
    setPos((p) => (p + d + indices.length) % indices.length);
  }

  // Match the stage to the photo's own background, read from its corners,
  // so the photo melts into the screen.
  function sampleGround(img) {
    try {
      const c = document.createElement("canvas");
      const w = (c.width = 40);
      const h = (c.height = 50);
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      const px = [
        [1, 1],
        [w - 2, 1],
        [1, h - 2],
        [w - 2, h - 2],
      ].map(([x, y]) => ctx.getImageData(x, y, 1, 1).data);
      const avg = [0, 1, 2].map((k) => Math.round(px.reduce((s, p) => s + p[k], 0) / px.length));
      setGround(`rgb(${avg.join(" ")})`);
    } catch {
      setGround(null);
    }
  }

  if (!indices.length) {
    return (
      <section className="pstage">
        <div className="pstage__photo">
          <ImagePanel tone="cream" fill title={product.name} caption={product.category} />
        </div>
      </section>
    );
  }

  const extra = indices.length - SHOWN_THUMBS;

  return (
    <section
      className="pstage"
      style={ground ? { "--pstage-ground": ground } : undefined}
      aria-roledescription="carousel"
      aria-label={`${product.name} photos`}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 45) step(dx < 0 ? 1 : -1);
      }}
    >
      <button type="button" className="pstage__photo" onClick={() => setViewer(index)} aria-label={`Zoom photo ${pos + 1} of ${indices.length}`}>
        <img
          key={index}
          className="pstage__img"
          src={productImageUrl(product, index)}
          srcSet={productImageSrcSet(product, index)}
          sizes="(max-width: 900px) 100vw, 70vw"
          alt={pos === 0 ? product.name : `${product.name}, photo ${pos + 1}`}
          fetchPriority={pos === 0 ? "high" : undefined}
          draggable={false}
          onLoad={(e) => sampleGround(e.currentTarget)}
          onError={() => onBroken(index)}
        />
      </button>
      <div className="pstage__vignette" aria-hidden="true" />

      <div className="pstage__bar">
        <div className="pstage__pill">
          <button type="button" className="pstage__name" onClick={onDetails} aria-label={`${product.name}, ${priceText}. Show details`}>
            <span ref={nameRef} className={`pstage__name-track${marquee ? " is-marquee" : ""}`}>
              <span>
                {product.name}
                <em>{priceText}</em>
              </span>
              {marquee && (
                <span aria-hidden="true">
                  {product.name}
                  <em>{priceText}</em>
                </span>
              )}
            </span>
          </button>
          <button type="button" className="pstage__call" onClick={onContact} aria-label="Contact a Client Advisor">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.6 3.5h2.6l1.4 4-2 1.4a11 11 0 0 0 5.9 5.9l1.4-2 4 1.4v2.6a1.8 1.8 0 0 1-1.9 1.8A15.8 15.8 0 0 1 4.8 5.4a1.8 1.8 0 0 1 1.8-1.9z" />
            </svg>
          </button>
        </div>

        {indices.length > 1 && (
          <div className="pstage__nav">
            <div className="pstage__thumbs" role="tablist" aria-label="Photos">
              {indices.slice(0, SHOWN_THUMBS).map((i, j) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={j === pos}
                  aria-label={`Photo ${j + 1}`}
                  className={`pstage__thumb${j === pos ? " is-active" : ""}`}
                  onClick={() => setPos(j)}
                >
                  <img src={productImageUrl(product, i)} srcSet={productImageSrcSet(product, i)} sizes="40px" alt="" loading="lazy" />
                </button>
              ))}
              {extra > 0 && (
                <button type="button" className={`pstage__thumb pstage__more${pos >= SHOWN_THUMBS ? " is-active" : ""}`} onClick={() => setViewer(indices[SHOWN_THUMBS])} aria-label={`${extra} more photos`}>
                  +{extra}
                </button>
              )}
            </div>
            <div className="pstage__arrows">
              <button type="button" onClick={() => step(-1)} aria-label="Previous photo">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M14.5 6l-6 6 6 6" />
                </svg>
              </button>
              <button type="button" onClick={() => step(1)} aria-label="Next photo">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9.5 6l6 6-6 6" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {indices.length > 1 && (
          <div className="pstage__dots" aria-hidden="true">
            {indices.map((i, j) => (
              <i key={i} className={j === pos ? "is-active" : ""} />
            ))}
          </div>
        )}
      </div>

      {viewer !== null && <ZoomViewer product={product} indices={indices} start={viewer} onClose={() => setViewer(null)} />}
    </section>
  );
}
