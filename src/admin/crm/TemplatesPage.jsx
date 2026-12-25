import { useEffect, useState } from "react";
import { listTemplates, createTemplate, updateTemplate, deleteTemplate } from "../../lib/adminApi.js";
import { useAdminUser } from "../AdminContext.js";
import { fillTemplate, loadTemplates } from "./templates.js";

const PLACEHOLDERS = [
  { token: "{name}", help: "customer's first name" },
  { token: "{product}", help: "bag they enquired about" },
  { token: "{staff}", help: "your first name" },
  { token: "{store}", help: "DIVELORA" },
];

const SAMPLE = { contact: { name: "Priya Sharma" }, product: "Atlas Zip Tote" };

export default function TemplatesPage() {
  const user = useAdminUser();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | template
  const [form, setForm] = useState({ name: "", body: "" });
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setItems(await listTemplates({ all: "true" }));
      loadTemplates({ refresh: true });
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function open(t) {
    setError(null);
    setEditing(t || "new");
    setForm(t ? { name: t.name, body: t.body } : { name: "", body: "Hello {name}, " });
  }

  function insert(token) {
    setForm((f) => ({ ...f, body: `${f.body}${f.body.endsWith(" ") || !f.body ? "" : " "}${token}` }));
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editing === "new") await createTemplate(form);
      else await updateTemplate(editing.id, form);
      setEditing(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function run(action) {
    setError(null);
    try {
      await action();
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function move(index, dir) {
    const a = items[index];
    const b = items[index + dir];
    if (!b) return;
    await run(async () => {
      await updateTemplate(a.id, { sortOrder: b.sortOrder });
      await updateTemplate(b.id, { sortOrder: a.sortOrder });
    });
  }

  if (!items && !error) return <p className="admin-state">Loading…</p>;
  const staffName = user.name.split(" ")[0];

  return (
    <>
      <div className="admin__toolbar">
        <div>
          <h1>WhatsApp templates</h1>
          <p className="crm-muted">Ready-made messages your team sends with one click from any contact.</p>
        </div>
        <button className="admin-btn" onClick={() => open(null)}>
          + New template
        </button>
      </div>

      {error && <div className="admin-form__error">{error}</div>}

      {editing && (
        <form className="admin-form crm-template-form" onSubmit={save}>
          <h2>{editing === "new" ? "New template" : `Edit “${editing.name}”`}</h2>
          <div className="admin-form__field">
            <label htmlFor="tp-name">Name</label>
            <input id="tp-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} maxLength={80} required autoFocus />
          </div>
          <div className="admin-form__field">
            <label htmlFor="tp-body">Message</label>
            <textarea id="tp-body" rows={5} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} maxLength={1000} required />
            <div className="crm-template-form__tokens">
              <span className="crm-muted">Insert:</span>
              {PLACEHOLDERS.map((p) => (
                <button type="button" key={p.token} className="crm-tag crm-tag--btn" onClick={() => insert(p.token)} title={p.help}>
                  {p.token}
                </button>
              ))}
            </div>
          </div>
          {form.body && (
            <div className="crm-wa-preview">
              <span className="crm-muted">Preview for “{SAMPLE.contact.name}”:</span>
              <div className="crm-wa-preview__bubble">{fillTemplate(form.body, { ...SAMPLE, staffName })}</div>
            </div>
          )}
          <div className="admin-form__actions">
            <button type="submit" className="admin-btn" disabled={saving}>
              {saving ? "Saving…" : "Save template"}
            </button>
            <button type="button" className="admin-btn admin-btn--ghost" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {items && items.length === 0 ? (
        <p className="admin-state">No templates yet.</p>
      ) : (
        <ul className="crm-template-list">
          {items?.map((t, i) => (
            <li key={t.id} className={"crm-card crm-template" + (t.isActive ? "" : " is-off")}>
              <div className="crm-template__main">
                <div className="crm-template__head">
                  <strong>{t.name}</strong>
                  {!t.isActive && <span className="crm-muted">Hidden</span>}
                </div>
                <p className="crm-template__body">{t.body}</p>
              </div>
              <div className="crm-template__actions">
                <button className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                  ↑
                </button>
                <button className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Move down">
                  ↓
                </button>
                <button className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => open(t)}>
                  Edit
                </button>
                <button className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => run(() => updateTemplate(t.id, { isActive: !t.isActive }))}>
                  {t.isActive ? "Hide" : "Show"}
                </button>
                <button
                  className="admin-btn admin-btn--danger admin-btn--sm"
                  onClick={() => window.confirm(`Delete the “${t.name}” template?`) && run(() => deleteTemplate(t.id))}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
