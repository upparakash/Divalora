import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listDuplicates } from "../../lib/adminApi.js";
import MergeModal from "./MergeModal.jsx";
import { STAGE_LABEL, contactLabel, formatDate, formatPhone } from "./shared.js";

export default function DuplicatesPage() {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState(null);
  const [merging, setMerging] = useState(null);
  const [notice, setNotice] = useState(null);
  // Pairs staff have marked "not the same person" — hidden for this visit.
  const [dismissed, setDismissed] = useState(() => new Set());

  function load() {
    return listDuplicates()
      .then(setGroups)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    load();
  }, []);

  const visible = groups?.filter((g) => !dismissed.has(g.items.map((c) => c.id).join(",")));

  return (
    <>
      <div className="admin__toolbar">
        <div>
          <div className="crm-contact__crumbs">
            <Link to="/admin/contacts">← Contacts</Link>
          </div>
          <h1>Possible duplicates</h1>
          <p className="crm-muted">Contacts with the same name or phone number. Merge the ones that are the same person.</p>
        </div>
      </div>

      {notice && <p className="crm-success">{notice}</p>}
      {error && <div className="admin-form__error">{error}</div>}

      {!visible ? (
        <p className="admin-state">Looking for duplicates…</p>
      ) : visible.length === 0 ? (
        <div className="crm-card crm-done">
          <span aria-hidden="true">✓</span>
          <p>No likely duplicates found.</p>
        </div>
      ) : (
        <ul className="crm-dupes">
          {visible.map((g) => {
            const key = g.items.map((c) => c.id).join(",");
            return (
              <li key={key} className="crm-card crm-dupes__group">
                <div className="crm-card__head">
                  <h2>{g.reason}</h2>
                  <div className="crm-toolbar-actions">
                    <button className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => setDismissed((d) => new Set(d).add(key))}>
                      Not the same person
                    </button>
                    <button className="admin-btn admin-btn--sm" onClick={() => setMerging(g.items.slice(0, 2))}>
                      Merge{g.items.length > 2 ? " first two" : ""}
                    </button>
                  </div>
                </div>
                <div className="crm-dupes__items">
                  {g.items.map((c) => (
                    <Link key={c.id} to={`/admin/contacts/${c.id}`} className="crm-dupes__item">
                      <strong>{contactLabel(c)}</strong>
                      <span className="crm-muted">{[formatPhone(c.phone), c.email, c.city].filter(Boolean).join(" · ") || "No contact details"}</span>
                      <span className="crm-muted">
                        {c.isProspect ? STAGE_LABEL[c.stage] : "Subscriber"} · added {formatDate(c.createdAt)}
                      </span>
                    </Link>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {merging && (
        <MergeModal
          contacts={merging}
          onClose={() => setMerging(null)}
          onMerged={(kept, removed) => {
            setNotice(`Merged “${contactLabel(removed)}” into “${contactLabel(kept)}”.`);
            load();
          }}
        />
      )}
    </>
  );
}
