import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { engagementApi } from "../lib/accountApi.js";
import { productImageUrl } from "../lib/api.js";
import { formatPrice } from "../lib/format.js";
import { saleInfo } from "../lib/sale.js";
import { useShop } from "./ShopContext.js";
import "./cartOffer.css";
import "./bagRecs.css";

// "Complete the look" row in the bag: pieces from the same families as what's
// in it, with a one-tap add for single-option bags.
export default function BagRecommendations({ onNavigate, title = "Complete the look", limit = 6 }) {
  const shop = useShop();
  const ids = [...new Set(shop.bag.lines.map((l) => l.product.id))];
  const key = ids.sort((a, b) => a - b).join(",");
  const [items, setItems] = useState(null);
  const trackRef = useRef(null);

  useEffect(() => {
    let live = true;
    engagementApi
      .recommendations(key ? key.split(",") : [], limit)
      .then((rows) => live && setItems(rows))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
  }, [key, limit]);

  if (!items?.length) return null;
  const bagCurrency = shop.bag.lines[0]?.product.currency;
  const shown = bagCurrency ? items.filter((p) => p.currency === bagCurrency) : items;
  if (!shown.length) return null;

  return (
    <section className="bag-recs" aria-label={title}>
      <div className="bag-recs__head">
        <h3>{title}</h3>
        <div className="bag-recs__arrows">
          <button type="button" aria-label="Scroll left" onClick={() => trackRef.current?.scrollBy({ left: -220, behavior: "smooth" })}>
            ‹
          </button>
          <button type="button" aria-label="Scroll right" onClick={() => trackRef.current?.scrollBy({ left: 220, behavior: "smooth" })}>
            ›
          </button>
        </div>
      </div>
      <div className="bag-recs__track" ref={trackRef}>
        {shown.map((p, i) => (
          <Rec key={p.id} product={p} index={i} onNavigate={onNavigate} />
        ))}
      </div>
    </section>
  );
}

function Rec({ product, index, onNavigate }) {
  const shop = useShop();
  const [state, setState] = useState("idle");
  const img = productImageUrl(product);
  const buyable = (product.variants || []).filter((v) => v.availability !== "sold_out");
  const sale = saleInfo(product);

  async function add() {
    if (buyable.length !== 1 || state !== "idle") return;
    setState("adding");
    try {
      const wasOpen = shop.bagOpen;
      await shop.addToBag(buyable[0], product);
      if (!wasOpen) shop.setBagOpen(false);
      setState("added");
      setTimeout(() => setState("idle"), 1800);
    } catch (err) {
      shop.flash(err.message);
      setState("idle");
    }
  }

  return (
    <article className="bag-rec" style={{ "--i": index }}>
      <Link to={`/product/${product.slug}`} className="bag-rec__img" onClick={onNavigate}>
        {img ? <img src={img} alt={product.name} loading="lazy" /> : <span>{product.category}</span>}
        {sale && <span className="bag-rec__off">−{sale.percent}%</span>}
      </Link>
      <Link to={`/product/${product.slug}`} className="bag-rec__name" onClick={onNavigate}>
        {product.name}
      </Link>
      <span className="bag-rec__price">
        {sale && <s>{formatPrice(sale.was, product.currency)}</s>} {formatPrice(product.price, product.currency)}
      </span>
      {buyable.length === 1 ? (
        <button type="button" className={`bag-rec__add is-${state}`} onClick={add} disabled={state === "adding"}>
          {state === "added" ? "Added ✓" : state === "adding" ? "Adding…" : "+ Add"}
        </button>
      ) : (
        <Link to={`/product/${product.slug}`} className="bag-rec__add" onClick={onNavigate}>
          Choose
        </Link>
      )}
    </article>
  );
}
