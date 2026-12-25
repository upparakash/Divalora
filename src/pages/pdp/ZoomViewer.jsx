import { useCallback, useEffect, useRef, useState } from "react";
import { productImageUrl, productImageSrcSet } from "../../lib/api.js";

const MIN = 1;
const MAX = 4;
const STEP = 0.5;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Full-screen photo viewer: zoom in and out with the buttons, the mouse
// wheel, a double click or a pinch; drag to move around a zoomed photo;
// arrows and thumbnails to change photo. Esc, ←/→, + / − and 0 work too.
export default function ZoomViewer({ product, indices, start, onClose }) {
  const [pos, setPos] = useState(Math.max(0, indices.indexOf(start)));
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const stageRef = useRef(null);
  const imgRef = useRef(null);
  const closeRef = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const index = indices[pos];

  // Keep a zoomed photo's edges from leaving the screen.
  const fit = useCallback((s, x, y) => {
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage || !img || s <= 1) return { s: Math.max(MIN, s), x: 0, y: 0 };
    const maxX = Math.max(0, (img.offsetWidth * s - stage.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * s - stage.clientHeight) / 2);
    return { s, x: clamp(x, -maxX, maxX), y: clamp(y, -maxY, maxY) };
  }, []);

  // Zoom to `next`, keeping the point (px, py) — relative to the stage
  // centre — where it is on screen.
  const zoomTo = useCallback(
    (next, px = 0, py = 0) => {
      setView((v) => {
        const s = clamp(next, MIN, MAX);
        const k = s / v.s;
        return fit(s, px - (px - v.x) * k, py - (py - v.y) * k);
      });
    },
    [fit]
  );

  const centrePoint = (clientX, clientY) => {
    const r = stageRef.current.getBoundingClientRect();
    return [clientX - (r.left + r.width / 2), clientY - (r.top + r.height / 2)];
  };

  const go = useCallback(
    (d) => {
      setPos((p) => (p + d + indices.length) % indices.length);
      setView({ s: 1, x: 0, y: 0 });
    },
    [indices.length]
  );

  // Lock page scroll, focus the close button, keyboard shortcuts.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "+" || e.key === "=") setView((v) => fit(clamp(v.s + STEP, MIN, MAX), v.x, v.y));
      else if (e.key === "-") setView((v) => fit(clamp(v.s - STEP, MIN, MAX), v.x, v.y));
      else if (e.key === "0") setView({ s: 1, x: 0, y: 0 });
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose, go, fit]);

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const el = stageRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      const [px, py] = centrePoint(e.clientX, e.clientY);
      setView((v) => {
        const s = clamp(v.s * Math.exp(-e.deltaY * 0.0022), MIN, MAX);
        const k = s / v.s;
        return fit(s, px - (px - v.x) * k, py - (py - v.y) * k);
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [fit]);

  useEffect(() => {
    const onResize = () => setView((v) => fit(v.s, v.x, v.y));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [fit]);

  // Drag to pan; two fingers to pinch.
  const onPointerDown = (e) => {
    stageRef.current.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 2) {
      const [a, b] = pts;
      gesture.current = { type: "pinch", dist: Math.hypot(a.x - b.x, a.y - b.y), start: view, mid: centrePoint((a.x + b.x) / 2, (a.y + b.y) / 2) };
    } else {
      gesture.current = { type: "pan", x: e.clientX, y: e.clientY, start: view, moved: false };
    }
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.type === "pinch" && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const s = clamp(g.start.s * (Math.hypot(a.x - b.x, a.y - b.y) / g.dist), MIN, MAX);
      const k = s / g.start.s;
      const [px, py] = g.mid;
      setView(fit(s, px - (px - g.start.x) * k, py - (py - g.start.y) * k));
    } else if (g.type === "pan") {
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) g.moved = true;
      if (g.start.s > 1) setView(fit(g.start.s, g.start.x + dx, g.start.y + dy));
    }
  };
  const onPointerUp = (e) => {
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    // A swipe on an unzoomed photo changes photo.
    if (g?.type === "pan" && g.start.s === 1 && pointers.current.size === 0) {
      const dx = e.clientX - g.x;
      if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
    }
    gesture.current = pointers.current.size ? gesture.current : null;
  };
  const onDoubleClick = (e) => {
    const [px, py] = centrePoint(e.clientX, e.clientY);
    if (view.s > 1) setView({ s: 1, x: 0, y: 0 });
    else zoomTo(2.5, px, py);
  };

  const zoomed = view.s > 1.01;

  return (
    <div className="zoomv" role="dialog" aria-modal="true" aria-label={`${product.name} photos`}>
      <div className="zoomv__top">
        <span className="zoomv__count">
          {pos + 1} / {indices.length}
        </span>
        <button ref={closeRef} type="button" className="zoomv__close" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
      </div>

      {indices.length > 1 && (
        <div className="zoomv__thumbs" role="tablist" aria-label="Photos">
          {indices.map((i, j) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={j === pos}
              className={`zoomv__thumb${j === pos ? " is-active" : ""}`}
              onClick={() => {
                setPos(j);
                setView({ s: 1, x: 0, y: 0 });
              }}
              aria-label={`Photo ${j + 1}`}
            >
              <img src={productImageUrl(product, i)} srcSet={productImageSrcSet(product, i)} sizes="80px" alt="" />
            </button>
          ))}
        </div>
      )}

      <div
        ref={stageRef}
        className={`zoomv__stage${zoomed ? " is-zoomed" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
      >
        <img
          key={index}
          ref={imgRef}
          className="zoomv__img"
          src={productImageUrl(product, index)}
          srcSet={productImageSrcSet(product, index)}
          sizes="100vw"
          alt={`${product.name}, photo ${pos + 1}`}
          draggable={false}
          style={{ transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.s})` }}
        />
      </div>

      {indices.length > 1 && (
        <>
          <button type="button" className="zoomv__nav zoomv__nav--prev" onClick={() => go(-1)} aria-label="Previous photo">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button type="button" className="zoomv__nav zoomv__nav--next" onClick={() => go(1)} aria-label="Next photo">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </>
      )}

      <div className="zoomv__controls">
        <button type="button" onClick={() => zoomTo(view.s - STEP)} disabled={view.s <= MIN} aria-label="Zoom out">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14" />
          </svg>
        </button>
        <span className="zoomv__level" aria-live="polite">
          {Math.round(view.s * 100)}%
        </span>
        <button type="button" onClick={() => zoomTo(view.s + STEP)} disabled={view.s >= MAX} aria-label="Zoom in">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14M12 5v14" />
          </svg>
        </button>
        <span className="zoomv__sep" aria-hidden="true" />
        <button type="button" className="zoomv__reset" onClick={() => setView({ s: 1, x: 0, y: 0 })} disabled={!zoomed}>
          Reset
        </button>
      </div>
      <p className="zoomv__hint">{zoomed ? "Drag to move around" : "Scroll, pinch or double-click to zoom"}</p>
    </div>
  );
}
