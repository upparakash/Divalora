import { useState } from "react";
import { accountApi } from "../lib/accountApi.js";
import { formatPrice } from "../lib/format.js";
import { useShop } from "./ShopContext.js";
import WishlistButton from "./WishlistButton.jsx";
import { optionLabel } from "./format.js";
import { saleInfo } from "../lib/sale.js";
import { productImageUrl } from "../lib/api.js";

function Price({ product, price }) {
  const sale = saleInfo(product, price);
  if (!sale) return <span className="pdp__price">{formatPrice(price, product.currency)}</span>;
  return (
    <span className="pdp__price">
      <s className="pdp-price-was">{formatPrice(sale.was, product.currency)}</s>
      <span className="pdp-price-now">{formatPrice(price, product.currency)}</span>
      <span className="pdp-price-off">−{sale.percent}%</span>
    </span>
  );
}

// Product page buying block: option picker, availability, Add to Bag,
// wishlist, and "Notify me" when the chosen option is sold out.
export default function VariantPicker({ product, selected, onSelect }) {
  const shop = useShop();
  const variants = product.variants || [];
  const variant = variants.find((v) => v.id === selected) || variants[0];
  const [busy, setBusy] = useState(false);

  const colours = [...new Set(variants.map((v) => v.colorway).filter(Boolean))];

  // Pick the option matching a changed colour/size, keeping the other choice when possible.
  function choose(colorway, size) {
    const match =
      variants.find((v) => (v.colorway || null) === (colorway ?? null) && (v.size || null) === (size ?? null)) ||
      variants.find((v) => (colorway ? v.colorway === colorway : v.size === size));
    if (match) onSelect(match.id);
  }

  // A colour's own first photo, as its swatch.
  function thumb(v) {
    const file = v?.images?.[0];
    const i = file ? (product.images || []).indexOf(file) : -1;
    return i >= 0 ? productImageUrl(product, i) : null;
  }

  function colourPicker() {
    if (colours.length === 1) return <p className="pdp__colorway">Colour: {colours[0]}</p>;
    if (colours.length < 2 || !variant) return null;
    return (
      <fieldset className="pdp-opts">
        <legend>
          Colour: <strong>{variant.colorway}</strong>
        </legend>
        <div className="pdp-opts__list">
          {colours.map((c) => {
            const v = variants.find((x) => x.colorway === c && (!variant.size || x.size === variant.size)) || variants.find((x) => x.colorway === c);
            return (
              <button
                key={c}
                type="button"
                className={"pdp-opt" + (thumb(v) ? " pdp-opt--swatch" : "") + (c === variant.colorway ? " is-active" : "") + (!product.priceOnRequest && v?.availability === "sold_out" ? " is-sold-out" : "")}
                aria-pressed={c === variant.colorway}
                aria-label={c}
                title={c}
                onClick={() => choose(c, variant.size)}
              >
                {thumb(v) ? <img src={thumb(v)} alt="" loading="lazy" /> : c}
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  }

  if (product.priceOnRequest) {
    // No confirmed price yet: enquiry / WhatsApp below instead of buying.
    // Colours still switch the photos.
    return (
      <div className="pdp-buy">
        <span className="pdp__price">Price on request</span>
        {colourPicker()}
        <p className="pdp-stock">Ask a Client Advisor for price and availability.</p>
        <WishlistButton product={product} withLabel className="pdp-buy__wish" />
      </div>
    );
  }

  if (!variant) {
    // No buyable options set up yet — enquiry/WhatsApp only.
    return (
      <div className="pdp-buy">
        <Price product={product} price={product.price} />
        <WishlistButton product={product} withLabel className="pdp-buy__wish" />
      </div>
    );
  }

  const sizes = [...new Set(variants.map((v) => v.size).filter(Boolean))];
  const soldOut = variant.availability === "sold_out";

  async function add() {
    setBusy(true);
    try {
      await shop.addToBag(variant, product);
    } catch (err) {
      shop.flash(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pdp-buy">
      <Price product={product} price={variant.price} />

      {colourPicker()}

      {sizes.length > 1 && (
        <fieldset className="pdp-opts">
          <legend>
            Size: <strong>{variant.size}</strong>
          </legend>
          <div className="pdp-opts__list">
            {sizes.map((s) => {
              const v = variants.find((x) => x.size === s && x.colorway === variant.colorway);
              return (
                <button
                  key={s}
                  type="button"
                  disabled={!v}
                  className={"pdp-opt" + (s === variant.size ? " is-active" : "") + (v?.availability === "sold_out" ? " is-sold-out" : "")}
                  aria-pressed={s === variant.size}
                  onClick={() => choose(variant.colorway, s)}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <p className={`pdp-stock pdp-stock--${variant.availability}`} role="status">
        {soldOut ? "Sold out" : variant.availability === "low_stock" ? `Only ${variant.left} left` : "In stock"}
      </p>

      <div className="pdp-buy__actions">
        {soldOut ? (
          <NotifyMe variant={variant} product={product} />
        ) : (
          <button className="btn-gold pdp-buy__add" onClick={add} disabled={busy}>
            {busy ? "Adding…" : "Add to Bag"}
          </button>
        )}
        <WishlistButton product={product} className="pdp-buy__wish" />
      </div>
    </div>
  );
}

function NotifyMe({ variant, product }) {
  const shop = useShop();
  const [open, setOpen] = useState(false);
  const [contact, setContact] = useState(shop.customer?.email || shop.customer?.phone || "");
  const [state, setState] = useState("idle");
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setState("sending");
    setError(null);
    const isEmail = contact.includes("@");
    try {
      await accountApi.stockAlert({ variantId: variant.id, email: isEmail ? contact : undefined, phone: isEmail ? undefined : contact });
      setState("done");
    } catch (err) {
      setError(err.message);
      setState("idle");
    }
  }

  if (state === "done") {
    return (
      <p className="shop-success pdp-notify__done" role="status">
        We'll let you know when the {product.name}
        {optionLabel(variant) ? ` (${optionLabel(variant)})` : ""} is back.
      </p>
    );
  }
  if (!open) {
    return (
      <button className="btn-outline pdp-buy__add" onClick={() => setOpen(true)}>
        Notify Me When Available
      </button>
    );
  }
  return (
    <form className="pdp-notify" onSubmit={submit}>
      <label htmlFor="notify-contact" className="sr-only">
        Email or mobile
      </label>
      <input id="notify-contact" required autoFocus placeholder="Email or mobile number" value={contact} onChange={(e) => setContact(e.target.value)} />
      <button className="btn-gold" type="submit" disabled={state === "sending"}>
        Notify Me
      </button>
      {error && <p className="shop-error">{error}</p>}
    </form>
  );
}
