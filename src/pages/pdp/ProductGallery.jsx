import { useEffect, useRef, useState } from "react";
import ImagePanel from "../../components/ImagePanel.jsx";
import { Stickers } from "../../components/ProductCard.jsx";
import { productImageUrl, productImageSrcSet } from "../../lib/api.js";
import ZoomViewer from "./ZoomViewer.jsx";
import "./ProductGallery.css";

// Product photos: on desktop a tall editorial stack (the first photo full
// width, the rest in pairs) beside the sticky details; on phones a
// full-bleed swipe row with a counter. Any photo opens the zoom viewer.
export default function ProductGallery({ product, indices, onBroken }) {
  const [viewer, setViewer] = useState(null); // photo index or null
  const [current, setCurrent] = useState(0);
  const rowRef = useRef(null);

  // Back to the first photo when the colour changes.
  const key = indices.join(",");
  useEffect(() => {
    setCurrent(0);
    rowRef.current?.scrollTo({ left: 0 });
  }, [key]);

  if (!indices.length) {
    return (
      <div className="pgal">
        <div className="pgal__frame pgal__frame--hero">
          <ImagePanel tone="cream" fill title={product.name} caption={product.category} />
        </div>
      </div>
    );
  }

  const onScroll = () => {
    const el = rowRef.current;
    if (el) setCurrent(Math.round(el.scrollLeft / el.clientWidth));
  };

  return (
    <div className="pgal">
      <div className="pgal__grid" ref={rowRef} onScroll={onScroll}>
        {indices.map((i, j) => (
          <button
            key={`${key}-${i}`}
            type="button"
            className={`pgal__frame${j === 0 ? " pgal__frame--hero" : ""}${j === indices.length - 1 && j % 2 === 1 ? " pgal__frame--wide" : ""}`}
            style={{ "--d": `${Math.min(j, 4) * 90}ms` }}
            onClick={() => setViewer(i)}
            aria-label={`Zoom photo ${j + 1} of ${product.name}`}
          >
            <img
              src={productImageUrl(product, i)}
              srcSet={productImageSrcSet(product, i)}
              sizes="(max-width: 900px) 100vw, (max-width: 1400px) 58vw, 820px"
              alt={j === 0 ? product.name : ""}
              loading={j < 2 ? "eager" : "lazy"}
              fetchPriority={j === 0 ? "high" : undefined}
              draggable={false}
              onError={() => onBroken(i)}
            />
            <span className="pgal__zoom" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="6.5" />
                <path d="M16 16l4.5 4.5M11 8v6M8 11h6" />
              </svg>
            </span>
          </button>
        ))}
      </div>
      <Stickers item={product} />
      {indices.length > 1 && (
        <div className="pgal__counter" aria-hidden="true">
          <span>
            {current + 1} / {indices.length}
          </span>
          <i style={{ "--p": (current + 1) / indices.length }} />
        </div>
      )}
      {viewer !== null && <ZoomViewer product={product} indices={indices} start={viewer} onClose={() => setViewer(null)} />}
    </div>
  );
}
