import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getProducts } from "../lib/api.js";
import { CATEGORIES } from "../lib/categories.js";
import { contentImage } from "../lib/contentImage.js";
import { formatPrice } from "../lib/format.js";
import "./CategoryShowcase.css";

// Shorter names for the big rolling titles (the menu keeps the full ones).
const SHORT = { wallets: "Small Leather Goods" };
const SMALL = new Set(["Mini Bag", "Wallet", "Clutch"]);
const SPEED = { slow: 7, normal: 5, fast: 3.4 }; // seconds per bag in the strip
const ROLL_MS = 2800;

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Homepage "shop by category": category names roll upwards in large type
// while cut-out bags glide across beneath them. Built in Admin → Website →
// Pages from a list of cut-out photos, each tied to a product.
export default function CategoryShowcase({ section }) {
  const [products, setProducts] = useState(null);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [hovering, setHovering] = useState(false);
  const [roll, setRoll] = useState({ i: 0, animate: true });
  const rootRef = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let live = true;
    getProducts({ limit: 60 })
      .then((d) => live && setProducts(Object.fromEntries(d.items.map((p) => [p.slug, p]))))
      .catch(() => live && setProducts({}));
    return () => {
      live = false;
    };
  }, []);

  // Only animate while the section is on screen.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return setVisible(true);
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Bags whose product is live, mixed so the same design doesn't sit side by side.
  const items = useMemo(() => {
    if (!products) return [];
    const live = (section.items || []).filter((it) => products[it.product]);
    const byProduct = new Map();
    for (const it of live) byProduct.set(it.product, [...(byProduct.get(it.product) || []), it]);
    const queues = [...byProduct.values()];
    const mixed = [];
    for (let round = 0; mixed.length < live.length; round++) for (const q of queues) if (q[round]) mixed.push(q[round]);
    return mixed.map((it) => ({ ...it, p: products[it.product] }));
  }, [products, section.items]);

  const names = useMemo(() => {
    const present = new Set(items.map((it) => it.p.category));
    return CATEGORIES.filter((c) => present.has(c.label)).map((c) => ({ ...c, title: SHORT[c.slug] || c.plural }));
  }, [items]);

  const moving = playing && visible && !hovering;
  const canRoll = names.length > 1;

  useEffect(() => {
    if (!moving || !canRoll) return;
    const t = setInterval(() => setRoll((r) => ({ i: r.i + 1, animate: true })), ROLL_MS);
    return () => clearInterval(t);
  }, [moving, canRoll]);

  // After rolling onto the copy of the first name, jump back without animating.
  function onRollEnd() {
    if (roll.i >= names.length) setRoll({ i: 0, animate: false });
  }

  if (products && !items.length) return null;

  const reel = canRoll ? [...names, ...names] : names;
  const duration = `${Math.max(20, items.length * (SPEED[section.speed] || SPEED.normal))}s`;

  return (
    <section
      ref={rootRef}
      className={"cshow" + (playing ? "" : " is-paused") + (canRoll ? "" : " is-single")}
      style={{ "--cshow-accent": section.accent || "#8c1c2b", "--cshow-duration": duration }}
      aria-labelledby={`cshow-${section.id}`}
    >
      <h2 id={`cshow-${section.id}`} className={section.heading ? "cshow__heading" : "sr-only"}>
        {section.heading || "Shop by category"}
      </h2>

      <div className="cshow__names" onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)} onFocus={() => setHovering(true)} onBlur={() => setHovering(false)}>
        <ul
          className="cshow__reel"
          style={{ transform: `translateY(calc(${-roll.i} * var(--cshow-line)))`, transition: roll.animate ? undefined : "none" }}
          onTransitionEnd={onRollEnd}
        >
          {reel.map((c, i) => {
            const copy = i >= names.length;
            return (
              <li key={`${c.slug}-${i}`} aria-hidden={copy || undefined}>
                <Link to={`/handbags/${c.slug}`} tabIndex={copy ? -1 : undefined}>
                  {c.title}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="cshow__strip" onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}>
        <ul className={"cshow__track" + (moving ? "" : " is-stopped")}>
          {[0, 1].map((copy) =>
            items.map((it, i) => {
              const im = contentImage(it.image);
              const price = it.p.priceOnRequest ? "Price on request" : formatPrice(it.p.price, it.p.currency);
              return (
                <li key={`${copy}-${i}`} className={"cshow__item" + (SMALL.has(it.p.category) ? " is-small" : "")} aria-hidden={copy ? true : undefined}>
                  <Link to={`/product/${it.p.slug}${it.colour ? `?colour=${encodeURIComponent(it.colour)}` : ""}`} tabIndex={copy ? -1 : undefined}>
                    <span className="cshow__img">
                      <img src={im.src} srcSet={im.srcSet} sizes="280px" alt={copy ? "" : im.alt || it.p.name} loading="lazy" decoding="async" draggable="false" />
                    </span>
                    <span className="cshow__label">
                      <span className="cshow__name">{it.p.name}</span>
                      <span className="cshow__price">{price}</span>
                    </span>
                  </Link>
                </li>
              );
            })
          )}
        </ul>
      </div>

      <button type="button" className="cshow__toggle" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause the moving categories" : "Play the moving categories"}>
        {playing ? (
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <rect x="3.5" y="2.5" width="3" height="11" fill="none" stroke="currentColor" />
            <rect x="9.5" y="2.5" width="3" height="11" fill="none" stroke="currentColor" />
          </svg>
        ) : (
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4.5 2.5v11l9-5.5z" fill="none" stroke="currentColor" />
          </svg>
        )}
      </button>
    </section>
  );
}
