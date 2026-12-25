import { Link } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import ProductCard from "./ProductCard.jsx";
import { getCategories, getProducts } from "../lib/api.js";
import { CATEGORIES } from "../lib/categories.js";
import { contentImage } from "../lib/contentImage.js";
import { colorways, swatchColor } from "../lib/colors.js";
import "./ProductGrid.css";
import "./ProductSlider.css";

// About 4 cards on desktop, 2.5 on tablets, 1.4 on phones (see ProductSlider.css).
const SLIDE_SIZES = "(max-width: 720px) 72vw, (max-width: 1100px) 40vw, 24vw";
const SLIDER_LIMIT = 12;

// Laptops and desktops get the pinned gallery: the section holds still and
// scrolling down glides the bags sideways. Touch screens, small windows and
// reduced-motion settings keep the ordinary swipeable row.
const PIN_QUERY =
  "(min-width: 1101px) and (min-height: 680px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

function canPin() {
  return typeof window !== "undefined" && Boolean(window.CSS?.supports?.("overflow", "clip")) && window.matchMedia(PIN_QUERY).matches;
}

function usePinnable() {
  const [ok, setOk] = useState(canPin);
  useEffect(() => {
    const mq = window.matchMedia(PIN_QUERY);
    const on = () => setOk(canPin());
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return ok;
}

// The colour the section's ground drifts towards while a bag is in focus.
function tintOf(item) {
  const name = colorways(item)[0] || item.variants?.[0]?.colorway || "";
  const first = String(name).split(/\s*(?:&|\/|\+)\s*/)[0];
  const c = swatchColor(first);
  return /^#|^rgb/i.test(c) ? c : "";
}

// A row of products that scrolls sideways with snapping. It bleeds off the
// right edge and has arrows, a progress line and, optionally, category tabs
// that filter the row in place.
export default function ProductSlider({ section }) {
  const [tab, setTab] = useState("all");
  const [tabs, setTabs] = useState([]);
  const [items, setItems] = useState(null);

  // Offer only the categories that have products.
  useEffect(() => {
    if (section.tabs === false) return;
    getCategories()
      .then((rows) => {
        const byLabel = Object.fromEntries(rows.map((r) => [r.category, r.count]));
        setTabs(CATEGORIES.filter((c) => byLabel[c.label] > 0));
      })
      .catch(() => setTabs([]));
  }, [section.tabs]);

  useEffect(() => {
    let live = true;
    setItems(null);
    const query =
      tab !== "all"
        ? { category: CATEGORIES.find((c) => c.slug === tab)?.label, sort: "curated", limit: SLIDER_LIMIT }
        : section.source === "new"
          ? { isNew: true, sort: "curated", limit: SLIDER_LIMIT }
          : section.source === "newest"
            ? { sort: "newest", limit: SLIDER_LIMIT }
            : { featured: true, sort: "curated", limit: SLIDER_LIMIT };
    getProducts(query)
      .then((data) => {
        if (!live) return;
        // Photographed products first, so the row never opens on placeholders.
        const withPhotos = data.items.filter((p) => p.images?.length > 0);
        const without = data.items.filter((p) => !(p.images?.length > 0));
        setItems([...withPhotos, ...without]);
      })
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
  }, [tab, section.source]);

  // Reveal effects start when the section scrolls into view.
  const sectionRef = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || inView) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -30% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView, items]);

  const pinnable = usePinnable();
  const pinned = pinnable && (items === null || items.length > 0);
  const wrapRef = useRef(null);
  const chooseTab = (slug) => {
    setTab(slug);
    // Mid-gallery, go back to its start so the new row opens from the top.
    const wrap = wrapRef.current;
    if (pinned && wrap && wrap.getBoundingClientRect().top < 0) {
      window.scrollTo({ top: wrap.getBoundingClientRect().top + window.scrollY, behavior: "smooth" });
    }
  };

  // Hide the whole section only when the unfiltered row is empty.
  if (tab === "all" && items && items.length === 0) return null;

  return (
    <section ref={sectionRef} className={`home-featured pslider${inView ? " is-inview" : ""}${pinned ? " is-pinned" : ""}`}>
      <div className="pslider__pinwrap" ref={wrapRef}>
      <div className="pslider__pin">
      <div className="pslider__head container">
        <div className="pslider__titles">
          {section.heading && (
            <h2 aria-label={section.heading}>
              {section.heading.split(" ").map((w, i) => (
                <span key={i} className="pslider__word" aria-hidden="true">
                  <span style={{ "--w": i }}>{w}</span>
                </span>
              ))}
            </h2>
          )}
        </div>
        {tabs.length > 0 && (
          <div className="pslider__tabs" role="tablist" aria-label="Filter by category">
            {[{ slug: "all", plural: "All" }, ...tabs].map((c) => (
              <button
                key={c.slug}
                type="button"
                role="tab"
                aria-selected={tab === c.slug}
                className={`pslider__tab${tab === c.slug ? " is-active" : ""}`}
                onClick={() => chooseTab(c.slug)}
              >
                {c.slug === "wallets" ? "Small leather goods" : c.plural.charAt(0) + c.plural.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        )}
      </div>
      {items ? (
        items.length ? (
          <Track
            key={tab}
            items={items}
            label={section.heading || "Products"}
            pinned={pinned}
            lead={tab === "all" && section.story?.enabled && section.story.items?.length > 0 ? <StoryTile story={section.story} /> : null}
          />
        ) : (
          <p className="products-state">Nothing in this category yet.</p>
        )
      ) : (
        <div className="pslider__skeleton" aria-hidden="true" />
      )}
      </div>
      </div>
      <div className="pslider__more container">
        <Link to={tab === "all" ? "/handbags" : `/handbags/${tab}`}>
          {tab === "all" ? "Discover all handbags" : `Discover all ${(tabs.find((c) => c.slug === tab)?.slug === "wallets" ? "small leather goods" : tabs.find((c) => c.slug === tab)?.plural || "").toLowerCase()}`}
        </Link>
      </div>
    </section>
  );
}

// The colour-block tile that opens the row: a cut-out bag on the brand
// colour, changing every few seconds, with a short line of copy.
const STORY_SIZES = "(max-width: 720px) 70vw, (max-width: 1100px) 40vw, 26vw";

function StoryTile({ story }) {
  const items = story.items;
  const [index, setIndex] = useState(0);
  const ref = useRef(null);
  const paused = useRef(false);

  useEffect(() => {
    if (items.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(ref.current);
    const timer = setInterval(() => {
      if (visible && !paused.current && !document.hidden) setIndex((i) => (i + 1) % items.length);
    }, 3800);
    return () => {
      clearInterval(timer);
      io.disconnect();
    };
  }, [items.length]);

  const current = items[index] || items[0];
  const to = `/product/${current.product}${current.colour ? `?colour=${encodeURIComponent(current.colour)}` : ""}`;
  const external = /^https?:/i.test(story.ctaLink || "");
  const pause = (v) => () => {
    paused.current = v;
  };

  return (
    <div className="pslider__slide pslider__slide--story" ref={ref} data-tint={story.accent || undefined}>
      <article className="pstory" style={{ "--pstory": story.accent }} onMouseEnter={pause(true)} onMouseLeave={pause(false)} onFocus={pause(true)} onBlur={pause(false)}>
        <div className="pstory__copy">
          {story.title && <h3 className="pstory__title">{story.title}</h3>}
          {story.text && <p className="pstory__text">{story.text}</p>}
          {story.ctaLabel &&
            story.ctaLink &&
            (external ? (
              <a className="pstory__cta" href={story.ctaLink} target="_blank" rel="noreferrer">
                {story.ctaLabel}
              </a>
            ) : (
              <Link className="pstory__cta" to={story.ctaLink}>
                {story.ctaLabel}
              </Link>
            ))}
        </div>
        <Link className="pstory__stage" to={to} aria-label={current.image.alt || "View this bag"} draggable={false}>
          {items.map((it, j) => {
            const img = contentImage(it.image);
            return (
              <img
                key={`${it.product}-${j}`}
                className={`pstory__bag${j === index ? " is-on" : ""}`}
                src={img.src}
                srcSet={img.srcSet}
                sizes={STORY_SIZES}
                alt=""
                loading="lazy"
                draggable={false}
              />
            );
          })}
        </Link>
        {items.length > 1 && (
          <div className="pstory__dots">
            {items.map((it, j) => (
              <button key={j} type="button" aria-label={`Show ${it.image.alt || `bag ${j + 1}`}`} aria-pressed={j === index} onClick={() => setIndex(j)} />
            ))}
          </div>
        )}
      </article>
    </div>
  );
}

const pad = (n) => String(n).padStart(2, "0");

function Track({ items, label, lead, pinned }) {
  const ref = useRef(null);
  const barRef = useRef(null);
  const cursorRef = useRef(null);
  const pointer = useRef({ x: 0, y: 0, cx: 0, cy: 0, on: false });
  const hoverTint = useRef(null);
  const [state, setState] = useState({ start: true, end: false, thumb: 1, from: 1, to: 1 });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const thumb = el.scrollWidth ? Math.min(1, Math.round((el.clientWidth / el.scrollWidth) * 1000) / 1000) : 1;
    const pos = max > 0 ? el.scrollLeft / max : 0;
    // The progress line moves every frame, so it is written straight to the
    // element instead of going through React.
    if (barRef.current) {
      barRef.current.style.width = `${thumb * 100}%`;
      barRef.current.style.left = `${pos * (1 - thumb) * 100}%`;
    }
    // Which products are fully in view, for the "01–04 / 12" counter.
    const left = el.scrollLeft;
    const right = left + el.clientWidth;
    const seen = [...el.querySelectorAll(".pslider__slide:not(.pslider__slide--story)")]
      .map((s, i) => ({ i, a: s.offsetLeft, b: s.offsetLeft + s.offsetWidth }))
      .filter(({ a, b }) => a >= left - 4 && b <= right + 4)
      .map(({ i }) => i + 1);
    const next = {
      start: el.scrollLeft <= 2,
      end: el.scrollLeft >= max - 2,
      thumb,
      from: seen.length ? seen[0] : 0,
      to: seen.length ? seen[seen.length - 1] : 0,
    };
    setState((prev) =>
      prev.start === next.start && prev.end === next.end && prev.thumb === next.thumb && prev.from === next.from && prev.to === next.to
        ? prev
        : next
    );
  }, []);

  // The motion loop, running only while the section is on screen:
  // - pinned: page scroll drives the row, eased so it glides;
  // - each photo drifts inside its frame (parallax) by its distance from
  //   the centre of the screen;
  // - the ground takes on the colour of the bag in focus;
  // - the cursor disc trails the pointer.
  useEffect(() => {
    const el = ref.current;
    const section = el.closest(".pslider");
    const wrap = el.closest(".pslider__pinwrap");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let visible = false;
    let current = el.scrollLeft;
    let tint = "";
    const last = new WeakMap();

    const size = () => {
      if (!wrap) return;
      wrap.style.height = pinned ? `${window.innerHeight + Math.max(0, el.scrollWidth - el.clientWidth)}px` : "";
    };

    const frame = () => {
      raf = 0;
      if (pinned && wrap) {
        const max = el.scrollWidth - el.clientWidth;
        const travel = wrap.offsetHeight - window.innerHeight;
        const p = travel > 0 ? Math.min(1, Math.max(0, -wrap.getBoundingClientRect().top / travel)) : 0;
        const target = p * max;
        current += (target - current) * 0.11;
        if (Math.abs(target - current) < 0.4) current = target;
        if (Math.abs(el.scrollLeft - current) >= 0.4) el.scrollLeft = current;
      }

      const vw = window.innerWidth;
      let best = null;
      let bestD = Infinity;
      for (const s of el.children) {
        if (!s.classList.contains("pslider__slide")) continue;
        const r = s.getBoundingClientRect();
        const d = (r.left + r.width / 2 - vw / 2) / vw;
        if (!reduce) {
          const v = Math.max(-1, Math.min(1, d)).toFixed(3);
          if (last.get(s) !== v) {
            last.set(s, v);
            s.style.setProperty("--d", v);
          }
        }
        if (r.right > 0 && r.left < vw && Math.abs(d) < bestD) {
          bestD = Math.abs(d);
          best = s;
        }
      }
      const t = hoverTint.current || best?.dataset.tint;
      if (t && t !== tint) {
        tint = t;
        section.style.setProperty("--tint", t);
      }

      const c = cursorRef.current;
      const pt = pointer.current;
      if (c && pt.on) {
        pt.cx += (pt.x - pt.cx) * 0.2;
        pt.cy += (pt.y - pt.cy) * 0.2;
        c.style.transform = `translate3d(${pt.cx.toFixed(1)}px, ${pt.cy.toFixed(1)}px, 0)`;
      }

      if (visible) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && visible) raf = requestAnimationFrame(frame);
    };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      kick();
    });
    io.observe(section);

    // A sideways trackpad swipe moves the pinned row too.
    const onWheel = (e) => {
      if (!pinned || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      window.scrollBy(0, e.deltaX);
    };
    el.addEventListener("wheel", onWheel, { passive: false });

    const onResize = () => {
      size();
      measure();
    };
    size();
    measure();
    const ro = new ResizeObserver(onResize);
    ro.observe(el);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("resize", onResize);
      el.removeEventListener("wheel", onWheel);
      // Leave the height in place while a new tab loads, so the page doesn't
      // jump; clear it only when the gallery stops being pinned.
      if (!pinned && wrap) wrap.style.height = "";
    };
  }, [measure, items, pinned]);

  const wrapTop = () => {
    const wrap = ref.current?.closest(".pslider__pinwrap");
    return wrap ? wrap.getBoundingClientRect().top + window.scrollY : 0;
  };

  // Move by the number of whole cards that are visible.
  const step = (dir) => {
    const el = ref.current;
    const card = el.querySelector(".pslider__slide:not(.pslider__slide--story)");
    if (!card) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const per = card.offsetWidth + gap;
    const visible = Math.max(1, Math.floor((el.clientWidth - parseFloat(getComputedStyle(el).paddingLeft)) / per));
    if (pinned) {
      // Pinned, the row follows the page: one pixel down is one pixel along.
      const max = el.scrollWidth - el.clientWidth;
      const to = Math.max(0, Math.min(max, el.scrollLeft + dir * visible * per));
      window.scrollTo({ top: wrapTop() + to, behavior: "smooth" });
    } else {
      el.scrollBy({ left: dir * visible * per, behavior: "smooth" });
    }
  };

  // Mouse drag-to-scroll (touch already scrolls natively). A drag doesn't
  // count as a click on the card underneath.
  const drag = useRef(null);
  const onPointerDown = (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag.current = { x: e.clientX, left: ref.current.scrollLeft, top: wrapTop(), moved: false };
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 5) {
      d.moved = true;
      ref.current.classList.add("is-dragging");
      ref.current.setPointerCapture(e.pointerId);
      cursorRef.current?.classList.add("is-grab");
    }
    if (!d.moved) return;
    if (pinned) {
      const max = ref.current.scrollWidth - ref.current.clientWidth;
      window.scrollTo(0, d.top + Math.max(0, Math.min(max, d.left - dx * 1.4)));
    } else {
      ref.current.scrollLeft = d.left - dx;
    }
  };
  const endDrag = () => {
    const d = drag.current;
    cursorRef.current?.classList.remove("is-grab");
    if (!d) return;
    // Snapping is off while dragging; turning it back on settles the row on
    // the nearest card.
    ref.current.classList.remove("is-dragging");
    drag.current = d.moved ? { suppressClick: true } : null;
    setTimeout(() => {
      if (drag.current?.suppressClick) drag.current = null;
    }, 0);
  };
  const onClickCapture = (e) => {
    if (drag.current?.suppressClick) {
      e.preventDefault();
      e.stopPropagation();
      drag.current = null;
    }
  };
  const onKeyDown = (e) => {
    if (!pinned || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
    e.preventDefault();
    step(e.key === "ArrowRight" ? 1 : -1);
  };

  // The cursor disc: "Drag" over the row, "View" over a photo, a small dot
  // over buttons so they stay easy to aim at.
  const onMouseMove = (e) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    const pt = pointer.current;
    const c = cursorRef.current;
    if (!c) return;
    if (!pt.on) {
      pt.cx = e.clientX;
      pt.cy = e.clientY;
      pt.on = true;
      c.classList.add("is-on");
    }
    pt.x = e.clientX;
    pt.y = e.clientY;
    const t = e.target;
    const small = t.closest("button, .wish-btn, .products__info a");
    const view = !small && t.closest(".products__media, .pstory__stage");
    c.classList.toggle("is-small", Boolean(small));
    c.classList.toggle("is-view", Boolean(view));
    const text = view ? "View" : "Drag";
    if (c.firstChild.textContent !== text) c.firstChild.textContent = text;
    const slide = t.closest(".pslider__slide");
    hoverTint.current = slide?.dataset.tint || null;
  };
  const onMouseLeave = () => {
    pointer.current.on = false;
    cursorRef.current?.classList.remove("is-on");
    hoverTint.current = null;
  };

  const scrollable = state.thumb < 0.999;

  return (
    <div className="pslider__body" onPointerMove={onMouseMove} onPointerLeave={onMouseLeave}>
      <div
        ref={ref}
        className="pslider__track"
        role="region"
        aria-label={label}
        tabIndex={0}
        onScroll={measure}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
      >
        {lead}
        {items.map((item, i) => (
          <div key={item.id ?? item.slug} className="pslider__slide" style={{ "--i": i }} data-tint={tintOf(item) || undefined}>
            <ProductCard item={item} index={i} sizes={SLIDE_SIZES} quickAdd={false} details={false} />
          </div>
        ))}
      </div>
      <div className="pslider__cursor" ref={cursorRef} aria-hidden="true">
        <span>Drag</span>
      </div>
      {scrollable && (
        <>
          <button type="button" className="pslider__edge pslider__edge--prev" onClick={() => step(-1)} disabled={state.start} aria-label="Previous products" tabIndex={-1}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <button type="button" className="pslider__edge pslider__edge--next" onClick={() => step(1)} disabled={state.end} aria-label="Next products" tabIndex={-1}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </>
      )}
      {scrollable && (
        <div className="pslider__foot container">
          <div className="pslider__progress" aria-hidden="true">
            <span ref={barRef} style={{ width: `${state.thumb * 100}%` }} />
          </div>
          <span className="pslider__counter" aria-hidden="true">
            {state.from ? (state.from === state.to ? pad(state.from) : `${pad(state.from)}–${pad(state.to)}`) : pad(1)} <em>/ {pad(items.length)}</em>
          </span>
          <div className="pslider__arrows">
            <button type="button" className="pslider__arrow" onClick={() => step(-1)} disabled={state.start} aria-label="Previous products">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <button type="button" className="pslider__arrow" onClick={() => step(1)} disabled={state.end} aria-label="Next products">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
