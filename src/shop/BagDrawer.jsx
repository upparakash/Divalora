import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { useShop } from "./ShopContext.js";
import BagLine from "./BagLine.jsx";
import { formatBagTotal } from "./format.js";
import { getMarket } from "../lib/market.js";
import CartOffer from "./CartOffer.jsx";
import BagRecommendations from "./BagRecommendations.jsx";

// Slide-in bag panel, opened from the header or after "Add to bag".
export default function BagDrawer() {
  const shop = useShop();
  const location = useLocation();
  const panelRef = useRef(null);
  const open = shop.bagOpen;

  useEffect(() => shop.setBagOpen(false), [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && shop.setBagOpen(false);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [open, shop]);

  const close = () => shop.setBagOpen(false);
  const { bag } = shop;

  return (
    <div className={"bag-drawer" + (open ? " is-open" : "")} aria-hidden={!open}>
      <div className="bag-drawer__scrim" onClick={close} />
      <aside className="bag-drawer__panel" role="dialog" aria-modal="true" aria-label="Shopping bag" tabIndex={-1} ref={panelRef}>
        <header className="bag-drawer__head">
          <h2>Your Bag {bag.count > 0 && <span>({bag.count})</span>}</h2>
          <button type="button" className="bag-drawer__close" onClick={close} aria-label="Close bag">
            ×
          </button>
        </header>
        {bag.lines.length === 0 ? (
          <div className="bag-drawer__empty">
            <p>Your bag is empty.</p>
            <Link to="/handbags" className="btn-outline" onClick={close}>
              Discover Handbags
            </Link>
            {open && <BagRecommendations onNavigate={close} title="You may like" limit={6} />}
          </div>
        ) : (
          <>
            <div className="bag-drawer__lines">
              <CartOffer bag={bag} compact />
              <ul className="bag-drawer__list">
                {bag.lines.map((l) => (
                  <BagLine key={l.variantId} line={l} onNavigate={close} />
                ))}
              </ul>
              {open && <BagRecommendations onNavigate={close} limit={6} />}
            </div>
            <footer className="bag-drawer__foot">
              <div className="bag-drawer__total">
                <span>Subtotal</span>
                <strong>{formatBagTotal(bag)}</strong>
              </div>
              <p className="bag-drawer__note">
                {getMarket().country === "IN" ? "Prices include GST. Delivery is calculated at checkout." : "Delivery is calculated at checkout. Import duties and taxes may be charged on delivery."}
              </p>
              <Link to="/bag" className="btn-gold bag-drawer__cta" onClick={close}>
                View Bag &amp; Checkout
              </Link>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
