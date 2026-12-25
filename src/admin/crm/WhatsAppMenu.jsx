import { useEffect, useRef, useState } from "react";
import { addActivity } from "../../lib/adminApi.js";
import { fillTemplate, loadTemplates } from "./templates.js";
import { useAdminUser } from "../AdminContext.js";
import { notifyCrmChanged, whatsappUrl } from "./shared.js";

// WhatsApp button with a template picker. Choosing a template opens WhatsApp
// with the message filled in and logs it on the contact's timeline.
export default function WhatsAppMenu({ contact, product, onLogged, className = "admin-btn admin-btn--ghost admin-btn--sm", label = "WhatsApp" }) {
  const user = useAdminUser();
  const [open, setOpen] = useState(false);
  const [templates, setTemplates] = useState(null);
  const ref = useRef(null);
  const staffName = user.name.split(" ")[0];

  useEffect(() => {
    if (!open) return;
    loadTemplates().then(setTemplates);
    function onDoc(e) {
      if (!ref.current?.contains(e.target)) setOpen(false);
    }
    function onKey(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!contact.phone) return null;

  async function send(text, templateName) {
    setOpen(false);
    window.open(whatsappUrl(contact.phone, text), "_blank", "noopener");
    try {
      await addActivity(contact.id, "whatsapp", templateName ? `Sent “${templateName}”:\n${text}` : `Opened a WhatsApp chat:\n${text}`);
      notifyCrmChanged();
      onLogged?.();
    } catch {
      // Logging is best-effort; the chat already opened.
    }
  }

  const greeting = `Hello ${contact.name?.split(" ")[0] || ""}, this is ${staffName} from DIVELORA.`.replace(" ,", ",");

  return (
    <div className="crm-wa" ref={ref}>
      <button type="button" className={className} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
        {label} ▾
      </button>
      {open && (
        <div className="crm-wa__menu" role="menu">
          <div className="crm-wa__head">Send on WhatsApp</div>
          <button role="menuitem" className="crm-wa__item" onClick={() => send(greeting)}>
            <strong>Just say hello</strong>
            <span>{greeting}</span>
          </button>
          {templates === null && <div className="crm-wa__empty">Loading templates…</div>}
          {templates?.map((t) => {
            const text = fillTemplate(t.body, { contact, product, staffName });
            return (
              <button key={t.id} role="menuitem" className="crm-wa__item" onClick={() => send(text, t.name)}>
                <strong>{t.name}</strong>
                <span>{text}</span>
              </button>
            );
          })}
          <div className="crm-wa__foot">Opens WhatsApp with the message ready to send, and logs it on the timeline.</div>
        </div>
      )}
    </div>
  );
}
