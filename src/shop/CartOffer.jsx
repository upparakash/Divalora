import { useEffect, useRef, useState } from "react";
import { cartOfferStatus } from "./cartOfferStatus.js";
import { formatPrice } from "../lib/format.js";
import "./cartOffer.css";

// Number that rolls to its new value.
function useCountUp(target, ms = 600) {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    if (a === target || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      from.current = target;
      setValue(target);
      return;
    }
    let raf;
    const tick = (t) => {
      const k = Math.min(1, (t - start) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      setValue(a + (target - a) * eased);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = target;
    };
  }, [target, ms]);
  return value;
}

// "Add ₹100 more to unlock 20% off": a progress strip that fills as the bag
// grows, the amount rolls down, the line nudges on every change and a little
// burst plays when the offer unlocks. In the bag's (the shopper's) currency.
export default function CartOffer({ bag, compact = false }) {
  const status = bag.lines.length > 0 && bag.currency ? cartOfferStatus(bag.subtotal, bag.currency) : null;
  const shortfall = useCountUp(status?.shortfall || 0);
  const saving = useCountUp(status?.discount || 0);
  const [bump, setBump] = useState(0);
  const [burst, setBurst] = useState(false);
  const prev = useRef(null);

  useEffect(() => {
    if (!status) return;
    const was = prev.current;
    prev.current = status;
    if (!was) return;
    if (was.shortfall !== status.shortfall || was.unlocked !== status.unlocked) setBump((b) => b + 1);
    if (!was.unlocked && status.unlocked) {
      setBurst(true);
      const t = setTimeout(() => setBurst(false), 1400);
      return () => clearTimeout(t);
    }
  }, [status?.shortfall, status?.unlocked]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!status || !status.showPrompt) return null;

  return (
    <div className={`cart-offer${status.unlocked ? " is-unlocked" : ""}${compact ? " cart-offer--compact" : ""}`} role="status" aria-live="polite">
      <div className="cart-offer__row">
        <span className="cart-offer__icon" aria-hidden="true">
          {status.unlocked ? (
            <svg viewBox="0 0 24 24" width="18" height="18">
              <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="18" height="18">
              <path d="M20 12v8H4v-8M2 7h20v5H2zM12 20V7M12 7c-1.5-3-5-3.5-5-1.2C7 7 9.5 7 12 7zm0 0c1.5-3 5-3.5 5-1.2C17 7 14.5 7 12 7z" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinejoin="round" />
            </svg>
          )}
        </span>
        <p key={bump} className="cart-offer__text">
          {status.unlocked ? (
            <>
              Yay! <strong>{status.percent}% off unlocked</strong> — you save <strong>{formatPrice(Math.round(saving), bag.currency)}</strong>
            </>
          ) : (
            <>
              Add <strong className="cart-offer__amount">{formatPrice(Math.ceil(shortfall), bag.currency)}</strong> more to unlock <strong>{status.percent}% off</strong>
            </>
          )}
        </p>
      </div>
      <div className="cart-offer__track" aria-hidden="true">
        <span style={{ transform: `scaleX(${status.progress})` }} />
      </div>
      {burst && (
        <div className="cart-offer__burst" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ "--a": `${(i / 14) * 360}deg`, "--d": `${40 + (i % 3) * 14}px` }} />
          ))}
        </div>
      )}
    </div>
  );
}
