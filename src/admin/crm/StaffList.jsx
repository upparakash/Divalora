import { useEffect, useState } from "react";
import { listStaff, createStaff, updateStaff } from "../../lib/adminApi.js";
import { useAdminUser } from "../AdminContext.js";
import { ROLE_LABEL, formatDateTime } from "./shared.js";

const ROLE_HELP = {
  owner: "Everything, including managing the team",
  manager: "CRM, products and banners — not the team",
  sales: "CRM only: contacts, pipeline and follow-ups",
};

const EMPTY = { name: "", username: "", email: "", role: "sales", password: "" };

export default function StaffList() {
  const me = useAdminUser();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | staff object
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  function load() {
    return listStaff()
      .then(setItems)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    load();
  }, []);

  function open(staff) {
    setFormError(null);
    setEditing(staff || "new");
    setForm(staff ? { name: staff.name, username: staff.username, email: staff.email || "", role: staff.role, password: "" } : EMPTY);
  }

  function set(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editing === "new") await createStaff(form);
      else {
        const { password, ...rest } = form;
        await updateStaff(editing.id, password ? form : rest);
      }
      setEditing(null);
      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(staff) {
    const verb = staff.isActive ? "Deactivate" : "Reactivate";
    if (!window.confirm(`${verb} ${staff.name}? ${staff.isActive ? "They will be signed out and unable to log in." : ""}`)) return;
    try {
      await updateStaff(staff.id, { isActive: !staff.isActive });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!items && !error) return <p className="admin-state">Loading…</p>;

  return (
    <>
      <div className="admin__toolbar">
        <h1>Team</h1>
        <button className="admin-btn" onClick={() => open(null)}>
          + Add Staff Member
        </button>
      </div>

      {error && <div className="admin-form__error">{error}</div>}

      {editing && (
        <form className="admin-form crm-staff-form" onSubmit={handleSubmit}>
          <h2>{editing === "new" ? "New staff member" : `Edit ${editing.name}`}</h2>
          {formError && <div className="admin-form__error">{formError}</div>}
          <div className="admin-form__grid">
            <div className="admin-form__field">
              <label htmlFor="sf-name">Full name *</label>
              <input id="sf-name" value={form.name} onChange={set("name")} required maxLength={120} autoFocus />
            </div>
            <div className="admin-form__field">
              <label htmlFor="sf-username">Username *</label>
              <input id="sf-username" value={form.username} onChange={set("username")} required maxLength={60} autoCapitalize="none" />
              <span className="admin-form__hint">Used to sign in. Lowercase letters, numbers, dot, dash.</span>
            </div>
            <div className="admin-form__field">
              <label htmlFor="sf-email">Email</label>
              <input id="sf-email" type="email" value={form.email} onChange={set("email")} maxLength={160} />
              <span className="admin-form__hint">Optional — can also be used to sign in.</span>
            </div>
            <div className="admin-form__field">
              <label htmlFor="sf-role">Role *</label>
              <select id="sf-role" value={form.role} onChange={set("role")}>
                {Object.entries(ROLE_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <span className="admin-form__hint">{ROLE_HELP[form.role]}</span>
            </div>
            <div className="admin-form__field admin-form__field--full">
              <label htmlFor="sf-password">{editing === "new" ? "Password *" : "New password"}</label>
              <input
                id="sf-password"
                type="text"
                value={form.password}
                onChange={set("password")}
                minLength={10}
                required={editing === "new"}
                autoComplete="new-password"
              />
              <span className="admin-form__hint">
                {editing === "new" ? "At least 10 characters. Share it with them privately; they can change it under My Account." : "Leave blank to keep their current password."}
              </span>
            </div>
          </div>
          <div className="admin-form__actions">
            <button type="submit" className="admin-btn" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
            <button type="button" className="admin-btn admin-btn--ghost" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {items && (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Username</th>
                <th>Role</th>
                <th>Last sign-in</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id} className={s.isActive ? "" : "crm-row--inactive"}>
                  <td>
                    <strong>{s.name}</strong>
                    {s.id === me.id && <span className="crm-muted"> (you)</span>}
                    {s.email && <div className="crm-muted">{s.email}</div>}
                  </td>
                  <td>{s.username}</td>
                  <td>{ROLE_LABEL[s.role]}</td>
                  <td className="crm-muted">{s.lastLoginAt ? formatDateTime(s.lastLoginAt) : "Never"}</td>
                  <td>{s.isActive ? "Active" : "Deactivated"}</td>
                  <td>
                    <div className="admin-table__actions">
                      <button className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => open(s)}>
                        Edit
                      </button>
                      {s.id !== me.id && (
                        <button
                          className={"admin-btn admin-btn--sm " + (s.isActive ? "admin-btn--danger" : "admin-btn--ghost")}
                          onClick={() => toggleActive(s)}
                        >
                          {s.isActive ? "Deactivate" : "Reactivate"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
