import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  getContact,
  updateContact,
  deleteContact,
  addActivity,
  deleteActivity,
  createTask,
  listStaff,
} from "../../lib/adminApi.js";
import { money } from "../orders/orderLabels.js";
import { useAdminUser } from "../AdminContext.js";
import ContactFormModal from "./ContactFormModal.jsx";
import MergeModal from "./MergeModal.jsx";
import WhatsAppMenu from "./WhatsAppMenu.jsx";
import TaskRow from "./TaskRow.jsx";
import {
  STAGES,
  SOURCE_LABEL,
  ACTIVITY_TYPES,
  ACTIVITY_ICON,
  canManageCatalog,
  contactLabel,
  defaultDue,
  formatDate,
  formatDateTime,
  formatPhone,
  notifyCrmChanged,
} from "./shared.js";

const COMPOSER_PLACEHOLDER = {
  note: "Add a note about this customer…",
  call: "What was discussed on the call?",
  whatsapp: "Summary of the WhatsApp conversation…",
  email: "Summary of the email…",
  meeting: "How did the meeting / store visit go?",
};

export default function ContactDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAdminUser();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [staff, setStaff] = useState([]);
  const [editing, setEditing] = useState(false);
  const [merging, setMerging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  const load = useCallback(() => {
    return getContact(id)
      .then(setData)
      .catch((err) => (err.status === 404 ? setNotFound(true) : setError(err.message)));
  }, [id]);

  useEffect(() => {
    setData(null);
    setNotFound(false);
    load();
  }, [load]);

  useEffect(() => {
    listStaff({ active: "true" }).then(setStaff).catch(() => {});
  }, []);

  async function run(action) {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      notifyCrmChanged();
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (notFound) {
    return (
      <p className="admin-state">
        This contact no longer exists. <Link to="/admin/contacts">Back to contacts</Link>
      </p>
    );
  }
  if (error) return <p className="admin-state">Couldn't load this contact — {error}</p>;
  if (!data) return <p className="admin-state">Loading…</p>;

  const { contact, activities, submissions, tasks, account } = data;
  const firstName = contact.name?.split(" ")[0] || "";
  const lastProduct = submissions.find((s) => s.type === "enquiry")?.productName;

  return (
    <div className="crm-contact">
      <div className="crm-contact__crumbs">
        <Link to="/admin/contacts">← Contacts</Link>
      </div>

      <header className="crm-contact__header">
        <div>
          <h1>{contactLabel(contact)}</h1>
          <p className="crm-muted">
            {SOURCE_LABEL[contact.source]} · added {formatDate(contact.createdAt)}
            {contact.city && ` · ${contact.city}`}
            {contact.newsletter && " · Newsletter subscriber"}
          </p>
        </div>
        <div className="crm-contact__quick">
          {contact.phone && (
            <>
              <a className="admin-btn admin-btn--ghost" href={`tel:${contact.phone}`}>
                Call
              </a>
              <WhatsAppMenu contact={contact} product={lastProduct} onLogged={load} className="admin-btn admin-btn--ghost" />
            </>
          )}
          {contact.email && (
            <a className="admin-btn admin-btn--ghost" href={`mailto:${contact.email}`}>
              Email
            </a>
          )}
          <button className="admin-btn admin-btn--ghost" onClick={() => setEditing(true)}>
            Edit
          </button>
          {canManageCatalog(user) && (
            <button className="admin-btn admin-btn--ghost" onClick={() => setMerging(true)} title="Combine with a duplicate record of the same person">
              Merge…
            </button>
          )}
        </div>
      </header>

      <div className="crm-stagebar" role="group" aria-label="Stage">
        {STAGES.map((s) => (
          <button
            key={s.value}
            className={`crm-stagebar__step crm-stagebar__step--${s.value}` + (contact.stage === s.value ? " is-active" : "")}
            aria-pressed={contact.stage === s.value}
            disabled={busy}
            onClick={() => contact.stage !== s.value && run(() => updateContact(contact.id, { stage: s.value }))}
          >
            {s.label}
          </button>
        ))}
      </div>

      {actionError && <div className="admin-form__error">{actionError}</div>}

      <div className="crm-contact__layout">
        <aside className="crm-contact__side">
          <section className="crm-card">
            <h2>Details</h2>
            <dl className="crm-dl">
              <dt>Phone</dt>
              <dd>{contact.phone ? <a href={`tel:${contact.phone}`}>{formatPhone(contact.phone)}</a> : "—"}</dd>
              <dt>Email</dt>
              <dd>{contact.email ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : "—"}</dd>
              <dt>City</dt>
              <dd>{contact.city || "—"}</dd>
              <dt>Assigned to</dt>
              <dd>
                <select
                  className="crm-inline-select"
                  value={contact.assignedToId ?? ""}
                  disabled={busy}
                  onChange={(e) =>
                    run(() => updateContact(contact.id, { assignedToId: e.target.value ? Number(e.target.value) : null }))
                  }
                  aria-label="Assigned to"
                >
                  <option value="">Unassigned</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </dd>
            </dl>
            <TagEditor tags={contact.tags} disabled={busy} onChange={(tags) => run(() => updateContact(contact.id, { tags }))} />
          </section>

          {account && <AccountPanel account={account} />}

          <TasksPanel
            tasks={tasks}
            staff={staff}
            userId={user.id}
            contactId={contact.id}
            contactName={firstName}
            busy={busy}
            run={run}
          />

          {submissions.length > 0 && (
            <section className="crm-card">
              <h2>Website submissions ({submissions.length})</h2>
              <ul className="crm-submissions">
                {submissions.map((s) => (
                  <li key={s.id}>
                    <div className="crm-muted">{formatDateTime(s.createdAt)}</div>
                    <div>
                      {s.type === "enquiry" ? (
                        <>
                          Enquiry:{" "}
                          <a href={`/product/${s.productSlug}`} target="_blank" rel="noreferrer">
                            {s.productName} ↗
                          </a>
                        </>
                      ) : s.type === "contact" ? (
                        "Contact form"
                      ) : s.type === "order_request" ? (
                        <>
                          Order request
                          <ul className="crm-items">
                            {(s.items || []).map((i) => (
                              <li key={i.sku}>
                                {i.quantity} × {i.name}
                                {i.colorway ? ` (${i.colorway}${i.size ? `, ${i.size}` : ""})` : ""} — {i.currency} {Number(i.price).toLocaleString("en-IN")}
                              </li>
                            ))}
                          </ul>
                        </>
                      ) : (
                        "Newsletter sign-up"
                      )}
                    </div>
                    {s.message && <blockquote>{s.message}</blockquote>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {canManageCatalog(user) && (
            <button
              className="admin-btn admin-btn--danger admin-btn--sm crm-contact__delete"
              disabled={busy}
              onClick={async () => {
                if (!window.confirm(`Delete ${contactLabel(contact)} and their whole timeline? This can't be undone.`)) return;
                try {
                  await deleteContact(contact.id);
                  navigate("/admin/contacts");
                } catch (err) {
                  setActionError(err.message);
                }
              }}
            >
              Delete contact
            </button>
          )}
        </aside>

        <main className="crm-contact__main">
          <Composer contactId={contact.id} busy={busy} run={run} />
          <Timeline activities={activities} user={user} busy={busy} run={run} />
        </main>
      </div>

      {editing && (
        <ContactFormModal contact={contact} staff={staff} onClose={() => setEditing(false)} onSaved={() => load()} />
      )}

      {merging && (
        <MergeModal
          contacts={[contact]}
          onClose={() => setMerging(false)}
          onMerged={(kept) => (kept.id === contact.id ? load() : navigate(`/admin/contacts/${kept.id}`))}
        />
      )}
    </div>
  );
}

function Composer({ contactId, busy, run }) {
  const [type, setType] = useState("note");
  const [body, setBody] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (!body.trim()) return;
    await run(async () => {
      await addActivity(contactId, type, body);
      setBody("");
    });
  }

  return (
    <form className="crm-card crm-composer" onSubmit={handleSubmit}>
      <div className="crm-composer__types" role="group" aria-label="What are you logging?">
        {ACTIVITY_TYPES.map((t) => (
          <button
            type="button"
            key={t.value}
            className={type === t.value ? "is-active" : ""}
            aria-pressed={type === t.value}
            onClick={() => setType(t.value)}
          >
            <span aria-hidden="true">{ACTIVITY_ICON[t.value]}</span> {t.label}
          </button>
        ))}
      </div>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={COMPOSER_PLACEHOLDER[type]}
        rows={3}
        maxLength={5000}
        aria-label="Activity details"
      />
      <div className="crm-composer__foot">
        <span className="crm-muted">
          {type !== "note" && "Logging a call or message moves a New lead to Contacted."}
        </span>
        <button type="submit" className="admin-btn admin-btn--sm" disabled={busy || !body.trim()}>
          Save {ACTIVITY_TYPES.find((t) => t.value === type).label}
        </button>
      </div>
    </form>
  );
}

function Timeline({ activities, user, busy, run }) {
  if (!activities.length) return <p className="crm-empty">No activity yet.</p>;
  return (
    <ol className="crm-timeline">
      {activities.map((a) => {
        const manual = ACTIVITY_TYPES.some((t) => t.value === a.type);
        const canDelete = manual && (a.staffId === user.id || user.role !== "sales");
        return (
          <li key={a.id} className={`crm-timeline__item crm-timeline__item--${a.type}`}>
            <span className="crm-timeline__icon" aria-hidden="true">
              {ACTIVITY_ICON[a.type]}
            </span>
            <div className="crm-timeline__content">
              <div className="crm-timeline__meta">
                <strong>{a.staff?.name || (a.type === "form" ? "Website" : "System")}</strong>
                {manual && <span className="crm-muted"> · {ACTIVITY_TYPES.find((t) => t.value === a.type).label}</span>}
                <span className="crm-muted"> · {formatDateTime(a.createdAt)}</span>
                {canDelete && (
                  <button
                    className="admin-link-btn crm-timeline__delete"
                    disabled={busy}
                    onClick={() => window.confirm("Delete this entry?") && run(() => deleteActivity(a.id))}
                  >
                    Delete
                  </button>
                )}
              </div>
              <div className="crm-timeline__body">{a.body}</div>
              {a.meta?.message && <blockquote>{a.meta.message}</blockquote>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function TagEditor({ tags, disabled, onChange }) {
  const [value, setValue] = useState("");

  function add(e) {
    e.preventDefault();
    const tag = value.trim();
    if (!tag || tags.includes(tag)) return setValue("");
    onChange([...tags, tag]);
    setValue("");
  }

  return (
    <div className="crm-tag-editor">
      <h3>Tags</h3>
      <div className="crm-tags">
        {tags.map((t) => (
          <span key={t} className="crm-tag">
            {t}
            <button type="button" aria-label={`Remove tag ${t}`} disabled={disabled} onClick={() => onChange(tags.filter((x) => x !== t))}>
              ×
            </button>
          </span>
        ))}
      </div>
      <form onSubmit={add} className="crm-tag-editor__form">
        <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Add a tag" maxLength={40} aria-label="New tag" />
        <button type="submit" className="admin-btn admin-btn--ghost admin-btn--sm" disabled={disabled || !value.trim()}>
          Add
        </button>
      </form>
    </div>
  );
}

function TasksPanel({ tasks, staff, userId, contactId, contactName, busy, run }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ title: "", dueAt: defaultDue(), assignedToId: userId });
  const open = tasks.filter((t) => !t.completedAt);
  const done = tasks.filter((t) => t.completedAt);

  function startAdding() {
    setForm({ title: contactName ? `Follow up with ${contactName}` : "Follow up", dueAt: defaultDue(), assignedToId: userId });
    setAdding(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    await run(async () => {
      await createTask({ ...form, contactId, dueAt: new Date(form.dueAt).toISOString() });
      setAdding(false);
    });
  }

  return (
    <section className="crm-card">
      <div className="crm-card__head">
        <h2>Follow-ups</h2>
        {!adding && (
          <button className="admin-link-btn" onClick={startAdding}>
            + Add
          </button>
        )}
      </div>

      {adding && (
        <form className="crm-task-form" onSubmit={handleSubmit}>
          <input
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            maxLength={200}
            required
            aria-label="Follow-up"
            autoFocus
          />
          <input
            type="datetime-local"
            value={form.dueAt}
            onChange={(e) => setForm((f) => ({ ...f, dueAt: e.target.value }))}
            required
            aria-label="Due"
          />
          <select value={form.assignedToId} onChange={(e) => setForm((f) => ({ ...f, assignedToId: Number(e.target.value) }))} aria-label="Assign to">
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <div className="crm-task-form__actions">
            <button type="submit" className="admin-btn admin-btn--sm" disabled={busy}>
              Save
            </button>
            <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {open.length === 0 && !adding && <p className="crm-empty">No follow-ups planned.</p>}
      <ul className="crm-task-list">
        {[...open, ...done].map((t) => (
          <TaskRow key={t.id} task={t} busy={busy} run={run} />
        ))}
      </ul>
    </section>
  );
}

// The customer's website account: how they sign in, saved addresses,
// wishlist and what's in their bag right now.
function AccountPanel({ account }) {
  const bag = account.cart;
  return (
    <section className="crm-card crm-account-panel">
      <h2>Website account</h2>
      <dl className="crm-dl">
        <dt>Signs in with</dt>
        <dd>{account.signIn.join(", ") || "—"}</dd>
        <dt>Joined</dt>
        <dd>{formatDate(account.createdAt)}</dd>
        <dt>Last visit</dt>
        <dd>{account.lastLoginAt ? formatDateTime(account.lastLoginAt) : "—"}</dd>
      </dl>
      <h3>
        Orders ({account.orders.length}){account.lifetimeValue > 0 && ` · ${account.lifetimeValue.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })} spent (in ₹)`}
      </h3>
      {account.orders.length === 0 ? (
        <p className="crm-empty">No orders yet.</p>
      ) : (
        <ul>
          {account.orders.map((o) => (
            <li key={o.number}>
              <Link to={`/admin/orders/${o.number}`}>{o.number}</Link>
              <span className="crm-muted">
                {" "}
                · {o.status.replace("_", " ")} · {money(o.total, o.currency || "INR")}
              </span>
            </li>
          ))}
        </ul>
      )}
      <h3>In their bag now ({bag.count})</h3>
      {bag.lines.length === 0 ? (
        <p className="crm-empty">Empty.</p>
      ) : (
        <ul>
          {bag.lines.map((l) => (
            <li key={l.variantId}>
              <a href={`/product/${l.product.slug}`} target="_blank" rel="noreferrer">
                {l.quantity} × {l.product.name}
              </a>
              {l.variant.colorway && <span className="crm-muted"> · {l.variant.colorway}</span>}
            </li>
          ))}
        </ul>
      )}
      <h3>Wishlist ({account.wishlist.length})</h3>
      {account.wishlist.length === 0 ? (
        <p className="crm-empty">Nothing saved.</p>
      ) : (
        <ul>
          {account.wishlist.map((p) => (
            <li key={p.id}>
              <a href={`/product/${p.slug}`} target="_blank" rel="noreferrer">
                {p.name}
              </a>
            </li>
          ))}
        </ul>
      )}
      <h3>Addresses ({account.addresses.length})</h3>
      {account.addresses.length === 0 ? (
        <p className="crm-empty">None saved.</p>
      ) : (
        <ul>
          {account.addresses.map((a) => (
            <li key={a.id}>
              {a.fullName}, {a.line1}, {a.city}, {a.state} {a.pincode}
              {a.isDefault && <span className="crm-muted"> · default</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
