import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getPipeline, updateContact, listStaff } from "../../lib/adminApi.js";
import { STAGES, STAGE_LABEL, contactLabel, formatPhone, notifyCrmChanged, timeAgo } from "./shared.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function daysSince(iso) {
  return iso ? Math.floor((Date.now() - new Date(iso).getTime()) / DAY_MS) : 0;
}

// Open leads nobody has touched for a week need a nudge.
function isQuiet(c) {
  return !["converted", "lost"].includes(c.stage) && daysSince(c.lastActivityAt) >= 7;
}

export default function Pipeline() {
  const [assignedTo, setAssignedTo] = useState("");
  const [columns, setColumns] = useState(null);
  const [error, setError] = useState(null);
  const [staff, setStaff] = useState([]);
  const [dragId, setDragId] = useState(null);
  const [overStage, setOverStage] = useState(null);

  useEffect(() => {
    listStaff({ active: "true" }).then(setStaff).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    getPipeline({ assignedTo })
      .then((c) => !cancelled && setColumns(c))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [assignedTo]);

  async function move(contact, toStage) {
    if (contact.stage === toStage) return;
    const fromStage = contact.stage;
    const moved = { ...contact, stage: toStage, lastActivityAt: new Date().toISOString() };
    // Optimistic: move the card now, roll back if the server refuses.
    const apply = (from, to, card) =>
      setColumns((cols) =>
        cols.map((col) => {
          if (col.stage === from) return { ...col, total: col.total - 1, items: col.items.filter((c) => c.id !== card.id) };
          if (col.stage === to) return { ...col, total: col.total + 1, items: [card, ...col.items] };
          return col;
        })
      );
    apply(fromStage, toStage, moved);
    try {
      await updateContact(contact.id, { stage: toStage });
      notifyCrmChanged();
    } catch (err) {
      apply(toStage, fromStage, contact);
      setError(err.message);
    }
  }

  function handleDrop(stage) {
    setOverStage(null);
    const card = columns.flatMap((c) => c.items).find((c) => c.id === dragId);
    setDragId(null);
    if (card) move(card, stage);
  }

  return (
    <>
      <div className="admin__toolbar">
        <h1>Pipeline</h1>
        <select className="crm-inline-select" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} aria-label="Show leads for">
          <option value="">Everyone's leads</option>
          <option value="me">My leads</option>
          <option value="none">Unassigned</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <p className="crm-muted crm-hint">Drag a card to another column, or use its menu, to change the stage. Cards marked “Quiet” have had no activity for a week.</p>

      {error && <div className="admin-form__error">{error}</div>}

      {!columns ? (
        <p className="admin-state">Loading…</p>
      ) : (
        <div className="crm-board">
          {columns.map((col) => (
            <section
              key={col.stage}
              className={"crm-board__col" + (overStage === col.stage ? " is-over" : "")}
              onDragOver={(e) => {
                if (dragId === null) return;
                e.preventDefault();
                setOverStage(col.stage);
              }}
              onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOverStage(null)}
              onDrop={() => handleDrop(col.stage)}
              aria-label={`${STAGE_LABEL[col.stage]}: ${col.total}`}
            >
              <header className="crm-board__head">
                <span className={`crm-dot crm-stage-bg--${col.stage}`} />
                {STAGE_LABEL[col.stage]}
                <span className="crm-board__count">{col.total}</span>
              </header>
              <div className="crm-board__cards">
                {col.items.map((c) => (
                  <article
                    key={c.id}
                    className={"crm-card-mini" + (dragId === c.id ? " is-dragging" : "")}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      setDragId(c.id);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setOverStage(null);
                    }}
                  >
                    <Link to={`/admin/contacts/${c.id}`} className="crm-card-mini__name">
                      {contactLabel(c)}
                    </Link>
                    {c.phone && (
                      <div className="crm-card-mini__phone">
                        <span className="crm-muted">{formatPhone(c.phone)}</span>
                        <a className="crm-icon-btn crm-icon-btn--sm" href={`tel:${c.phone}`} title="Call" aria-label={`Call ${contactLabel(c)}`} draggable={false}>
                          ☎
                        </a>
                      </div>
                    )}
                    {isQuiet(c) && <span className="crm-quiet">Quiet {daysSince(c.lastActivityAt)} days</span>}
                    {c.tags.length > 0 && (
                      <div className="crm-tags">
                        {c.tags.slice(0, 3).map((t) => (
                          <span key={t} className="crm-tag">
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="crm-card-mini__foot">
                      <span className="crm-muted">
                        {c.assignedTo?.name || "Unassigned"} · {timeAgo(c.lastActivityAt)}
                      </span>
                      <select
                        value={c.stage}
                        onChange={(e) => move(c, e.target.value)}
                        aria-label={`Move ${contactLabel(c)} to stage`}
                      >
                        {STAGES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </article>
                ))}
                {col.total > col.items.length && (
                  <Link className="crm-board__more" to={`/admin/contacts?view=prospects&stage=${col.stage}`}>
                    + {col.total - col.items.length} more
                  </Link>
                )}
                {col.total === 0 && <p className="crm-board__empty">—</p>}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
