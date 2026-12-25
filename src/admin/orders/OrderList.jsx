import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { listOrders } from "../../lib/adminApi.js";
import { formatDateTime } from "../crm/shared.js";
import { STATUS_LABEL, PAYMENT_LABEL, inr, money } from "./orderLabels.js";

const VIEWS = [
  { value: "to_ship", label: "To ship", count: "to_ship" },
  { value: "shipped", label: "Shipped", count: "shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "active", label: "All orders" },
  { value: "cancelled", label: "Cancelled" },
  { value: "awaiting_payment", label: "Unpaid (abandoned)", count: "awaiting_payment" },
];

export default function OrderList() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = params.get("view") || "to_ship";
  const q = params.get("q") || "";
  const [search, setSearch] = useState(q);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listOrders({ view, q })
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [view, q]);

  return (
    <>
      <div className="admin__toolbar">
        <h1>Orders</h1>
        <Link to="/admin/returns" className="admin-btn admin-btn--ghost">
          Returns
        </Link>
      </div>
      <div className="crm-views" role="tablist">
        {VIEWS.map((v) => (
          <button key={v.value} role="tab" aria-selected={view === v.value} className={view === v.value ? "is-active" : ""} onClick={() => setParams({ view: v.value })}>
            {v.label}
            {v.count && data?.counts[v.count] ? ` (${data.counts[v.count]})` : ""}
          </button>
        ))}
      </div>
      <form
        className="crm-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setParams({ view, ...(search.trim() ? { q: search.trim() } : {}) });
        }}
      >
        <input type="search" placeholder="Search order no., name, phone, email, tracking no…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search orders" />
        <button className="admin-btn admin-btn--sm" type="submit">
          Search
        </button>
      </form>
      {error ? (
        <p className="admin-state">{error}</p>
      ) : !data ? (
        <p className="admin-state">Loading…</p>
      ) : data.items.length === 0 ? (
        <div className="crm-card crm-empty-state">
          <p>{view === "to_ship" ? "Nothing to ship right now." : "No orders here."}</p>
        </div>
      ) : (
        <div className="admin-table-scroll crm-list">
          <table className="admin-table crm-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Total</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Placed</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((o) => (
                <tr key={o.number} className="crm-table__row" onClick={() => navigate(`/admin/orders/${o.number}`)}>
                  <td data-label="Order">
                    <Link to={`/admin/orders/${o.number}`} className="crm-table__name">
                      {o.number}
                    </Link>
                    {o.awb && <div className="crm-muted">AWB {o.awb}</div>}
                  </td>
                  <td data-label="Customer">
                    {o.name}
                    <div className="crm-muted">
                      {o.city}
                      {o.country && o.country !== "IN" ? ` · ${o.country}` : ""}
                    </div>
                  </td>
                  <td data-label="Total">
                    {money(o.total, o.currency)}
                    {o.currency && o.currency !== "INR" && <div className="crm-muted">≈ {inr(Number(o.total) * Number(o.fxRate || 1))}</div>}
                  </td>
                  <td data-label="Payment">
                    <span className="crm-muted">{o.paymentMethod === "cod" ? "COD" : "Online"}</span> · {PAYMENT_LABEL[o.paymentStatus] || o.paymentStatus}
                  </td>
                  <td data-label="Status">
                    <span className={`ord-status ord-status--${o.status}`}>{STATUS_LABEL[o.status]}</span>
                  </td>
                  <td data-label="Placed" className="crm-muted crm-nowrap">
                    {formatDateTime(o.placedAt || o.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
