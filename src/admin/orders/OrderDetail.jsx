import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getOrder, orderAction, orderLabel, orderInvoiceUrl } from "../../lib/adminApi.js";
import { useAdminUser } from "../AdminContext.js";
import { canManageCatalog, formatDateTime, formatPhone, notifyCrmChanged } from "../crm/shared.js";
import { STATUS_LABEL, PAYMENT_LABEL, RETURN_REASON, inr, money } from "./orderLabels.js";
import { countryName } from "../../lib/countries.js";

export default function OrderDetail() {
  const { number } = useParams();
  const user = useAdminUser();
  const canManage = canManageCatalog(user);
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [shipping, setShipping] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(() => getOrder(number).then(setD).catch((err) => setError(err.message)), [number]);
  useEffect(() => {
    load();
  }, [load]);

  async function act(action, data, success) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await orderAction(number, action, data);
      if (success) setNotice(success);
      notifyCrmChanged();
      await load();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!d) return error ? <p className="admin-state">{error}</p> : <p className="admin-state">Loading…</p>;
  const { order: o, items, events, returns, customer, integrations } = d;
  const s = o.status;
  const paid = ["paid", "partially_refunded", "cod_collected"].includes(o.paymentStatus);
  const refundable = Number(o.total) - Number(o.refundedAmount);
  const cur = (n) => money(n, o.currency);
  const exportOrder = (o.shipTo.country || "IN") !== "IN";

  return (
    <div className="ord">
      <div className="crm-contact__crumbs">
        <Link to="/admin/orders">← Orders</Link>
      </div>
      <header className="crm-contact__header">
        <div>
          <h1>
            Order {o.number} <span className={`ord-status ord-status--${s}`}>{STATUS_LABEL[s]}</span>
          </h1>
          <p className="crm-muted">
            {formatDateTime(o.placedAt || o.createdAt)} · {o.paymentMethod === "cod" ? "Cash on Delivery" : "Paid online"} · {PAYMENT_LABEL[o.paymentStatus] || o.paymentStatus}
          </p>
        </div>
        <div className="crm-contact__quick">
          {o.invoiceNumber && (
            <a className="admin-btn admin-btn--ghost" href={orderInvoiceUrl(o.number)} target="_blank" rel="noreferrer">
              GST invoice
            </a>
          )}
          {o.shiprocketShipmentId && canManage && (
            <button
              className="admin-btn admin-btn--ghost"
              disabled={busy}
              onClick={async () => {
                try {
                  const { url } = await orderLabel(o.number);
                  window.open(url, "_blank", "noopener");
                } catch (err) {
                  setError(err.message);
                }
              }}
            >
              Shipping label
            </button>
          )}
        </div>
      </header>

      {notice && <p className="crm-success">{notice}</p>}
      {error && <div className="admin-form__error">{error}</div>}

      {canManage && !["delivered", "cancelled", "returned"].includes(s) && (
        <div className="ord-next crm-card">
          <strong>Next step:</strong>
          {s === "pending_payment" && <span className="crm-muted">Waiting for the customer to pay (released automatically after 30 minutes).</span>}
          {s === "placed" && (
            <button className="admin-btn" disabled={busy} onClick={() => act("confirm", null, "Order confirmed.")}>
              Confirm order
            </button>
          )}
          {["placed", "confirmed"].includes(s) && (
            <button className="admin-btn admin-btn--ghost" disabled={busy} onClick={() => act("pack", null, "Marked as packed.")}>
              Mark packed
            </button>
          )}
          {["placed", "confirmed", "packed"].includes(s) && (
            <button className="admin-btn" disabled={busy} onClick={() => setShipping((v) => !v)}>
              Ship…
            </button>
          )}
          {s === "shipped" && (
            <button className="admin-btn" disabled={busy} onClick={() => act("deliver", null, "Marked as delivered.")}>
              Mark delivered{o.paymentMethod === "cod" ? " (cash collected)" : ""}
            </button>
          )}
          {["pending_payment", "placed", "confirmed", "packed"].includes(s) && (
            <button
              className="admin-btn admin-btn--danger"
              disabled={busy}
              onClick={() => {
                const reason = window.prompt(`Cancel ${o.number}? Tell the customer why:${paid ? "\n(The payment will be refunded in full.)" : ""}`);
                if (reason) act("cancel", { reason }, paid ? "Order cancelled and refund started." : "Order cancelled.");
              }}
            >
              Cancel order
            </button>
          )}
        </div>
      )}

      {shipping && <ShipForm international={exportOrder} integrations={integrations} busy={busy} onShip={(data, msg) => act("ship", data, msg).then((ok) => ok && setShipping(false))} />}

      <div className="crm-contact__layout ord__layout">
        <main className="crm-contact__main">
          <section className="crm-card">
            <h2>Items</h2>
            <table className="admin-table ord__items">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>SKU</th>
                  <th>Qty</th>
                  <th>Price</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <td>
                      {i.name}
                      {(i.colorway || i.size) && <div className="crm-muted">{[i.colorway, i.size].filter(Boolean).join(" · ")}</div>}
                      {i.returnedQuantity > 0 && <div className="crm-quiet">{i.returnedQuantity} returned</div>}
                    </td>
                    <td className="crm-muted">{i.sku}</td>
                    <td>{i.quantity}</td>
                    <td>{cur(i.unitPrice)}</td>
                    <td>{cur(i.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="crm-dl ord__totals">
              <dt>Subtotal</dt>
              <dd>{cur(o.subtotal)}</dd>
              {Number(o.discount) > 0 && (
                <>
                  <dt>Discount</dt>
                  <dd>
                    −{cur(o.discount)} <span className="crm-muted">{o.discountLabel}</span>
                  </dd>
                </>
              )}
              <dt>Delivery</dt>
              <dd>{cur(o.shippingFee)}</dd>
              <dt>Total</dt>
              <dd>
                <strong>{cur(o.total)}</strong>{" "}
                <span className="crm-muted">
                  {exportOrder ? "export, 0% GST" : `incl. GST ${cur(o.taxTotal)}`}
                  {o.currency !== "INR" && ` · ≈ ${inr(Number(o.total) * Number(o.fxRate))} at ₹${Number(o.fxRate)}/${o.currency}`}
                </span>
              </dd>
              {Number(o.refundedAmount) > 0 && (
                <>
                  <dt>Refunded</dt>
                  <dd>{cur(o.refundedAmount)}</dd>
                </>
              )}
            </dl>
            {canManage && paid && refundable > 0 && (
              <>
                {!refunding ? (
                  <button className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => setRefunding(true)}>
                    Issue a refund…
                  </button>
                ) : (
                  <RefundForm currency={o.currency} max={refundable} cod={o.paymentMethod === "cod"} busy={busy} onCancel={() => setRefunding(false)} onRefund={(data) => act("refund", data, "Refund issued.").then((ok) => ok && setRefunding(false))} />
                )}
              </>
            )}
          </section>

          {returns.length > 0 && (
            <section className="crm-card">
              <h2>Returns</h2>
              <ul className="crm-account-panel ord__returns">
                {returns.map((r) => (
                  <li key={r.id}>
                    <strong>{r.status}</strong> · {RETURN_REASON[r.reason]} · {formatDateTime(r.createdAt)}
                    {r.details && <div className="crm-muted">“{r.details}”</div>}
                    {r.refundAmount && <div>Refunded {cur(r.refundAmount)}</div>}
                  </li>
                ))}
              </ul>
              <Link to="/admin/returns">Manage returns →</Link>
            </section>
          )}

          <section className="crm-card">
            <h2>Timeline</h2>
            <form
              className="ord__note"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await act("note", { text: note })) setNote("");
              }}
            >
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add an internal note (not shown to the customer)" maxLength={500} aria-label="Internal note" />
              <button className="admin-btn admin-btn--sm" disabled={busy || !note.trim()}>
                Add
              </button>
            </form>
            <ol className="crm-timeline">
              {[...events].reverse().map((e) => (
                <li key={e.id} className="crm-timeline__item">
                  <div className="crm-timeline__content">
                    <div className="crm-timeline__meta">
                      <strong>{e.staff?.name || (["paid", "placed", "cancelled", "return_requested"].includes(e.type) && !e.staffId ? "Customer / system" : "System")}</strong>
                      <span className="crm-muted"> · {formatDateTime(e.createdAt)}</span>
                      {!e.visibleToCustomer && <span className="crm-tag">Internal</span>}
                    </div>
                    <div className="crm-timeline__body">{e.message}</div>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </main>

        <aside className="crm-contact__side">
          <section className="crm-card">
            <h2>Customer</h2>
            <dl className="crm-dl">
              <dt>Name</dt>
              <dd>{customer?.name || o.shipTo.fullName}</dd>
              <dt>Email</dt>
              <dd>{o.contactEmail ? <a href={`mailto:${o.contactEmail}`}>{o.contactEmail}</a> : "—"}</dd>
              <dt>Phone</dt>
              <dd>{o.contactPhone ? <a href={`tel:${o.contactPhone}`}>{formatPhone(o.contactPhone)}</a> : "—"}</dd>
            </dl>
            {customer?.contactId && <Link to={`/admin/contacts/${customer.contactId}`}>Open in CRM →</Link>}
          </section>
          <section className="crm-card">
            <h2>Ship to</h2>
            <p className="ord__address">
              {o.shipTo.fullName}
              <br />
              {[o.shipTo.line1, o.shipTo.line2, o.shipTo.landmark].filter(Boolean).join(", ")}
              <br />
              {o.shipTo.city}, {[o.shipTo.state, o.shipTo.pincode].filter(Boolean).join(" ")}
              <br />
              {countryName(o.shipTo.country || "IN")}
              <br />
              {formatPhone(o.shipTo.phone)}
            </p>
            {o.customerNote && (
              <>
                <h3 className="ord__h3">Customer note</h3>
                <blockquote className="ord__quote">{o.customerNote}</blockquote>
              </>
            )}
          </section>
          {(o.awb || o.courier) && (
            <section className="crm-card">
              <h2>Shipment</h2>
              <dl className="crm-dl">
                <dt>Courier</dt>
                <dd>{o.courier}</dd>
                <dt>AWB</dt>
                <dd>{o.awb || "—"}</dd>
                {o.shippedAt && (
                  <>
                    <dt>Shipped</dt>
                    <dd>{formatDateTime(o.shippedAt)}</dd>
                  </>
                )}
              </dl>
              {o.trackingUrl && (
                <a href={o.trackingUrl} target="_blank" rel="noreferrer">
                  Track ↗
                </a>
              )}
            </section>
          )}
          <section className="crm-card">
            <h2>Payment</h2>
            <dl className="crm-dl">
              <dt>Method</dt>
              <dd>{o.paymentMethod === "cod" ? "Cash on Delivery" : "Razorpay"}</dd>
              <dt>Status</dt>
              <dd>{PAYMENT_LABEL[o.paymentStatus] || o.paymentStatus}</dd>
              {o.gatewayPaymentId && (
                <>
                  <dt>Payment ID</dt>
                  <dd className="ord__mono">{o.gatewayPaymentId}</dd>
                </>
              )}
              {o.invoiceNumber && (
                <>
                  <dt>Invoice</dt>
                  <dd>{o.invoiceNumber}</dd>
                </>
              )}
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}

function ShipForm({ international, integrations, busy, onShip }) {
  // Shiprocket is for India; international parcels are booked with the courier directly.
  const [mode, setMode] = useState(integrations.shiprocket && !international ? "shiprocket" : "manual");
  const [form, setForm] = useState({ courier: "", awb: "", trackingUrl: "" });
  return (
    <section className="crm-card ord-ship">
      <h2>Ship this order</h2>
      <div className="crm-tabs">
        {!international && (
          <button className={mode === "shiprocket" ? "is-active" : ""} onClick={() => setMode("shiprocket")}>
            Book with Shiprocket
          </button>
        )}
        <button className={mode === "manual" ? "is-active" : ""} onClick={() => setMode("manual")}>
          Enter courier details
        </button>
      </div>
      {mode === "shiprocket" ? (
        integrations.shiprocket ? (
          <>
            <p className="crm-muted">Creates the shipment in Shiprocket, assigns a courier and tracking number (AWB), and requests a pickup. The customer is emailed the tracking link.</p>
            <button className="admin-btn" disabled={busy} onClick={() => onShip({ method: "shiprocket" }, "Booked with Shiprocket — pickup requested.")}>
              {busy ? "Booking…" : "Book shipment"}
            </button>
          </>
        ) : (
          <p className="crm-alert crm-alert--static">Shiprocket isn't connected yet (SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD in the server settings). Use “Enter courier details” for now.</p>
        )
      ) : (
        <form
          className="admin-form__grid"
          onSubmit={(e) => {
            e.preventDefault();
            onShip({ method: "manual", ...form }, "Marked as shipped — the customer has been notified.");
          }}
        >
          <div className="admin-form__field">
            <label htmlFor="sh-courier">Courier *</label>
            <input id="sh-courier" required list="couriers" value={form.courier} onChange={(e) => setForm({ ...form, courier: e.target.value })} />
            <datalist id="couriers">
              {(international ? ["DHL Express", "FedEx", "UPS", "Aramex", "Blue Dart", "India Post (EMS)"] : ["Blue Dart", "Delhivery", "DTDC", "Ekart", "Xpressbees", "India Post", "Shadowfax", "Hand delivery"]).map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div className="admin-form__field">
            <label htmlFor="sh-awb">Tracking number (AWB)</label>
            <input id="sh-awb" value={form.awb} onChange={(e) => setForm({ ...form, awb: e.target.value })} />
          </div>
          <div className="admin-form__field admin-form__field--full">
            <label htmlFor="sh-url">Tracking link</label>
            <input id="sh-url" type="url" placeholder="https://" value={form.trackingUrl} onChange={(e) => setForm({ ...form, trackingUrl: e.target.value })} />
          </div>
          <div className="admin-form__actions">
            <button className="admin-btn" type="submit" disabled={busy}>
              Mark as shipped
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function RefundForm({ currency, max, cod, busy, onCancel, onRefund }) {
  const cur = (n) => money(n, currency);
  const [amount, setAmount] = useState(String(max));
  const [reason, setReason] = useState("");
  return (
    <form
      className="ord-refund"
      onSubmit={(e) => {
        e.preventDefault();
        if (window.confirm(`Refund ${cur(amount)}?${cod ? " (COD — you'll pay this by bank transfer; this records it.)" : " This sends the money back to the customer's payment method."}`)) {
          onRefund({ amount: Number(amount), reason });
        }
      }}
    >
      <div className="admin-form__field">
        <label htmlFor="rf-amt">Amount (max {cur(max)})</label>
        <input id="rf-amt" type="number" min="1" max={max} step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <div className="admin-form__field">
        <label htmlFor="rf-reason">Reason</label>
        <input id="rf-reason" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Goodwill for delay" />
      </div>
      <div className="admin-form__actions">
        <button className="admin-btn admin-btn--danger" disabled={busy}>
          Refund
        </button>
        <button type="button" className="admin-btn admin-btn--ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
