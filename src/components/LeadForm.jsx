import { useId, useState } from "react";
import { submitLead } from "../lib/api.js";
import { trackEvent } from "../lib/analytics.js";
import "./LeadForm.css";

// Shared form for the Contact page ("contact") and product enquiries
// ("enquiry"). Asks for a phone or an email — most Indian customers prefer
// a call or WhatsApp, so phone comes first.
export default function LeadForm({ type, productSlug, messageLabel = "Message", messageRequired = false, submitLabel = "Send", successMessage, defaultMessage = "" }) {
  const id = useId();
  const [form, setForm] = useState({ name: "", phone: "", email: "", message: defaultMessage, website: "" });
  const [state, setState] = useState("idle"); // idle | sending | sent
  const [error, setError] = useState(null);

  function handleChange(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (state === "sending") return;
    if (!form.phone.trim() && !form.email.trim()) {
      setError("Please give a phone number or email so we can reply.");
      return;
    }
    setState("sending");
    setError(null);
    try {
      await submitLead({ ...form, type, productSlug });
      setState("sent");
      trackEvent("generate_lead", { form: type, item_id: productSlug });
    } catch (err) {
      setError(err.message);
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <div className="lead-form__success" role="status">
        <p>{successMessage || "We've received your message and will be in touch shortly."}</p>
      </div>
    );
  }

  return (
    <form className="lead-form" onSubmit={handleSubmit} noValidate>
      <div className="lead-form__field">
        <label htmlFor={`${id}-name`}>Name *</label>
        <input id={`${id}-name`} required autoComplete="name" maxLength={120} value={form.name} onChange={handleChange("name")} />
      </div>
      <div className="lead-form__row">
        <div className="lead-form__field">
          <label htmlFor={`${id}-phone`}>Phone / WhatsApp</label>
          <input id={`${id}-phone`} type="tel" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="+91" value={form.phone} onChange={handleChange("phone")} />
        </div>
        <div className="lead-form__field">
          <label htmlFor={`${id}-email`}>Email</label>
          <input id={`${id}-email`} type="email" autoComplete="email" maxLength={160} value={form.email} onChange={handleChange("email")} />
        </div>
      </div>
      <p className="lead-form__hint">Phone or email — whichever you prefer us to reply on.</p>
      <div className="lead-form__field">
        <label htmlFor={`${id}-message`}>
          {messageLabel}
          {messageRequired && " *"}
        </label>
        <textarea id={`${id}-message`} rows={4} maxLength={2000} required={messageRequired} value={form.message} onChange={handleChange("message")} />
      </div>
      <input
        type="text"
        name="website"
        className="hp-field"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={form.website}
        onChange={handleChange("website")}
      />
      {error && (
        <p className="lead-form__error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn-gold lead-form__submit" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : submitLabel}
      </button>
    </form>
  );
}
