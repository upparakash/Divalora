import { Link } from "react-router-dom";
import { mediaUrl } from "../lib/siteConfig.js";
import { formatPrice } from "../lib/format.js";
import { useShop } from "./ShopContext.js";
import { optionLabel } from "./format.js";

function thumb(line) {
  const f = line.product.image;
  if (!f) return null;
  const stem = f.replace(/\.[^.]+$/, "");
  return line.product.imageVariants.includes(f)
    ? mediaUrl(`products/${line.product.slug}/${stem}-400.webp`)
    : mediaUrl(`products/${line.product.slug}/${f}`);
}

// One product line in the bag drawer / bag page, with quantity controls.
export default function BagLine({ line, onNavigate }) {
  const shop = useShop();
  const soldOut = line.variant.availability === "sold_out";
  const img = thumb(line);
  const set = (q) => shop.setQuantity(line.variantId, q).catch((err) => shop.flash(err.message));

  return (
    <li className={"bag-line" + (soldOut ? " is-sold-out" : "")}>
      <Link to={`/product/${line.product.slug}`} className="bag-line__img" onClick={onNavigate}>
        {img ? <img src={img} alt="" loading="lazy" /> : <span />}
      </Link>
      <div className="bag-line__info">
        <Link to={`/product/${line.product.slug}`} className="bag-line__name" onClick={onNavigate}>
          {line.product.name}
        </Link>
        {optionLabel(line.variant) && <span className="bag-line__opt">{optionLabel(line.variant)}</span>}
        <span className="bag-line__price">{formatPrice(line.variant.price, line.product.currency)}</span>
        {soldOut ? (
          <span className="bag-line__warn">Sold out — remove to continue</span>
        ) : (
          line.variant.availability === "low_stock" && <span className="bag-line__warn">Only {line.variant.left} left</span>
        )}
        <div className="bag-line__qty">
          {!soldOut && (
            <div className="qty" role="group" aria-label={`Quantity of ${line.product.name}`}>
              <button type="button" onClick={() => set(line.quantity - 1)} aria-label="Decrease quantity">
                −
              </button>
              <span aria-live="polite">{line.quantity}</span>
              <button
                type="button"
                onClick={() => set(line.quantity + 1)}
                disabled={line.quantity >= 5 || (line.variant.left !== undefined && line.quantity >= line.variant.left)}
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>
          )}
          <button type="button" className="bag-line__remove" onClick={() => set(0)}>
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}
