import { Link } from "react-router-dom";
import { updateTask, deleteTask } from "../../lib/adminApi.js";
import { contactLabel, formatDateTime, isOverdue } from "./shared.js";

// Push a follow-up later. "Tomorrow" keeps the time of day; at least from now.
function snoozed(task, days) {
  const base = new Date(Math.max(Date.now(), new Date(task.dueAt).getTime()));
  const d = new Date(task.dueAt);
  base.setDate(base.getDate() + days);
  base.setHours(d.getHours(), d.getMinutes(), 0, 0);
  return base.toISOString();
}

// One follow-up with a done checkbox, quick call link and snooze.
// `run` performs the API call and reloads.
export default function TaskRow({ task, busy, run, showContact = false }) {
  const overdue = isOverdue(task);
  const open = !task.completedAt;
  return (
    <li className={"crm-task" + (task.completedAt ? " is-done" : "") + (overdue ? " is-overdue" : "")}>
      <input
        type="checkbox"
        checked={!!task.completedAt}
        disabled={busy}
        onChange={(e) => run(() => updateTask(task.id, { completed: e.target.checked }))}
        aria-label={`Mark "${task.title}" ${task.completedAt ? "not done" : "done"}`}
      />
      <div className="crm-task__body">
        <div className="crm-task__title">{task.title}</div>
        <div className="crm-muted">
          {overdue ? "Overdue · " : ""}
          {formatDateTime(task.dueAt)}
          {task.assignedTo && ` · ${task.assignedTo.name}`}
          {showContact && task.contact && (
            <>
              {" · "}
              <Link to={`/admin/contacts/${task.contact.id}`}>{contactLabel(task.contact)}</Link>
            </>
          )}
        </div>
      </div>
      <div className="crm-task__tools">
        {open && showContact && task.contact?.phone && (
          <a className="crm-icon-btn" href={`tel:${task.contact.phone}`} title="Call" aria-label={`Call ${contactLabel(task.contact)}`}>
            ☎
          </a>
        )}
        {open && (
          <select
            className="crm-task__snooze"
            value=""
            disabled={busy}
            onChange={(e) => e.target.value && run(() => updateTask(task.id, { dueAt: snoozed(task, Number(e.target.value)) }))}
            aria-label={`Snooze "${task.title}"`}
            title="Snooze"
          >
            <option value="">Snooze</option>
            <option value="1">Tomorrow</option>
            <option value="3">In 3 days</option>
            <option value="7">Next week</option>
          </select>
        )}
        <button
          className="admin-link-btn crm-task__delete"
          disabled={busy}
          aria-label={`Delete "${task.title}"`}
          onClick={() => window.confirm("Delete this follow-up?") && run(() => deleteTask(task.id))}
        >
          ×
        </button>
      </div>
    </li>
  );
}
