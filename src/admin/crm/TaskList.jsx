import { useCallback, useEffect, useState } from "react";
import { createTask, listTasks, listStaff } from "../../lib/adminApi.js";
import { useAdminUser } from "../AdminContext.js";
import TaskRow from "./TaskRow.jsx";
import { defaultDue, notifyCrmChanged } from "./shared.js";

const STATUSES = [
  { value: "open", label: "To do" },
  { value: "done", label: "Done" },
];

// Splits open follow-ups into Overdue (past due) / Today / Upcoming, by the browser's local day.
function groupOpen(tasks) {
  const now = new Date();
  const tomorrow = new Date();
  tomorrow.setHours(24, 0, 0, 0);
  const groups = [
    { key: "overdue", label: "Overdue", items: [] },
    { key: "today", label: "Later today", items: [] },
    { key: "upcoming", label: "Upcoming", items: [] },
  ];
  for (const t of tasks) {
    const due = new Date(t.dueAt);
    groups[due < now ? 0 : due < tomorrow ? 1 : 2].items.push(t);
  }
  return groups;
}

export default function TaskList() {
  const user = useAdminUser();
  const [scope, setScope] = useState("mine");
  const [status, setStatus] = useState("open");
  const [tasks, setTasks] = useState(null);
  const [staff, setStaff] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(() => ({ title: "", dueAt: defaultDue(), assignedToId: user.id }));

  useEffect(() => {
    listStaff({ active: "true" }).then(setStaff).catch(() => {});
  }, []);

  const load = useCallback(() => listTasks({ scope, status }).then(setTasks), [scope, status]);

  useEffect(() => {
    setTasks(null);
    load().catch((err) => setError(err.message));
  }, [load]);

  async function run(action) {
    setBusy(true);
    setError(null);
    try {
      await action();
      notifyCrmChanged();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function quickAdd(e) {
    e.preventDefault();
    if (!form.title.trim()) return;
    await run(async () => {
      await createTask({ ...form, dueAt: new Date(form.dueAt).toISOString() });
      setForm({ title: "", dueAt: defaultDue(), assignedToId: user.id });
    });
  }

  const groups = status === "open" && tasks ? groupOpen(tasks) : null;

  return (
    <>
      <div className="admin__toolbar">
        <h1>Follow-ups</h1>
        <select className="crm-inline-select" value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Whose follow-ups">
          <option value="mine">My follow-ups</option>
          <option value="all">Everyone's</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <form className="crm-card crm-quick-task" onSubmit={quickAdd}>
        <input
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          placeholder="Add a follow-up… e.g. Call the boutique about the Diwali order"
          maxLength={200}
          aria-label="New follow-up"
        />
        <input type="datetime-local" value={form.dueAt} onChange={(e) => setForm((f) => ({ ...f, dueAt: e.target.value }))} aria-label="Due" required />
        <select value={form.assignedToId} onChange={(e) => setForm((f) => ({ ...f, assignedToId: Number(e.target.value) }))} aria-label="Assign to">
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id === user.id ? "Me" : s.name}
            </option>
          ))}
        </select>
        <button type="submit" className="admin-btn admin-btn--sm" disabled={busy || !form.title.trim()}>
          Add
        </button>
      </form>
      <p className="crm-muted crm-hint">For a follow-up about a specific customer, add it from their contact page so it's linked to them.</p>

      <div className="crm-tabs" role="tablist">
        {STATUSES.map((s) => (
          <button key={s.value} role="tab" aria-selected={status === s.value} className={status === s.value ? "is-active" : ""} onClick={() => setStatus(s.value)}>
            {s.label}
          </button>
        ))}
      </div>

      {error && <div className="admin-form__error">{error}</div>}

      {!tasks ? (
        <p className="admin-state">Loading…</p>
      ) : tasks.length === 0 ? (
        <div className="crm-card crm-done">
          <span aria-hidden="true">✓</span>
          <p>{status === "done" ? "No completed follow-ups yet." : "Nothing to follow up. You're all caught up."}</p>
        </div>
      ) : groups ? (
        groups
          .filter((g) => g.items.length)
          .map((g) => (
            <section key={g.key} className={`crm-card crm-task-group crm-task-group--${g.key}`}>
              <h2>
                {g.label} <span className="crm-muted">({g.items.length})</span>
              </h2>
              <ul className="crm-task-list">
                {g.items.map((t) => (
                  <TaskRow key={t.id} task={t} busy={busy} run={run} showContact />
                ))}
              </ul>
            </section>
          ))
      ) : (
        <section className="crm-card">
          <ul className="crm-task-list">
            {tasks.map((t) => (
              <TaskRow key={t.id} task={t} busy={busy} run={run} showContact />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
