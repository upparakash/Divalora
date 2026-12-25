import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import Seo from "../components/Seo.jsx";
import { ordersApi } from "../lib/accountApi.js";
import { formatPrice } from "../lib/format.js";
import { useShop } from "./ShopContext.js";
import "./account.css";
import "./checkout.css";

export default function OrdersPage() {
  const shop = useShop();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (shop.customer) ordersApi.list().then(setOrders).catch((err) => setError(err.message));
  }, [shop.customer]);

  if (shop.customer === undefined) return <div className="shop-page container" aria-busy="true" />;
  if (!shop.customer) return <Navigate to="/account?next=/account/orders" replace />;

  return (
    <div className="shop-page container">
      <Seo title="Your Orders" noindex />
      <Link to="/account" className="shop-link">
        ← Your account
      </Link>
      <h1 className="shop-page__title orders__title">Your orders</h1>
      {error && <p className="shop-error">{error}</p>}
      {!orders ? (
        <p className="shop-hint">Loading…</p>
      ) : orders.length === 0 ? (
        <div className="shop-empty">
          <p>You haven't placed an order yet.</p>
          <Link to="/handbags" className="btn-outline">
            Discover Handbags
          </Link>
        </div>
      ) : (
        <ul className="orders__list">
          {orders.map((o) => (
            <li key={o.number}>
              <Link to={`/account/orders/${o.number}`} className="orders__row">
                <span>
                  <strong>{o.number}</strong>
                  <small>
                    {new Date(o.placedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {o.itemCount} item{o.itemCount === 1 ? "" : "s"}
                    {o.firstItem ? ` · ${o.firstItem.name}` : ""}
                  </small>
                </span>
                <span className={`order-status order-status--${o.status}`}>{o.statusLabel}</span>
                <span className="orders__total">{formatPrice(o.total, o.currency)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
