import { useEffect, useState } from "react";
import { getStoreSettings, saveStoreSettings } from "../../lib/adminApi.js";
import { formatPhone } from "./shared.js";
import { INDIAN_STATES } from "../../lib/indianStates.js";

// Each group is a card on the page. `hint` explains where the value shows up.
const GROUPS = [
  {
    title: "Contact",
    fields: [
      { key: "whatsappNumber", label: "WhatsApp number", type: "tel", placeholder: "+91 98765 43210", hint: "Shows the WhatsApp chat button on the website. Leave empty to hide it." },
      { key: "supportPhone", label: "Customer care phone", type: "tel", placeholder: "+91 22 1234 5678" },
      { key: "supportEmail", label: "Customer care email", type: "email", placeholder: "care@divelora.com" },
      { key: "storeHours", label: "Hours", placeholder: "Mon–Sat, 10 am – 7 pm IST" },
    ],
  },
  {
    title: "Social media",
    fields: [
      { key: "instagramUrl", label: "Instagram", type: "url", placeholder: "https://instagram.com/divelora" },
      { key: "facebookUrl", label: "Facebook", type: "url", placeholder: "https://facebook.com/divelora" },
      { key: "pinterestUrl", label: "Pinterest", type: "url", placeholder: "https://pinterest.com/divelora" },
      { key: "youtubeUrl", label: "YouTube", type: "url", placeholder: "https://youtube.com/@divelora" },
    ],
    note: "Icons in the footer appear only for the accounts filled in here.",
  },
  {
    title: "Business details",
    fields: [
      { key: "legalName", label: "Registered business name", placeholder: "Divelora Private Limited" },
      { key: "gstin", label: "GSTIN", placeholder: "27ABCDE1234F1Z5" },
      { key: "businessAddress", label: "Registered address", type: "textarea", full: true, placeholder: "Street, city, state, PIN" },
    ],
    note: "Shown on the Privacy, Terms, Shipping and Returns pages (and later on invoices).",
  },
  {
    title: "Shipping & returns",
    fields: [
      { key: "dispatchDays", label: "Dispatch within (business days)", type: "number", placeholder: "2" },
      { key: "shippingFee", label: "Shipping fee within India (₹)", type: "number", placeholder: "0" },
      { key: "freeShippingAbove", label: "Free shipping in India above (₹)", type: "number", placeholder: "5000" },
      { key: "returnWindowDays", label: "Return window (days after delivery)", type: "number", placeholder: "7" },
    ],
    note: "Used on the Shipping and Returns pages. Leave empty and those pages say to contact customer care instead. International rates are in Settings → Markets & shipping.",
  },
  {
    title: "Checkout & payments",
    fields: [
      { key: "codEnabled", label: "Offer Cash on Delivery", type: "checkbox" },
      { key: "codMaxAmount", label: "Cash on Delivery up to (₹)", type: "number", placeholder: "e.g. 25000", hint: "Orders above this must be paid online. Empty = no limit." },
    ],
    note: "Online payment (UPI, cards, net banking) appears once Razorpay is connected in the server settings.",
  },
  {
    title: "GST & invoices",
    fields: [
      { key: "gstRate", label: "GST rate (%)", type: "number", placeholder: "18", hint: "Prices on the site include this GST." },
      { key: "hsnCode", label: "HSN code", placeholder: "4202", hint: "Printed on invoices (4202 = handbags)." },
      { key: "businessState", label: "Your registered state", type: "select", options: INDIAN_STATES, hint: "Same-state orders show CGST + SGST; other states show IGST." },
      { key: "invoicePrefix", label: "Invoice number prefix", placeholder: "DV", hint: "Invoices are numbered PREFIX/26-27/00001." },
    ],
    note: "Confirm the GST rate and HSN code with your accountant.",
  },
  {
    title: "Export invoices (orders shipped outside India)",
    fields: [
      { key: "lutNumber", label: "LUT / bond ARN", placeholder: "AD270324012345X", hint: "Your Letter of Undertaking for the financial year — printed on export invoices." },
      { key: "iecCode", label: "IEC (Importer-Exporter Code)", placeholder: "0123456789" },
      {
        key: "exportInvoiceNote",
        label: "Export declaration on invoices",
        full: true,
        placeholder: "Supply meant for export under LUT without payment of IGST",
        hint: "Leave empty to use the standard wording shown here.",
      },
    ],
    note: "Exports are charged 0% GST under your LUT. File a fresh LUT on the GST portal every financial year.",
  },
  {
    title: "Shipping parcel (Shiprocket)",
    fields: [
      { key: "pickupPincode", label: "Pickup PIN code", placeholder: "400001", hint: "Where couriers collect from — used for delivery estimates." },
      { key: "parcelWeightKg", label: "Packed weight (kg)", type: "number", placeholder: "1.5" },
      { key: "parcelLengthCm", label: "Box length (cm)", type: "number", placeholder: "40" },
      { key: "parcelBreadthCm", label: "Box width (cm)", type: "number", placeholder: "30" },
      { key: "parcelHeightCm", label: "Box height (cm)", type: "number", placeholder: "20" },
    ],
    note: "Your standard boxed bag. Couriers charge by the larger of actual and size-based weight.",
  },
  {
    title: "Analytics",
    fields: [
      { key: "gaMeasurementId", label: "Google Analytics 4 measurement ID", placeholder: "G-XXXXXXXXXX", hint: "Visitor tracking starts only after a visitor accepts cookies." },
    ],
  },
];

function toForm(settings) {
  const out = {};
  for (const g of GROUPS) {
    for (const f of g.fields) {
      const v = settings[f.key];
      out[f.key] =
        f.type === "checkbox" ? (v ? "true" : "false") : v === null || v === undefined ? "" : f.type === "tel" ? formatPhone(v) : String(v);
    }
  }
  return out;
}

export default function StoreSettingsPage() {
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getStoreSettings()
      .then((s) => {
        const f = toForm(s);
        setForm(f);
        setSaved(f);
      })
      .catch((err) => setMessage({ kind: "error", text: err.message }));
  }, []);

  if (!form) return message ? <p className="admin-state">{message.text}</p> : <p className="admin-state">Loading…</p>;

  const dirty = Object.keys(form).filter((k) => form[k] !== saved[k]);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setErrors({});
    try {
      const patch = Object.fromEntries(dirty.map((k) => [k, form[k] === "true" ? true : form[k] === "false" ? false : form[k].trim()]));
      const result = await saveStoreSettings(patch);
      const f = toForm(result);
      setForm(f);
      setSaved(f);
      setMessage({ kind: "ok", text: "Saved. The website picks up changes within a minute." });
    } catch (err) {
      setErrors(err.fields || {});
      setMessage({ kind: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="crm-settings">
      <div className="admin__toolbar">
        <div>
          <h1>Store settings</h1>
          <p className="crm-muted">Contact details, social links and policies shown on the website.</p>
        </div>
        <button type="submit" className="admin-btn" disabled={saving || dirty.length === 0}>
          {saving ? "Saving…" : dirty.length ? `Save ${dirty.length} change${dirty.length === 1 ? "" : "s"}` : "Saved"}
        </button>
      </div>

      {message && <p className={message.kind === "ok" ? "crm-success" : "admin-form__error"}>{message.text}</p>}

      {GROUPS.map((g) => (
        <section key={g.title} className="admin-form crm-settings__group">
          <h2>{g.title}</h2>
          {g.note && <p className="crm-muted crm-settings__note">{g.note}</p>}
          <div className="admin-form__grid">
            {g.fields.map((f) => (
              <div key={f.key} className={"admin-form__field" + (f.full ? " admin-form__field--full" : "")}>
                <label htmlFor={`ss-${f.key}`}>{f.label}</label>
                {f.type === "checkbox" ? (
                  <label className="crm-switch">
                    <input
                      type="checkbox"
                      checked={form[f.key] === "true"}
                      onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.checked ? "true" : "false" }))}
                    />
                    <span>
                      <strong>{form[f.key] === "true" ? "On" : "Off"}</strong>
                    </span>
                  </label>
                ) : f.type === "select" ? (
                  <select id={`ss-${f.key}`} value={form[f.key]} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}>
                    <option value="">Choose…</option>
                    {f.options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea id={`ss-${f.key}`} rows={3} value={form[f.key]} placeholder={f.placeholder} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))} />
                ) : (
                  <input
                    id={`ss-${f.key}`}
                    type={f.type === "number" ? "number" : f.type === "email" ? "email" : f.type === "url" ? "url" : "text"}
                    inputMode={f.type === "tel" ? "tel" : undefined}
                    min={f.type === "number" ? 0 : undefined}
                    step={f.type === "number" ? "any" : undefined}
                    value={form[f.key]}
                    placeholder={f.placeholder}
                    aria-invalid={!!errors[f.key]}
                    onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                  />
                )}
                {errors[f.key] ? <span className="crm-field-error">{errors[f.key]}</span> : f.hint && <span className="admin-form__hint">{f.hint}</span>}
              </div>
            ))}
          </div>
        </section>
      ))}
    </form>
  );
}
