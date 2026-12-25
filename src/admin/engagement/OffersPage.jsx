import { useCallback, useEffect, useState } from "react";
import { listCoupons, createCoupon, updateCoupon, deleteCoupon } from "../../lib/adminApi.js";
import { useDoc } from "./useDoc.js";
import "./engagement.css";

const inr = (n) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(n) || 0);
const day = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const toInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

const BLANK = { code: "", description: "", kind: "percent", value: 10, maxDiscount: "", minSubtotal: "", startsAt: "", endsAt: "", usageLimit: "", perCustomerLimit: 1, firstOrderOnly: false, isActive: true, isScratchTemplate: false, validDays: 30 };

// Admin → Offers: the automatic bag offer, coupon codes and the scratch-card
// campaign. One offer per order — the one that saves the shopper more.
export default function OffersPage() {
  const [coupons, setCoupons] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // null | coupon | BLANK copy

  const load = useCallback(() => {
    listCoupons()
      .then(setCoupons)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const scratch = coupons?.filter((c) => c.isScratchTemplate) || [];
  const codes = coupons?.filter((c) => !c.isScratchTemplate) || [];

  return (
    <>
      <div className="admin__toolbar">
        <div>
          <h1>Offers</h1>
          <p className="crm-muted">Bag offer, promo codes and the scratch-card gift. Only one offer applies to an order: whichever saves the shopper more. Amounts are in ₹; shoppers abroad see them converted to their currency (Settings → Markets &amp; shipping). “Discount given” totals are in ₹.</p>
        </div>
      </div>
      {error && <div className="admin-form__error">{error}</div>}

      <CartOfferEditor />

      <section className="admin-form eng-section">
        <div className="eng-section__head">
          <div>
            <h2>Scratch-card campaign</h2>
            <p className="crm-muted">Each signed-in shopper gets a private one-use code hidden under a scratch card in the welcome pop-up, their account and the bag.</p>
          </div>
          {!scratch.some((c) => c.isActive) && (
            <button className="admin-btn" onClick={() => setEditing({ ...BLANK, code: "SCRATCH-" + new Date().getFullYear(), isScratchTemplate: true, description: "Your private welcome gift" })}>
              Start a campaign
            </button>
          )}
        </div>
        {coupons && !scratch.length && <p className="crm-muted">No campaign yet.</p>}
        {scratch.map((c) => (
          <CouponRow key={c.id} c={c} onEdit={() => setEditing(c)} onChanged={load} onError={setError} />
        ))}
      </section>

      <section className="admin-form eng-section">
        <div className="eng-section__head">
          <div>
            <h2>Promo codes</h2>
            <p className="crm-muted">Codes shoppers type at checkout.</p>
          </div>
          <button className="admin-btn" onClick={() => setEditing({ ...BLANK })}>
            New code
          </button>
        </div>
        {!coupons ? <p className="admin-state">Loading…</p> : !codes.length ? <p className="crm-muted">No codes yet.</p> : codes.map((c) => <CouponRow key={c.id} c={c} onEdit={() => setEditing(c)} onChanged={load} onError={setError} />)}
      </section>

      {editing && (
        <CouponForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </>
  );
}

function CouponRow({ c, onEdit, onChanged, onError }) {
  const expired = c.endsAt && new Date(c.endsAt) < new Date();
  const status = !c.isActive ? "Paused" : expired ? "Ended" : "Live";
  async function toggle() {
    try {
      await updateCoupon(c.id, { isActive: !c.isActive });
      onChanged();
    } catch (e) {
      onError(e.message);
    }
  }
  async function remove() {
    if (!window.confirm(`Delete ${c.code}?`)) return;
    try {
      await deleteCoupon(c.id);
      onChanged();
    } catch (e) {
      onError(e.message);
    }
  }
  return (
    <div className="eng-coupon">
      <div className="eng-coupon__main">
        <code>{c.code}</code>
        <span className={`eng-pill eng-pill--${status.toLowerCase()}`}>{status}</span>
        <strong>{c.label}</strong>
        {c.description && <span className="crm-muted">{c.description}</span>}
      </div>
      <div className="eng-coupon__meta crm-muted">
        {c.minSubtotal ? `Min ${inr(c.minSubtotal)} · ` : ""}
        {c.maxDiscount ? `Up to ${inr(c.maxDiscount)} · ` : ""}
        {c.firstOrderOnly ? "First order · " : ""}
        {c.isScratchTemplate ? `Codes valid ${c.validDays || "∞"} days after scratching · ` : ""}
        {c.startsAt || c.endsAt ? `${day(c.startsAt)} → ${day(c.endsAt)} · ` : ""}
        {c.isScratchTemplate ? `${c.cards?.issued || 0} cards · ${c.cards?.scratched || 0} scratched · ${c.cards?.redeemed || 0} used` : `${c.uses}${c.usageLimit ? `/${c.usageLimit}` : ""} uses`}
        {" · "}
        {inr(c.discountGiven)} given
      </div>
      <div className="eng-coupon__actions">
        <button className="admin-btn admin-btn--ghost admin-btn--sm" onClick={onEdit}>
          Edit
        </button>
        <button className="admin-btn admin-btn--ghost admin-btn--sm" onClick={toggle}>
          {c.isActive ? "Pause" : "Resume"}
        </button>
        {!c.uses && !c.cards?.redeemed && (
          <button className="admin-btn admin-btn--ghost admin-btn--sm" onClick={remove}>
            Delete
          </button>
        )}
      </div>
    </div>
  );
}

function CouponForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(() => ({ ...BLANK, ...initial, startsAt: toInput(initial.startsAt), endsAt: toInput(initial.endsAt), maxDiscount: initial.maxDiscount ?? "", minSubtotal: initial.minSubtotal ?? "", usageLimit: initial.usageLimit ?? "", validDays: initial.validDays ?? "" }));
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors({});
    const body = { ...f, endsAt: f.endsAt ? `${f.endsAt}T23:59:59` : "" };
    for (const k of ["id", "label", "uses", "discountGiven", "cards", "createdAt", "updatedAt", "customerId", "templateId"]) delete body[k];
    try {
      if (initial.id) await updateCoupon(initial.id, body);
      else await createCoupon(body);
      onSaved();
    } catch (err) {
      setError(err.message);
      setErrors(err.fields || {});
      setBusy(false);
    }
  }

  const field = (k, label, input, hint) => (
    <div className="admin-form__field">
      <label htmlFor={`cf-${k}`}>{label}</label>
      {input}
      {errors[k] ? <span className="crm-field-error">{errors[k]}</span> : hint && <span className="admin-form__hint">{hint}</span>}
    </div>
  );

  return (
    <div className="eng-modal" role="dialog" aria-modal="true" aria-label="Coupon" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="admin-form eng-modal__box" onSubmit={save}>
        <h2>{initial.id ? `Edit ${initial.code}` : f.isScratchTemplate ? "New scratch-card campaign" : "New promo code"}</h2>
        <div className="admin-form__grid">
          {field("code", f.isScratchTemplate ? "Campaign name (code)" : "Code", <input id="cf-code" value={f.code} onChange={set("code")} required />, f.isScratchTemplate ? "Internal — shoppers get their own private codes" : "Letters, numbers, dashes")}
          {field("description", "Description", <input id="cf-description" value={f.description || ""} maxLength={160} onChange={set("description")} />, "Shown to the shopper")}
          {field(
            "kind",
            "Type",
            <select id="cf-kind" value={f.kind} onChange={set("kind")}>
              <option value="percent">Percent off</option>
              <option value="flat">Flat ₹ off</option>
            </select>
          )}
          {field("value", f.kind === "percent" ? "Percent" : "Amount (₹)", <input id="cf-value" type="number" min="1" value={f.value} onChange={set("value")} required />)}
          {f.kind === "percent" && field("maxDiscount", "Max discount (₹)", <input id="cf-maxDiscount" type="number" min="0" value={f.maxDiscount} onChange={set("maxDiscount")} />, "Blank = no cap")}
          {field("minSubtotal", "Minimum bag (₹)", <input id="cf-minSubtotal" type="number" min="0" value={f.minSubtotal} onChange={set("minSubtotal")} />, "Blank = any")}
          {!f.isScratchTemplate && field("startsAt", "Starts", <input id="cf-startsAt" type="date" value={f.startsAt} onChange={set("startsAt")} />)}
          {field("endsAt", "Ends", <input id="cf-endsAt" type="date" value={f.endsAt} onChange={set("endsAt")} />, "Blank = no end date")}
          {f.isScratchTemplate
            ? field("validDays", "Code valid for (days after scratching)", <input id="cf-validDays" type="number" min="1" value={f.validDays} onChange={set("validDays")} />)
            : field("usageLimit", "Total uses", <input id="cf-usageLimit" type="number" min="1" value={f.usageLimit} onChange={set("usageLimit")} />, "Blank = unlimited")}
          {!f.isScratchTemplate && field("perCustomerLimit", "Uses per customer", <input id="cf-perCustomerLimit" type="number" min="1" value={f.perCustomerLimit} onChange={set("perCustomerLimit")} />)}
        </div>
        <label className="eng-check">
          <input type="checkbox" checked={!!f.firstOrderOnly} onChange={set("firstOrderOnly")} /> First order only
        </label>
        <label className="eng-check">
          <input type="checkbox" checked={!!f.isActive} onChange={set("isActive")} /> Live
        </label>
        {error && <div className="admin-form__error">{error}</div>}
        <div className="admin-form__actions">
          <button className="admin-btn" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
          <button type="button" className="admin-btn admin-btn--ghost" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

function CartOfferEditor() {
  const doc = useDoc("cartOffer");
  const v = doc.value;
  if (!v) return <section className="admin-form eng-section">{doc.error ? <div className="admin-form__error">{doc.error}</div> : <p className="admin-state">Loading…</p>}</section>;
  const set = (k) => (e) => doc.setValue({ ...v, [k]: e.target.type === "checkbox" ? e.target.checked : Number(e.target.value) });
  const example = Math.max(0, v.threshold - (v.nudgeWithin || 100));
  return (
    <section className="admin-form eng-section">
      <div className="eng-section__head">
        <div>
          <h2>Bag offer</h2>
          <p className="crm-muted">Automatic — no code needed. The bag shows “Add ₹X more to unlock {v.percent}% off” with a progress bar.</p>
        </div>
        <label className="eng-check">
          <input type="checkbox" checked={!!v.enabled} onChange={set("enabled")} /> On
        </label>
      </div>
      <div className="admin-form__grid">
        <div className="admin-form__field">
          <label htmlFor="co-percent">Percent off</label>
          <input id="co-percent" type="number" min="1" max="90" value={v.percent} onChange={set("percent")} />
        </div>
        <div className="admin-form__field">
          <label htmlFor="co-threshold">Unlocks at bag value (₹)</label>
          <input id="co-threshold" type="number" min="1" value={v.threshold} onChange={set("threshold")} />
        </div>
        <div className="admin-form__field">
          <label htmlFor="co-nudge">Show the prompt when short by (₹)</label>
          <input id="co-nudge" type="number" min="0" value={v.nudgeWithin} onChange={set("nudgeWithin")} />
          <span className="admin-form__hint">0 = always show it while below the threshold. 100 = only when ₹100 or less short.</span>
        </div>
        <div className="admin-form__field">
          <label htmlFor="co-max">Max discount (₹)</label>
          <input id="co-max" type="number" min="0" value={v.maxDiscount} onChange={set("maxDiscount")} />
          <span className="admin-form__hint">0 = no cap</span>
        </div>
      </div>
      <p className="crm-muted">
        Example: a bag of {inr(example)} sees “Add {inr(v.threshold - example)} more to unlock {v.percent}% off”.
      </p>
      {doc.error && <div className="admin-form__error">{doc.error}</div>}
      <div className="admin-form__actions">
        <button className="admin-btn" onClick={() => doc.save()} disabled={doc.busy}>
          {doc.busy ? "Saving…" : doc.saved ? "Saved ✓" : "Save bag offer"}
        </button>
      </div>
    </section>
  );
}
