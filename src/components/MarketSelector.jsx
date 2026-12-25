import { useEffect, useId, useRef, useState } from "react";
import { COUNTRIES, countryName } from "../lib/countries.js";
import { getMarket, setMarket, enabledCurrencies, defaultCurrency, shipsTo } from "../lib/market.js";
import { CURRENCIES } from "../lib/currencies.js";
import "./MarketSelector.css";

// "India · ₹ INR" — opens a small dialog to choose the delivery country and
// shopping currency. Saving reloads the page so every price is fetched again.
export default function MarketSelector({ variant = "bar", tone }) {
  const [open, setOpen] = useState(false);
  const market = getMarket();
  const symbol = CURRENCIES[market.currency]?.symbol.trim() || "";

  return (
    <>
      <button
        type="button"
        className={`market-btn market-btn--${variant}${tone ? ` market-btn--${tone}` : ""}`}
        onClick={() => setOpen(true)}
        aria-label={`Shipping to ${countryName(market.country)}, prices in ${market.currency}. Change country or currency`}
      >
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
        </svg>
        {variant === "bar" ? (
          <span>
            {market.country} · {market.currency}
          </span>
        ) : (
          <span>
            {countryName(market.country)} · {symbol} {market.currency}
          </span>
        )}
      </button>
      {open && <MarketDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function MarketDialog({ onClose }) {
  const current = getMarket();
  const [country, setCountry] = useState(current.country);
  const [currency, setCurrency] = useState(current.currency);
  const [currencyTouched, setCurrencyTouched] = useState(false);
  const titleId = useId();
  const ref = useRef(null);
  const currencies = enabledCurrencies();

  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.querySelector("select")?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [onClose]);

  const ships = shipsTo(country);

  return (
    <div className="market-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        ref={ref}
        className="market-dialog__panel"
        onSubmit={(e) => {
          e.preventDefault();
          setMarket(country, currency);
        }}
      >
        <h2 id={titleId}>Country &amp; currency</h2>
        <p className="market-dialog__lead">Choose where you're shopping from. Prices, delivery and offers update to match.</p>
        <div className="shop-field">
          <label htmlFor="mk-country">Ship to</label>
          <select
            id="mk-country"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              if (!currencyTouched) setCurrency(defaultCurrency(e.target.value));
            }}
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="shop-field">
          <label htmlFor="mk-currency">Currency</label>
          <select
            id="mk-currency"
            value={currency}
            onChange={(e) => {
              setCurrency(e.target.value);
              setCurrencyTouched(true);
            }}
          >
            {currencies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.symbol.trim()} {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>
        {!ships && <p className="market-dialog__note">We don't ship to {countryName(country)} yet — you're welcome to browse, and our Client Advisors can help with an order.</p>}
        {country === "IN" && currency !== "INR" && <p className="market-dialog__note">Orders delivered in India are charged in Indian rupees (₹), including GST.</p>}
        {country !== "IN" && ships && <p className="market-dialog__note">Import duties and taxes may be charged on delivery.</p>}
        <div className="market-dialog__actions">
          <button type="submit" className="btn-gold">
            Save
          </button>
          <button type="button" className="shop-link" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
