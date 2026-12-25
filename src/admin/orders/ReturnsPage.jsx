import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listReturns, returnAction } from "../../lib/adminApi.js";
import { useAdminUser } from "../AdminContext.js";
import { canManageCatalog, formatDateTime, notifyCrmChanged } from "../crm/shared.js";
import { RETURN_REASON, money } from "./orderLabels.js";

const TABS = [
  { value: "", label: "Open" },
  { value: "refunded", label: "Refunded" },
  { value: "rejected", label: "Rejected" },
];

const NEXT = {
  requested: "Review the request, then approve and arrange the pickup — or reject it with a reason.",
  approved: "Waiting for the item to come back. Mark it received after inspection.",
  received: "Item received. Issue the refund.",
};

export default function ReturnsPage() {
  const user = useAdminUser();
  const canManage = canManageCatalog(user);
  const [tab, setTab] = useState("");
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => listReturns({ status: tab }).then(setItems).catch((err) => setError(err.message)), [tab]);
  useEffect(() => {
    load();
  }, [load]);

  async function act(r, action) {
    let data = {};
    if (action === "reject") {
      const note = window.prompt("Reason for rejecting (the customer sees this):");
      if (!note) return;
      data = { note };
    }
    if (action === "receive") data = { restock: window.confirm("Put the returned item(s) back into stock?\n\nOK = yes, resellable. Cancel = no (damaged).") };
    if (action === "refund" && !window.confirm(`Refund this return to the customer${r.order.paymentMethod === "cod" ? " (record a bank transfer — COD order)" : ""}?`)) return;
    setBusy(r.id);
    setError(null);
    try {
      await returnAction(r.id, action, data);
      notifyCrmChanged();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="admin__toolbar">
        <div>
          <div className="crm-contact__crumbs">
            <Link to="/admin/orders">← Orders</Link>
          </div>
          <h1>Returns</h1>
        </div>
      </div>
      <div className="crm-tabs">
        {TABS.map((t) => (
          <button key={t.value} className={tab === t.value ? "is-active" : ""} onClick={() => setTab(t.value)}>
            {t.label}
          </button>
        ))}
      </div>
      {error && <div className="admin-form__error">{error}</div>}
      {!items ? (
        <p className="admin-state">Loading…</p>
      ) : items.length === 0 ? (
        <div className="crm-card crm-done">
          <span aria-hidden="true">✓</span>
          <p>No returns here.</p>
        </div>
      ) : (
        <ul className="ord-returns">
          {items.map((r) => (
            <li key={r.id} className="crm-card">
              <div className="crm-card__head">
                <h2>
                  <Link to={`/admin/orders/${r.order.number}`}>{r.order.number}</Link> · {r.order.shipTo.fullName}
                </h2>
                <span className="crm-muted">{formatDateTime(r.createdAt)}</span>
              </div>
              <p>
                <strong>{RETURN_REASON[r.reason]}</strong> · {r.items.reduce((n, i) => n + i.quantity, 0)} item(s) · order total {money(r.order.total, r.order.currency)}
              </p>
              {r.details && <blockquote className="ord__quote">“{r.details}”</blockquote>}
              {r.staffNote && <p className="crm-muted">Note: {r.staffNote}</p>}
              {NEXT[r.status] && <p className="crm-muted">{NEXT[r.status]}</p>}
              {canManage && (
                <div className="admin-form__actions">
                  {r.status === "requested" && (
                    <button className="admin-btn admin-btn--sm" disabled={busy === r.id} onClick={() => act(r, "approve")}>
                      Approve
                    </button>
                  )}
                  {r.status === "approved" && (
                    <button className="admin-btn admin-btn--sm" disabled={busy === r.id} onClick={() => act(r, "receive")}>
                      Mark received
                    </button>
                  )}
                  {r.status === "received" && (
                    <button className="admin-btn admin-btn--sm" disabled={busy === r.id} onClick={() => act(r, "refund")}>
                      Refund
                    </button>
                  )}
                  {["requested", "approved"].includes(r.status) && (
                    <button className="admin-btn admin-btn--ghost admin-btn--sm" disabled={busy === r.id} onClick={() => act(r, "reject")}>
                      Reject
                    </button>
                  )}
                </div>
              )}
              {r.refundAmount && <p>Refunded {money(r.refundAmount, r.order.currency)}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
