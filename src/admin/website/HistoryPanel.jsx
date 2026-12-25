import { useEffect, useState } from "react";
import { listContentRevisions, restoreContentRevision, resetContentDoc } from "../../lib/adminApi.js";
import { formatDateTime } from "../crm/shared.js";

// Earlier versions of a page. Restoring keeps the current version in the
// history too, so a restore can itself be undone.
export default function HistoryPanel({ contentKey, dirty, onClose, onRestored }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listContentRevisions(contentKey)
      .then(setItems)
      .catch((err) => setError(err.message));
  }, [contentKey]);

  async function run(action, confirmText) {
    if (dirty && !window.confirm("You have unsaved changes that will be lost. Continue?")) return;
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      await action();
      onRestored();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="crm-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="crm-modal__panel admin-form" role="dialog" aria-modal="true" aria-labelledby="hist-title">
        <div className="crm-modal__head">
          <h2 id="hist-title">Version history</h2>
          <button type="button" className="crm-modal__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <p className="crm-muted">Each time this is saved, the previous version is kept here (the last 30). Restoring puts that version live.</p>
        {error && <div className="admin-form__error">{error}</div>}
        {!items ? (
          <p className="admin-state">Loading…</p>
        ) : items.length === 0 ? (
          <p className="crm-empty">No earlier versions yet.</p>
        ) : (
          <ul className="web-history">
            {items.map((r) => (
              <li key={r.id}>
                <span>
                  Version replaced {formatDateTime(r.replacedAt)}
                  {r.replacedBy && <span className="crm-muted"> by {r.replacedBy}</span>}
                </span>
                <button className="admin-btn admin-btn--ghost admin-btn--sm" disabled={busy} onClick={() => run(() => restoreContentRevision(contentKey, r.id))}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="admin-form__actions">
          <button
            type="button"
            className="admin-btn admin-btn--ghost admin-btn--sm"
            disabled={busy}
            onClick={() => run(() => resetContentDoc(contentKey), "Go back to the website's original content for this page? The current version stays in history.")}
          >
            Reset to original content
          </button>
        </div>
      </div>
    </div>
  );
}
