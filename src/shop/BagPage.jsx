import { useState } from "react";
import { Link } from "react-router-dom";
import Seo from "../components/Seo.jsx";
import { accountApi } from "../lib/accountApi.js";
import { trackEvent } from "../lib/analytics.js";
import { useShop } from "./ShopContext.js";
import BagLine from "./BagLine.jsx";
import AddressBook from "./AddressBook.jsx";
import { formatBagTotal, formatPhone } from "./format.js";
import CartOffer from "./CartOffer.jsx";
import { cartOfferStatus } from "./cartOfferStatus.js";
import { getMarket } from "../lib/market.js";
import BagRecommendations from "./BagRecommendations.jsx";
import GiftCard from "./GiftCard.jsx";
import { formatPrice } from "../lib/format.js";
import "./account.css";

// Full bag + "Request this order". Until online payment arrives (Phase 4),
// the request goes to a Client Advisor via the CRM, who confirms
// availability, delivery and payment with the customer.
export default function BagPage() {
  const shop = useShop();
  const { bag, customer } = shop;
  const [done, setDone] = useState(null);
  const [showRequest, setShowRequest] = useState(false);

  if (done) {
    return (
      <div className="shop-page container bag-page">
        <Seo title="Order Request Sent" noindex />
        <div className="bag-done">
          <h1 className="shop-page__title">Your order request is with us</h1>
          <p>
            Reference <strong>{done}</strong>. A DIVELORA Client Advisor will contact you shortly to confirm availability, delivery and payment.
          </p>
          <Link to="/handbags" className="btn-outline">
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  const soldOut = bag.lines.some((l) => l.variant.availability === "sold_out");
  // Every bag line is priced by the server in the shopper's currency.
  const buyable = bag.lines.length > 0;
  const offer = buyable ? cartOfferStatus(bag.subtotal, bag.currency) : null;
  const { country } = getMarket();
  const india = country === "IN";

  return (
    <div className="shop-page container bag-page">
      <Seo title="Your Bag" noindex />
      <h1 className="shop-page__title">Your Bag</h1>
      {bag.lines.length === 0 ? (
        <div className="shop-empty">
          <p>Your bag is empty.</p>
          <Link to="/handbags" className="btn-outline">
            Discover Handbags
          </Link>
          <BagRecommendations title="You may like" limit={8} />
        </div>
      ) : (
        <div className="bag-page__layout">
          <div>
            <CartOffer bag={bag} />
            <ul className="bag-page__lines">
              {bag.lines.map((l) => (
                <BagLine key={l.variantId} line={l} />
              ))}
            </ul>
            <BagRecommendations limit={8} />
          </div>
          <aside className="bag-page__summary">
            <div className="bag-drawer__total">
              <span>Subtotal ({bag.count} item{bag.count === 1 ? "" : "s"})</span>
              <strong>{formatBagTotal(bag)}</strong>
            </div>
            {offer?.unlocked && (
              <div className="bag-drawer__total bag-page__saving">
                <span>Bag offer ({offer.percent}% off)</span>
                <strong>−{formatPrice(offer.discount, bag.currency)}</strong>
              </div>
            )}
            {buyable && customer && <GiftCard title="Your gift — use it at checkout" className="bag-page__gift" />}
            <p className="bag-drawer__note">
              {india
                ? "Prices include GST. Delivery is calculated at checkout."
                : "Delivery is calculated at checkout. Import duties and taxes may be charged on delivery."}
            </p>
            {soldOut ? (
              <p className="shop-error">Remove sold-out items to continue.</p>
            ) : (
              <>
                {buyable ? (
                  <>
                    <Link to={customer ? "/checkout" : "/account?next=/checkout"} className="btn-gold bag-page__checkout">
                      {customer ? "Checkout" : "Sign In to Checkout"}
                    </Link>
                    <p className="shop-hint">
                      {india ? "Pay online with UPI, cards or net banking" : `Pay securely by card in ${bag.currency}`}
                      {customer === null ? " — sign in or create an account in seconds" : ""}.
                    </p>
                    <button type="button" className="shop-link bag-page__alt" onClick={() => setShowRequest((v) => !v)} aria-expanded={showRequest}>
                      {showRequest ? "Hide" : "Prefer to order through a Client Advisor?"}
                    </button>
                  </>
                ) : (
                  <p className="shop-hint">Some items in your bag can't be bought online yet — send your bag to a Client Advisor, who will confirm price, delivery and payment.</p>
                )}
                {(!buyable || showRequest) && (
                  <RequestForm
                    customer={customer}
                    onDone={(ref) => {
                      trackEvent("generate_lead", { form: "order_request", value: Number(bag.subtotal), currency: bag.currency });
                      shop.clearBag();
                      setDone(ref);
                    }}
                  />
                )}
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function RequestForm({ customer, onDone }) {
  const shop = useShop();
  const [form, setForm] = useState({ name: customer?.name || "", phone: formatPhone(customer?.phone), email: customer?.email || "", message: "", website: "" });
  const [addressId, setAddressId] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { reference } = await accountApi.orderRequest({
        ...form,
        addressId: customer ? addressId : undefined,
        items: customer ? undefined : shop.bagItems(),
      });
      onDone(reference);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="shop-form bag-request" onSubmit={submit}>
      <h2>Request this order</h2>
      <p className="shop-hint">No payment now. We'll call or WhatsApp you to confirm.</p>
      {!customer && (
        <p className="shop-hint">
          <Link to="/account?next=/bag">Sign in</Link> to use your saved details and addresses.
        </p>
      )}
      <div className="shop-field">
        <label htmlFor="or-name">Name</label>
        <input id="or-name" autoComplete="name" required value={form.name} onChange={set("name")} />
      </div>
      <div className="shop-row">
        <div className="shop-field">
          <label htmlFor="or-phone">Mobile / WhatsApp</label>
          <input id="or-phone" type="tel" autoComplete="tel" placeholder="+91" value={form.phone} onChange={set("phone")} />
        </div>
        <div className="shop-field">
          <label htmlFor="or-email">Email</label>
          <input id="or-email" type="email" autoComplete="email" value={form.email} onChange={set("email")} />
        </div>
      </div>
      {customer && (
        <div className="shop-field">
          <label>Deliver to</label>
          <AddressBook selectable selectedId={addressId} onSelect={setAddressId} defaults={{ name: customer.name, phone: customer.phone }} />
        </div>
      )}
      <div className="shop-field">
        <label htmlFor="or-msg">Anything we should know? (optional)</label>
        <textarea id="or-msg" rows={3} maxLength={1000} value={form.message} onChange={set("message")} placeholder="Gift wrapping, preferred delivery date…" />
      </div>
      <input type="text" name="website" className="hp-field" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website} onChange={set("website")} />
      {error && <p className="shop-error" role="alert">{error}</p>}
      <button className="btn-gold" type="submit" disabled={busy}>
        {busy ? "Sending…" : "Request This Order"}
      </button>
    </form>
  );
}
