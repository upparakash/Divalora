import { useEffect, useState } from "react";
import { changePassword, getNotificationStatus, sendTestEmail, updateMe } from "../../lib/adminApi.js";
import { useAdminUser } from "../AdminContext.js";
import { ROLE_LABEL } from "./shared.js";

export default function AccountPage() {
  const user = useAdminUser();
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [state, setState] = useState({ saving: false, error: null, done: false });

  function set(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (form.next !== form.confirm) {
      setState({ saving: false, error: "The new passwords don't match", done: false });
      return;
    }
    setState({ saving: true, error: null, done: false });
    try {
      await changePassword(form.current, form.next);
      setForm({ current: "", next: "", confirm: "" });
      setState({ saving: false, error: null, done: true });
    } catch (err) {
      setState({ saving: false, error: err.message, done: false });
    }
  }

  return (
    <>
      <div className="admin__toolbar">
        <h1>My Account</h1>
      </div>
      <section className="crm-card crm-account">
        <dl className="crm-dl">
          <dt>Name</dt>
          <dd>{user.name}</dd>
          <dt>Username</dt>
          <dd>{user.username}</dd>
          {user.email && (
            <>
              <dt>Email</dt>
              <dd>{user.email}</dd>
            </>
          )}
          <dt>Role</dt>
          <dd>{ROLE_LABEL[user.role]}</dd>
        </dl>
        {user.role === "owner" && <p className="crm-muted">To change your name or username, use Team.</p>}
      </section>

      <NotificationSettings user={user} />

      <form className="admin-form crm-account" onSubmit={handleSubmit}>
        <h2>Change password</h2>
        {state.error && <div className="admin-form__error">{state.error}</div>}
        {state.done && <p className="crm-success">Your password has been changed.</p>}
        <div className="admin-form__field">
          <label htmlFor="ap-current">Current password</label>
          <input id="ap-current" type="password" value={form.current} onChange={set("current")} autoComplete="current-password" required />
        </div>
        <div className="admin-form__field">
          <label htmlFor="ap-new">New password</label>
          <input id="ap-new" type="password" value={form.next} onChange={set("next")} autoComplete="new-password" minLength={10} required />
          <span className="admin-form__hint">At least 10 characters.</span>
        </div>
        <div className="admin-form__field">
          <label htmlFor="ap-confirm">Confirm new password</label>
          <input id="ap-confirm" type="password" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" minLength={10} required />
        </div>
        <div className="admin-form__actions">
          <button type="submit" className="admin-btn" disabled={state.saving}>
            {state.saving ? "Saving…" : "Change Password"}
          </button>
        </div>
      </form>
    </>
  );
}

function NotificationSettings({ user }) {
  const [me, setMe] = useState(user);
  const [email, setEmail] = useState(user.email || "");
  const [status, setStatus] = useState(null);
  const [msg, setMsg] = useState(null); // { kind: "ok" | "error", text }
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getNotificationStatus().then(setStatus).catch(() => {});
  }, []);

  async function save(patch, okText) {
    setBusy(true);
    setMsg(null);
    try {
      const updated = await updateMe(patch);
      setMe(updated);
      Object.assign(user, updated); // keep the shared session object current
      setEmail(updated.email || "");
      if (okText) setMsg({ kind: "ok", text: okText });
    } catch (err) {
      setMsg({ kind: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function test(kind) {
    setBusy(true);
    setMsg(null);
    try {
      await sendTestEmail(kind);
      setMsg({ kind: "ok", text: `Sent to ${me.email}. Check your inbox (and spam folder).` });
    } catch (err) {
      setMsg({ kind: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  const hour = status ? new Date(2000, 0, 1, status.digestHour).toLocaleTimeString("en-IN", { hour: "numeric" }) : "9 am";

  return (
    <section className="admin-form crm-account">
      <h2>Email notifications</h2>
      {status && !status.mailConfigured && (
        <p className="crm-alert crm-alert--static">
          Email sending isn't switched on for this website yet, so no emails go out. Your settings are saved and will start working once
          it's set up (SMTP details in the server settings).
        </p>
      )}
      {msg && <p className={msg.kind === "ok" ? "crm-success" : "admin-form__error"}>{msg.text}</p>}

      <form
        className="crm-inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          save({ email }, email ? "Email saved." : "Email removed.");
        }}
      >
        <div className="admin-form__field">
          <label htmlFor="ns-email">Your email address</label>
          <input id="ns-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" maxLength={160} />
        </div>
        <button type="submit" className="admin-btn admin-btn--sm" disabled={busy || email === (me.email || "")}>
          Save
        </button>
      </form>

      <label className="crm-switch">
        <input type="checkbox" checked={me.notifyNewLeads} disabled={busy} onChange={(e) => save({ notifyNewLeads: e.target.checked })} />
        <span>
          <strong>New lead alerts</strong>
          <small>An email the moment a customer sends an enquiry or a Contact Us message.</small>
        </span>
      </label>
      <label className="crm-switch">
        <input type="checkbox" checked={me.dailyDigest} disabled={busy} onChange={(e) => save({ dailyDigest: e.target.checked })} />
        <span>
          <strong>Morning summary</strong>
          <small>Every day at {hour}: your follow-ups due today, overdue ones, and new leads waiting. Skipped on days with nothing to do.</small>
        </span>
      </label>

      {me.email && (
        <div className="admin-form__actions">
          <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" disabled={busy} onClick={() => test("alert")}>
            Send me a test email
          </button>
          <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" disabled={busy} onClick={() => test("digest")}>
            Send today's summary now
          </button>
        </div>
      )}
      {!me.email && <p className="crm-muted">Add your email address to receive notifications.</p>}
    </section>
  );
}
