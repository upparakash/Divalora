import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ImagePanel from "./ImagePanel.jsx";
import Stars from "./Stars.jsx";
import { productImageUrl, productImageSrcSet } from "../lib/api.js";
import { formatPrice } from "../lib/format.js";
import { saleInfo } from "../lib/sale.js";
import { colorways, swatchColor } from "../lib/colors.js";
import WishlistButton from "../shop/WishlistButton.jsx";
import { useShop } from "../shop/ShopContext.js";

const TONES = ["gold", "cream", "charcoal", "line", "ink"];

// Grid is 2 columns on phones, 3 on tablets, 4 on desktop (see ProductGrid.css).
const GRID_SIZES = "(max-width: 720px) 50vw, (max-width: 1100px) 33vw, 25vw";

// Product card: packshot (second photo on hover), sale / badge stickers,
// wishlist heart, quick "Add to bag", name, colourway, colour dots, rating
// and price (with the struck-through "was" price when marked down).
// details={false} shows just the name (the homepage slider), with a
// "Discover" label that slides up over the photo on hover.
export default function ProductCard({ item, index = 0, sizes = GRID_SIZES, quickAdd = true, details = true }) {
  const [failed, setFailed] = useState(() => new Set());
  // Hovering or tapping a colour dot shows that colour's photos.
  const [active, setActive] = useState(null);

  const at = (filename) => {
    const i = filename ? (item.images || []).indexOf(filename) : -1;
    return i >= 0 ? i : null;
  };
  const activeVariant = active ? item.variants?.find((v) => v.colorway === active && v.images?.length) : null;
  const primaryIndex = activeVariant ? at(activeVariant.images[0]) ?? 0 : 0;
  const hoverIndex = activeVariant ? at(activeVariant.images[1]) : 1;
  const ok = (i) => i !== null && !failed.has(i);
  const markFailed = (i) => setFailed((f) => new Set(f).add(i));

  const primary = ok(primaryIndex) ? productImageUrl(item, primaryIndex) : null;
  const hover = ok(hoverIndex) ? productImageUrl(item, hoverIndex) : null;
  const sale = item.priceOnRequest ? null : saleInfo(item);
  const colors = colorways(item);
  const to = `/product/${item.slug}${active ? `?colour=${encodeURIComponent(active)}` : ""}`;
  const rating = Number(item.ratingAvg);

  return (
    <div className="products__item">
      <div className="products__frame">
        <Link to={to} className="products__media">
          {primary ? (
            <>
              <img
                className="products__img products__img--primary"
                key={primaryIndex}
                src={primary}
                srcSet={productImageSrcSet(item, primaryIndex)}
                sizes={sizes}
                alt={active ? `${item.name} in ${active}` : item.name}
                loading={index < 4 ? "eager" : "lazy"}
                onError={() => markFailed(primaryIndex)}
              />
              {hover && (
                <img
                  className="products__img products__img--hover"
                  key={hoverIndex}
                  src={hover}
                  srcSet={productImageSrcSet(item, hoverIndex)}
                  sizes={sizes}
                  alt=""
                  loading="lazy"
                  onError={() => markFailed(hoverIndex)}
                />
              )}
            </>
          ) : (
            <ImagePanel className="products__placeholder" tone={TONES[index % TONES.length]} caption={item.isNew ? "New Season" : item.category} fill />
          )}
          {!details && (
            <span className="products__discover" aria-hidden="true">
              Discover
            </span>
          )}
        </Link>
        <Stickers item={item} sale={sale} />
        <WishlistButton product={item} className="wish-btn--card" />
        {quickAdd && !item.soldOut && !item.priceOnRequest && <QuickAdd item={item} />}
      </div>
      <div className="products__info">
        <h3>
          <Link to={to} tabIndex={-1}>
            {item.name}
          </Link>
        </h3>
        {details && colors.length > 0 && (
          <span className="products__edition">
            {active || (colors.length > 1 ? `${colors.length} colours` : colors[0])}
          </span>
        )}
        {details && colors.length > 1 && (
          <span className="products__dots" role="group" aria-label="Colours">
            {colors.slice(0, 6).map((c) => (
              <button
                key={c}
                type="button"
                className={"products__dot" + (c === active ? " is-active" : "")}
                style={{ background: swatchColor(c) }}
                aria-label={`Show ${c}`}
                aria-pressed={c === active}
                onMouseEnter={() => setActive(c)}
                onFocus={() => setActive(c)}
                onClick={() => setActive(c)}
              />
            ))}
            {colors.length > 6 && <em>+{colors.length - 6}</em>}
          </span>
        )}
        {details && item.ratingCount > 0 && (
          <span className="products__rating">
            <Stars value={rating} size={11} />
            <span>({item.ratingCount})</span>
          </span>
        )}
        {!details ? null : item.priceOnRequest ? (
          <span className="products__price">Price on request</span>
        ) : (
        <span className="products__price">
          {sale && <s className="products__was">{formatPrice(sale.was, item.currency)}</s>}
          <span className={sale ? "products__now" : undefined}>{formatPrice(item.price, item.currency)}</span>
        </span>
        )}
      </div>
    </div>
  );
}

// Corner stickers: Sold out wins; otherwise the sale "−X%" and the
// product's own badge ("New", "Bestseller", "Festive edit"…).
export function Stickers({ item, sale = saleInfo(item) }) {
  if (item.soldOut) return <span className="products__badge">Sold out</span>;
  const badge = item.badge || (item.isNew ? "New" : null);
  if (!sale && !badge) return null;
  return (
    <span className="products__stickers">
      {sale && <span className="sticker sticker--sale">−{sale.percent}%</span>}
      {badge && <span className="sticker">{badge}</span>}
    </span>
  );
}

// One-tap add for single-option bags; bags with several options open the
// product page to choose.
function QuickAdd({ item }) {
  const shop = useShop();
  const navigate = useNavigate();
  const [state, setState] = useState("idle"); // idle | adding | added
  const buyable = (item.variants || []).filter((v) => v.availability !== "sold_out");
  const single = buyable.length === 1;

  async function add(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!single) return navigate(`/product/${item.slug}`);
    if (state !== "idle") return;
    setState("adding");
    try {
      await shop.addToBag(buyable[0], item);
      setState("added");
      setTimeout(() => setState("idle"), 2200);
    } catch {
      setState("idle");
    }
  }

  if (!shop || !buyable.length) return null;
  return (
    <button type="button" className={`products__quick is-${state}`} onClick={add} aria-label={single ? `Add ${item.name} to bag` : `Choose options for ${item.name}`}>
      {state === "added" ? "Added to bag ✓" : state === "adding" ? "Adding…" : single ? "Add to bag" : "Choose options"}
    </button>
  );
}
