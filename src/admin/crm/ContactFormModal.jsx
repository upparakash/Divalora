import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { createContact, updateContact } from "../../lib/adminApi.js";
import { useAdminUser } from "../AdminContext.js";
import { STAGES, SOURCES, MANUAL_SOURCES, formatPhone } from "./shared.js";

// Add a contact by hand (walk-in, Instagram DM, phone call…) or edit one.
export default function ContactFormModal({ contact, staff, onClose, onSaved }) {
  const user = useAdminUser();
  const editing = !!contact;
  const [form, setForm] = useState(() => ({
    name: contact?.name || "",
    phone: contact?.phone ? formatPhone(contact.phone) : "",
    email: contact?.email || "",
    city: contact?.city || "",
    source: contact?.source || "whatsapp",
    stage: contact?.stage || "new",
    assignedToId: contact ? contact.assignedToId ?? "" : user.id,
    tags: (contact?.tags || []).join(", "),
  }));
  const [error, setError] = useState(null);
  const [clashId, setClashId] = useState(null);
  const [saving, setSaving] = useState(false);
  const firstField = useRef(null);

  useEffect(() => {
    firstField.current?.focus();
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function set(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setClashId(null);
    const payload = {
      ...form,
      assignedToId: form.assignedToId === "" ? null : Number(form.assignedToId),
      tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
    };
    try {
      const saved = editing ? await updateContact(contact.id, payload) : await createContact(payload);
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err.message);
      const match = /already exists/.test(err.message);
      if (match && err.clashId) setClashId(err.clashId);
    } finally {
      setSaving(false);
    }
  }

  const sourceOptions = editing ? SOURCES : MANUAL_SOURCES;

  return (
    <div className="crm-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="crm-modal__panel admin-form" role="dialog" aria-modal="true" aria-labelledby="contact-form-title" onSubmit={handleSubmit}>
        <div className="crm-modal__head">
          <h2 id="contact-form-title">{editing ? "Edit Contact" : "Add Contact"}</h2>
          <button type="button" className="crm-modal__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {error && (
          <div className="admin-form__error">
            {error}
            {clashId && (
              <>
                {" — "}
                <Link to={`/admin/contacts/${clashId}`} onClick={onClose}>
                  open that contact
                </Link>
              </>
            )}
          </div>
        )}

        <div className="admin-form__grid">
          <div className="admin-form__field admin-form__field--full">
            <label htmlFor="cf-name">Name *</label>
            <input id="cf-name" ref={firstField} value={form.name} onChange={set("name")} maxLength={120} required />
          </div>
          <div className="admin-form__field">
            <label htmlFor="cf-phone">Phone / WhatsApp</label>
            <input id="cf-phone" type="tel" value={form.phone} onChange={set("phone")} placeholder="+91 98765 43210" maxLength={20} />
          </div>
          <div className="admin-form__field">
            <label htmlFor="cf-email">Email</label>
            <input id="cf-email" type="email" value={form.email} onChange={set("email")} maxLength={160} />
          </div>
          <div className="admin-form__field">
            <label htmlFor="cf-city">City</label>
            <input id="cf-city" value={form.city} onChange={set("city")} maxLength={80} />
          </div>
          <div className="admin-form__field">
            <label htmlFor="cf-source">How they found us</label>
            <select id="cf-source" value={form.source} onChange={set("source")}>
              {sourceOptions.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="admin-form__field">
            <label htmlFor="cf-stage">Stage</label>
            <select id="cf-stage" value={form.stage} onChange={set("stage")}>
              {STAGES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="admin-form__field">
            <label htmlFor="cf-assigned">Assigned to</label>
            <select id="cf-assigned" value={form.assignedToId} onChange={set("assignedToId")}>
              <option value="">Unassigned</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="admin-form__field admin-form__field--full">
            <label htmlFor="cf-tags">Tags</label>
            <input id="cf-tags" value={form.tags} onChange={set("tags")} placeholder="VIP, Wedding season, Interested in Totes" />
            <span className="admin-form__hint">Separate tags with commas.</span>
          </div>
        </div>
        <p className="admin-form__hint">A phone number or an email is required.</p>

        <div className="admin-form__actions">
          <button type="submit" className="admin-btn" disabled={saving}>
            {saving ? "Saving…" : editing ? "Save Changes" : "Add Contact"}
          </button>
          <button type="button" className="admin-btn admin-btn--ghost" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
