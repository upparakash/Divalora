import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import Seo from "../components/Seo.jsx";
import { ordersApi, engagementApi } from "../lib/accountApi.js";
import { formatPrice } from "../lib/format.js";
import { mediaUrl } from "../lib/siteConfig.js";
import { trackEvent } from "../lib/analytics.js";
import { useShop } from "./ShopContext.js";
import AddressBook from "./AddressBook.jsx";
import { usePayment } from "./usePayment.jsx";
import "./account.css";
import "./checkout.css";

function thumb(l) {
  if (!l.image) return null;
  const stem = l.image.replace(/\.[^.]+$/, "");
  return l.imageVariants.includes(l.image) ? mediaUrl(`products/${l.slug}/${stem}-400.webp`) : mediaUrl(`products/${l.slug}/${l.image}`);
}

export default function CheckoutPage() {
  const shop = useShop();
  const navigate = useNavigate();
  const { pay, modal } = usePayment();
  const [addressId, setAddressId] = useState(null);
  const [method, setMethod] = useState("razorpay");
  const [note, setNote] = useState("");
  const [q, setQ] = useState(null);
  const [error, setError] = useState(null);
  const [placing, setPlacing] = useState(false);
  const [coupon, setCoupon] = useState(""); // applied code
  const [codeInput, setCodeInput] = useState("");
  const [codeOpen, setCodeOpen] = useState(false);

  // Fill in the shopper's scratched (and unused) gift-card code.
  useEffect(() => {
    if (!shop.customer) return;
    engagementApi
      .scratchCard()
      .then((c) => {
        if (c?.code && !c.used) {
          setCoupon((cur) => cur || c.code);
          setCodeInput((cur) => cur || c.code);
        }
      })
      .catch(() => {});
  }, [shop.customer]);

  // Re-price whenever the address or payment method changes.
  useEffect(() => {
    if (!shop.customer) return;
    let cancelled = false;
    setError(null);
    ordersApi
      .quote({ addressId: addressId || undefined, paymentMethod: method, couponCode: coupon || undefined })
      .then((r) => {
        if (cancelled) return;
        setQ(r);
        if (method === "razorpay" && !r.methods.online && r.methods.cod) setMethod("cod");
        if (method === "cod" && !r.methods.cod && r.methods.online) setMethod("razorpay");
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [shop.customer, addressId, method, coupon]);

  useEffect(() => {
    if (q) trackEvent("begin_checkout", { currency: q.currency, value: q.total });
  }, [!!q]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = q?.currency || "INR";

  if (shop.customer === undefined) return <div className="shop-page container" aria-busy="true" />;
  if (!shop.customer) return <Navigate to="/account?next=/checkout" replace />;

  async function placeOrder() {
    if (!addressId) return setError("Choose or add a delivery address");
    if (q?.shipError) return setError(q.shipError);
    if (q?.couponError) return setError(`${q.couponError} — remove the code to continue.`);
    setPlacing(true);
    setError(null);
    try {
      const r = await ordersApi.place({ addressId, paymentMethod: method, note, couponCode: coupon || undefined });
      if (r.payment) {
        const outcome = await pay(r.number, r.payment);
        await shop.refreshBag();
        if (outcome === "paid") {
          trackEvent("purchase", { transaction_id: r.number, currency: q.currency, value: q.total });
          navigate(`/account/orders/${r.number}?placed=1`);
        } else {
          navigate(`/account/orders/${r.number}?unpaid=1`);
        }
      } else {
        trackEvent("purchase", { transaction_id: r.number, currency: q.currency, value: q.total, payment_type: "cod" });
        await shop.refreshBag();
        navigate(`/account/orders/${r.number}?placed=1`);
      }
    } catch (err) {
      setError(err.message);
      setPlacing(false);
    }
  }

  return (
    <div className="shop-page container checkout">
      <Seo title="Checkout" noindex />
      <div className="checkout__head">
        <h1 className="shop-page__title">Checkout</h1>
        <Link to="/bag" className="shop-link">
          ← Back to bag
        </Link>
      </div>

      {error && !q && (
        <div className="checkout__blocked">
          <p className="shop-error">{error}</p>
          <Link to="/bag" className="btn-outline">
            Review your bag
          </Link>
        </div>
      )}

      {q && (
        <div className="bag-page__layout">
          <div className="checkout__steps">
            <section className="checkout__step">
              <h2>
                <span>1</span> Delivery address
              </h2>
              <AddressBook selectable selectedId={addressId} onSelect={setAddressId} defaults={{ name: shop.customer.name, phone: shop.customer.phone }} />
              {q.delivery?.etd && <p className="checkout__eta">Estimated delivery: {new Date(q.delivery.etd).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</p>}
              {!q.delivery?.etd && q.delivery?.estimate && <p className="checkout__eta">Estimated delivery: {q.delivery.estimate}</p>}
              {q.shipError && addressId && (
                <p className="shop-error" role="alert">
                  {q.shipError}
                </p>
              )}
              {q.isExport && q.currency !== shop.bag.currency && <p className="shop-hint">Orders to this address are charged in {q.currency}.</p>}
              {!q.isExport && shop.bag.currency !== "INR" && <p className="shop-hint">Deliveries within India are charged in Indian rupees (₹), including GST.</p>}
            </section>

            <section className="checkout__step">
              <h2>
                <span>2</span> Payment
              </h2>
              <div className="checkout__methods" role="radiogroup" aria-label="Payment method">
                <label className={"checkout__method" + (method === "razorpay" ? " is-selected" : "") + (!q.methods.online ? " is-disabled" : "")}>
                  <input type="radio" name="pay" checked={method === "razorpay"} disabled={!q.methods.online} onChange={() => setMethod("razorpay")} />
                  <span>
                    <strong>Pay online</strong>
                    <small>
                      {q.isExport ? `International cards, charged in ${q.currency}` : "UPI, cards, net banking and wallets"} — secured by Razorpay{q.methods.testMode ? " (test mode)" : ""}
                    </small>
                  </span>
                </label>
                <label className={"checkout__method" + (method === "cod" ? " is-selected" : "") + (!q.methods.cod ? " is-disabled" : "")}>
                  <input type="radio" name="pay" checked={method === "cod"} disabled={!q.methods.cod} onChange={() => setMethod("cod")} />
                  <span>
                    <strong>Cash on Delivery</strong>
                    <small>{q.methods.cod ? "Pay in cash or UPI when your order arrives" : q.methods.codReason}</small>
                  </span>
                </label>
              </div>
              <div className="shop-field">
                <label htmlFor="co-note">Note for us (optional)</label>
                <textarea id="co-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Gift message, delivery instructions…" />
              </div>
            </section>
          </div>

          <aside className="bag-page__summary checkout__summary">
            <h2>Order summary</h2>
            <ul className="checkout__lines">
              {q.lines.map((l) => (
                <li key={l.variantId}>
                  <span className="checkout__thumb">{thumb(l) ? <img src={thumb(l)} alt="" /> : null}</span>
                  <span className="checkout__line-name">
                    {l.name}
                    <small>
                      {[l.colorway, l.size].filter(Boolean).join(" · ")}
                      {l.quantity > 1 ? ` · Qty ${l.quantity}` : ""}
                    </small>
                  </span>
                  <span>{formatPrice(l.lineTotal, cur)}</span>
                </li>
              ))}
            </ul>
            <dl className="checkout__totals">
              <dt>Subtotal</dt>
              <dd>{formatPrice(q.subtotal, cur)}</dd>
              {q.discount > 0 && (
                <>
                  <dt className="checkout__saving">{q.discountLabel || "Discount"}</dt>
                  <dd className="checkout__saving">−{formatPrice(q.discount, cur)}</dd>
                </>
              )}
              <dt>Delivery</dt>
              <dd>{q.shippingFee ? formatPrice(q.shippingFee, cur) : "Complimentary"}</dd>
              <dt className="checkout__grand">Total</dt>
              <dd className="checkout__grand">{formatPrice(q.total, cur)}</dd>
            </dl>
            <div className="checkout__coupon">
              {coupon && !codeOpen ? (
                <div className={`checkout__coupon-applied${q.couponError ? " is-error" : ""}`}>
                  <span>
                    Code <strong>{coupon}</strong>
                    {q.couponError ? ` — ${q.couponError}` : q.couponCode ? " applied" : ""}
                  </span>
                  <button type="button" className="shop-link" onClick={() => { setCoupon(""); setCodeInput(""); }}>
                    Remove
                  </button>
                </div>
              ) : codeOpen ? (
                <form
                  className="checkout__coupon-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setCoupon(codeInput.trim().toUpperCase());
                    setCodeOpen(false);
                  }}
                >
                  <label className="sr-only" htmlFor="co-code">Promo code</label>
                  <input id="co-code" value={codeInput} maxLength={40} autoComplete="off" placeholder="Promo code" onChange={(e) => setCodeInput(e.target.value)} autoFocus />
                  <button type="submit" className="btn-outline" disabled={!codeInput.trim()}>Apply</button>
                </form>
              ) : (
                <button type="button" className="shop-link" onClick={() => setCodeOpen(true)}>
                  Have a promo code?
                </button>
              )}
              {q.offerNote && <p className="shop-hint">{q.offerNote}</p>}
              {!q.discount && q.cartOffer && !q.cartOffer.unlocked && q.cartOffer.showPrompt && (
                <p className="shop-hint">Add {formatPrice(Math.ceil(q.cartOffer.shortfall), cur)} more to unlock {q.cartOffer.percent}% off.</p>
              )}
            </div>
            {q.gstRate > 0 && <p className="bag-drawer__note">Includes GST of {formatPrice(q.taxTotal, cur)}. A GST invoice is provided with your order.</p>}
            {q.isExport && <p className="bag-drawer__note checkout__duties">{q.dutiesNote}</p>}
            {error && <p className="shop-error" role="alert">{error}</p>}
            <button className="btn-gold checkout__place" disabled={placing || !addressId || !!q.shipError} onClick={placeOrder}>
              {placing ? "Please wait…" : method === "cod" ? "Place Order" : `Pay ${formatPrice(q.total, cur)}`}
            </button>
            <p className="shop-hint">
              By placing your order you agree to our <Link to="/policies/terms">Terms</Link> and <Link to="/policies/returns">Returns policy</Link>.
            </p>
          </aside>
        </div>
      )}
      {modal}
    </div>
  );
}
