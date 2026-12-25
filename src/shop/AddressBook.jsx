import { useEffect, useState } from "react";
import { accountApi } from "../lib/accountApi.js";
import { INDIAN_STATES } from "../lib/indianStates.js";
import { COUNTRIES, countryName, postalLabel, postalRequired } from "../lib/countries.js";
import { getMarket } from "../lib/market.js";
import { formatPhone } from "./format.js";
import PhoneInput from "./PhoneInput.jsx";

const EMPTY = { label: "home", country: "IN", fullName: "", phone: "", line1: "", line2: "", landmark: "", city: "", state: "", pincode: "" };

function formatAddress(a) {
  const country = a.country || "IN";
  return [a.line1, a.line2, a.landmark, `${a.city}, ${[a.state, a.pincode].filter(Boolean).join(" ")}`, country !== "IN" ? countryName(country) : null].filter(Boolean).join(", ");
}

// Saved delivery addresses. With `selectable`, a radio list for choosing one
// (bag page); otherwise a manageable list (account page).
export default function AddressBook({ selectable = false, selectedId, onSelect, defaults }) {
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | address
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const list = await accountApi.addresses();
    setItems(list);
    if (selectable && list.length && !list.some((a) => a.id === selectedId)) onSelect?.(list[0].id);
    return list;
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function open(a) {
    setError(null);
    setEditing(a || "new");
    setForm(
      a
        ? { ...EMPTY, ...a, country: a.country || "IN", phone: formatPhone(a.phone), line2: a.line2 || "", landmark: a.landmark || "", state: a.state || "", pincode: a.pincode || "" }
        : { ...EMPTY, country: getMarket().country || "IN", fullName: defaults?.name || "", phone: formatPhone(defaults?.phone) }
    );
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const saved = editing === "new" ? await accountApi.addAddress(form) : await accountApi.updateAddress(editing.id, form);
      setEditing(null);
      await load();
      if (selectable) onSelect?.(saved.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(a) {
    if (!window.confirm("Delete this address?")) return;
    await accountApi.deleteAddress(a.id).catch((err) => setError(err.message));
    await load();
  }

  async function makeDefault(a) {
    await accountApi.updateAddress(a.id, { isDefault: true }).catch((err) => setError(err.message));
    await load();
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (!items) return <p className="shop-hint">{error || "Loading addresses…"}</p>;

  if (editing) {
    const india = form.country === "IN";
    return (
      <form className="shop-form address-form" onSubmit={save}>
        <div className="shop-row">
          <div className="shop-field">
            <label htmlFor="ad-name">Full name</label>
            <input id="ad-name" autoComplete="name" required value={form.fullName} onChange={set("fullName")} />
          </div>
          <PhoneInput
            key={editing === "new" ? "new" : editing.id}
            id="ad-phone"
            label={india ? "Mobile" : "Phone (for the courier)"}
            required
            country={form.country}
            value={form.phone}
            onChange={(phone) => setForm((f) => ({ ...f, phone }))}
          />
        </div>
        <div className="shop-field">
          <label htmlFor="ad-country">Country / region</label>
          <select
            id="ad-country"
            autoComplete="country"
            required
            value={form.country}
            onChange={(e) => {
              const country = e.target.value;
              // Indian states come from a list; elsewhere the field is free text.
              setForm((f) => ({ ...f, country, state: (f.country === "IN") !== (country === "IN") ? "" : f.state }));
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
          <label htmlFor="ad-line1">{india ? "Flat / house no., building, street" : "Street address"}</label>
          <input id="ad-line1" autoComplete="address-line1" required value={form.line1} onChange={set("line1")} />
        </div>
        <div className="shop-row">
          <div className="shop-field">
            <label htmlFor="ad-line2">{india ? "Area / locality" : "Apartment, suite, etc. (optional)"}</label>
            <input id="ad-line2" autoComplete="address-line2" value={form.line2} onChange={set("line2")} />
          </div>
          <div className="shop-field">
            <label htmlFor="ad-landmark">Landmark (optional)</label>
            <input id="ad-landmark" value={form.landmark} onChange={set("landmark")} />
          </div>
        </div>
        <div className="shop-row">
          <div className="shop-field">
            <label htmlFor="ad-pin">
              {postalLabel(form.country)}
              {!postalRequired(form.country) && " (if any)"}
            </label>
            <input
              id="ad-pin"
              inputMode={india ? "numeric" : "text"}
              autoComplete="postal-code"
              maxLength={india ? 6 : 12}
              required={postalRequired(form.country)}
              value={form.pincode}
              onChange={(e) => setForm((f) => ({ ...f, pincode: india ? e.target.value.replace(/\D/g, "") : e.target.value.toUpperCase() }))}
            />
          </div>
          <div className="shop-field">
            <label htmlFor="ad-city">City</label>
            <input id="ad-city" autoComplete="address-level2" required value={form.city} onChange={set("city")} />
          </div>
        </div>
        <div className="shop-row">
          <div className="shop-field">
            <label htmlFor="ad-state">{india ? "State" : form.country === "US" ? "State" : "State / province / region (optional)"}</label>
            {india ? (
              <select id="ad-state" autoComplete="address-level1" required value={form.state} onChange={set("state")}>
                <option value="">Choose…</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            ) : (
              <input id="ad-state" autoComplete="address-level1" maxLength={80} required={["US", "CA", "AU"].includes(form.country)} value={form.state} onChange={set("state")} />
            )}
          </div>
          <div className="shop-field">
            <label htmlFor="ad-label">Save as</label>
            <select id="ad-label" value={form.label} onChange={set("label")}>
              <option value="home">Home</option>
              <option value="work">Work</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>
        {error && <p className="shop-error" role="alert">{error}</p>}
        <div className="address-form__actions">
          <button className="btn-gold" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save Address"}
          </button>
          <button className="shop-link" type="button" onClick={() => setEditing(null)}>
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="address-book">
      {items.length === 0 && <p className="shop-hint">No saved addresses yet.</p>}
      <ul className="address-book__list">
        {items.map((a) => (
          <li key={a.id} className={"address-card" + (selectable && a.id === selectedId ? " is-selected" : "")}>
            {selectable ? (
              <label className="address-card__pick">
                <input type="radio" name="address" checked={a.id === selectedId} onChange={() => onSelect?.(a.id)} />
                <AddressText a={a} />
              </label>
            ) : (
              <AddressText a={a} />
            )}
            <div className="address-card__actions">
              <button className="shop-link" type="button" onClick={() => open(a)}>
                Edit
              </button>
              {!selectable && !a.isDefault && (
                <button className="shop-link" type="button" onClick={() => makeDefault(a)}>
                  Make default
                </button>
              )}
              {!selectable && (
                <button className="shop-link" type="button" onClick={() => remove(a)}>
                  Delete
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="shop-error">{error}</p>}
      <button className="btn-outline address-book__add" type="button" onClick={() => open(null)}>
        + Add an Address
      </button>
    </div>
  );
}

function AddressText({ a }) {
  return (
    <span className="address-card__text">
      <strong>
        {a.fullName} <em>{a.label}</em> {a.isDefault && <em>default</em>}
      </strong>
      <span>{formatAddress(a)}</span>
      <span>{formatPhone(a.phone)}</span>
    </span>
  );
}
