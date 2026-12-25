import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import Seo from "../components/Seo.jsx";
import { ordersApi } from "../lib/accountApi.js";
import { formatPrice } from "../lib/format.js";
import { countryName } from "../lib/countries.js";
import { useShop } from "./ShopContext.js";
import { usePayment } from "./usePayment.jsx";
import { formatPhone } from "./format.js";
import "./account.css";
import "./checkout.css";

const STEPS = [
  { key: "placed", label: "Placed" },
  { key: "confirmed", label: "Confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
];

const REASONS = [
  { value: "changed_mind", label: "I changed my mind" },
  { value: "damaged", label: "It arrived damaged" },
  { value: "wrong_item", label: "I received the wrong item" },
  { value: "not_as_described", label: "It's not as described" },
  { value: "quality", label: "Quality issue" },
  { value: "other", label: "Something else" },
];

const fmtDate = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function OrderPage() {
  const { number } = useParams();
  const [params] = useSearchParams();
  const shop = useShop();
  const { pay, modal } = usePayment();
  const [o, setO] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [returning, setReturning] = useState(false);

  const load = useCallback(() => ordersApi.get(number).then(setO).catch((err) => setError(err.message)), [number]);
  useEffect(() => {
    if (shop.customer) load();
  }, [shop.customer, load]);

  if (shop.customer === undefined) return <div className="shop-page container" aria-busy="true" />;
  if (!shop.customer) return <Navigate to={`/account?next=/account/orders/${number}`} replace />;
  if (error && !o) return <p className="shop-page container shop-error">{error}</p>;
  if (!o) return <div className="shop-page container" aria-busy="true" />;

  async function payNow() {
    setBusy(true);
    setError(null);
    try {
      const r = await ordersApi.retry(o.number);
      await pay(o.number, r.payment);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    const reason = window.prompt("Why are you cancelling? (optional)", "");
    if (reason === null) return;
    setBusy(true);
    setError(null);
    try {
      setO(await ordersApi.cancel(o.number, reason));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const stepIndex = STEPS.findIndex((s) => s.key === o.status);
  const closed = ["cancelled", "returned", "pending_payment"].includes(o.status);
  const justPlaced = params.get("placed") && o.status !== "pending_payment";

  return (
    <div className="shop-page container order">
      <Seo title={`Order ${o.number}`} noindex />
      <Link to="/account/orders" className="shop-link">
        ← Your orders
      </Link>

      {justPlaced && (
        <div className="order__thanks" role="status">
          <h2>Your order is confirmed</h2>
          <p>{o.paymentMethod === "cod" ? "Please keep the amount ready for delivery." : "We've received your payment."} A confirmation has been sent to your email.</p>
        </div>
      )}

      <div className="order__head">
        <div>
          <h1 className="shop-page__title">Order {o.number}</h1>
          <p className="shop-hint">Placed {fmtDate(o.placedAt)}</p>
        </div>
        <span className={`order-status order-status--${o.status}`}>{o.statusLabel}</span>
      </div>

      {o.status === "pending_payment" && (
        <div className="order__alert">
          <p>
            <strong>Payment not completed.</strong> Your items are held for 30 minutes — complete the payment to place the order.
          </p>
          <button className="btn-gold" onClick={payNow} disabled={busy}>
            Pay {formatPrice(o.total, o.currency)}
          </button>
        </div>
      )}

      {!closed && (
        <ol className="order__progress" aria-label="Order progress">
          {STEPS.map((s, i) => (
            <li key={s.key} className={i <= stepIndex ? "is-done" : ""} aria-current={i === stepIndex ? "step" : undefined}>
              <span />
              {s.label}
            </li>
          ))}
        </ol>
      )}

      {error && <p className="shop-error" role="alert">{error}</p>}

      <div className="bag-page__layout">
        <div>
          {o.awb && (
            <section className="order__card">
              <h2>Tracking</h2>
              <p>
                {o.courier} · {o.awb}
              </p>
              {o.expectedDelivery && o.status === "shipped" && <p className="shop-hint">Expected by {new Date(o.expectedDelivery).toDateString()}</p>}
              {o.trackingUrl && (
                <a className="btn-outline" href={o.trackingUrl} target="_blank" rel="noreferrer">
                  Track Package
                </a>
              )}
            </section>
          )}

          <section className="order__card">
            <h2>Items</h2>
            <ul className="checkout__lines">
              {o.items.map((i) => (
                <li key={i.id}>
                  <span className="checkout__line-name">
                    {i.name}
                    <small>
                      {[i.colorway, i.size].filter(Boolean).join(" · ")} · Qty {i.quantity}
                      {i.returnedQuantity ? ` · ${i.returnedQuantity} returned` : ""}
                    </small>
                  </span>
                  <span>{formatPrice(i.lineTotal, o.currency)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="order__card">
            <h2>Updates</h2>
            <ol className="order__events">
              {[...o.events].reverse().map((e, i) => (
                <li key={i}>
                  <span>{e.message}</span>
                  <small>{fmtDate(e.at)}</small>
                </li>
              ))}
            </ol>
          </section>

          {returning && <ReturnForm order={o} onDone={(updated) => { setO(updated); setReturning(false); }} />}
        </div>

        <aside className="bag-page__summary">
          <dl className="checkout__totals">
            <dt>Subtotal</dt>
            <dd>{formatPrice(o.subtotal, o.currency)}</dd>
            {Number(o.discount) > 0 && (
              <>
                <dt>{o.discountLabel || "Savings"}</dt>
                <dd className="checkout__saving">−{formatPrice(o.discount, o.currency)}</dd>
              </>
            )}
            <dt>Delivery</dt>
            <dd>{Number(o.shippingFee) ? formatPrice(o.shippingFee, o.currency) : "Complimentary"}</dd>
            <dt className="checkout__grand">Total</dt>
            <dd className="checkout__grand">{formatPrice(o.total, o.currency)}</dd>
            {Number(o.refundedAmount) > 0 && (
              <>
                <dt>Refunded</dt>
                <dd>−{formatPrice(o.refundedAmount, o.currency)}</dd>
              </>
            )}
          </dl>
          {Number(o.gstRate) > 0 && <p className="bag-drawer__note">Includes GST of {formatPrice(o.taxTotal, o.currency)}.</p>}
          {o.dutiesNote && <p className="bag-drawer__note">{o.dutiesNote}</p>}
          <p className="shop-hint">{o.paymentMethod === "cod" ? "Cash on Delivery" : "Paid online"}</p>

          <h3 className="order__sub">Delivering to</h3>
          <p className="order__address">
            {o.shipTo.fullName}
            <br />
            {[o.shipTo.line1, o.shipTo.line2, o.shipTo.landmark].filter(Boolean).join(", ")}
            <br />
            {o.shipTo.city}, {[o.shipTo.state, o.shipTo.pincode].filter(Boolean).join(" ")}
            {o.shipTo.country && o.shipTo.country !== "IN" && (
              <>
                <br />
                {countryName(o.shipTo.country)}
              </>
            )}
            <br />
            {formatPhone(o.shipTo.phone)}
          </p>

          <div className="order__actions">
            {o.invoiceAvailable && (
              <a className="btn-outline" href={ordersApi.invoiceUrl(o.number)}>
                Download GST Invoice
              </a>
            )}
            {o.canReturn && !returning && (
              <button className="btn-outline" onClick={() => setReturning(true)}>
                Return Items
              </button>
            )}
            {o.canCancel && (
              <button className="shop-link" onClick={cancel} disabled={busy}>
                Cancel order
              </button>
            )}
            {o.returnWindowEnds && o.canReturn && (
              <p className="shop-hint">Returns accepted until {new Date(o.returnWindowEnds).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}.</p>
            )}
            <Link to="/contact" className="shop-link">
              Need help with this order?
            </Link>
          </div>
        </aside>
      </div>
      {modal}
    </div>
  );
}

function ReturnForm({ order, onDone }) {
  const returnable = order.items.filter((i) => i.quantity > i.returnedQuantity);
  const [qty, setQty] = useState(() => Object.fromEntries(returnable.map((i) => [i.id, i.quantity - i.returnedQuantity])));
  const [picked, setPicked] = useState(() => new Set(returnable.length === 1 ? [returnable[0].id] : []));
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const items = [...picked].map((id) => ({ orderItemId: id, quantity: qty[id] }));
      onDone(await ordersApi.requestReturn(order.number, { reason, details, items }));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="order__card shop-form" onSubmit={submit}>
      <h2>Return items</h2>
      {returnable.map((i) => (
        <label key={i.id} className="order__return-item">
          <input
            type="checkbox"
            checked={picked.has(i.id)}
            onChange={(e) => {
              const next = new Set(picked);
              if (e.target.checked) next.add(i.id);
              else next.delete(i.id);
              setPicked(next);
            }}
          />
          <span>{i.name}</span>
          {i.quantity - i.returnedQuantity > 1 && (
            <select value={qty[i.id]} onChange={(e) => setQty({ ...qty, [i.id]: Number(e.target.value) })} aria-label="Quantity to return">
              {Array.from({ length: i.quantity - i.returnedQuantity }, (_, n) => n + 1).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          )}
        </label>
      ))}
      <div className="shop-field">
        <label htmlFor="rt-reason">Reason</label>
        <select id="rt-reason" required value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="">Choose…</option>
          {REASONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>
      <div className="shop-field">
        <label htmlFor="rt-details">Anything else? (optional)</label>
        <textarea id="rt-details" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
      </div>
      <p className="shop-hint">Items must be unused, with tags, dust bag and box. We'll arrange a pickup once approved.</p>
      {error && <p className="shop-error">{error}</p>}
      <button className="btn-gold" type="submit" disabled={busy || !picked.size || !reason}>
        {busy ? "Sending…" : "Request Return"}
      </button>
    </form>
  );
}
