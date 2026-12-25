import { useState } from "react";
import HistoryPanel from "./HistoryPanel.jsx";
import { formatDateTime } from "../crm/shared.js";

// Sticky header for every website editor: status, view, history, save.
export default function EditorBar({ title, hint, viewUrl, contentKey, state, onRestored }) {
  const { doc, dirty, save, saving, error, discard, savedAt } = state;
  const [history, setHistory] = useState(false);

  let status = "";
  if (dirty) status = "Unsaved changes";
  else if (savedAt) status = "Saved — live on the website within a minute";
  else if (doc?.isDefault) status = "Original content (not edited yet)";
  else if (doc?.updatedAt) status = `Last saved ${formatDateTime(doc.updatedAt)}${doc.updatedBy ? ` by ${doc.updatedBy}` : ""}`;

  return (
    <>
      <div className="web-bar">
        <div className="web-bar__title">
          <h1>{title}</h1>
          {hint && <p className="crm-muted">{hint}</p>}
        </div>
        <div className="web-bar__actions">
          <span className={"web-bar__status" + (dirty ? " is-dirty" : "")}>{status}</span>
          {viewUrl && (
            <a className="admin-btn admin-btn--ghost admin-btn--sm" href={viewUrl} target="_blank" rel="noreferrer">
              View page ↗
            </a>
          )}
          <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => setHistory(true)}>
            History
          </button>
          {dirty && (
            <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={discard}>
              Discard
            </button>
          )}
          <button type="button" className="admin-btn" disabled={!dirty || saving} onClick={save}>
            {saving ? "Saving…" : "Save & publish"}
          </button>
        </div>
      </div>
      {error && <div className="admin-form__error">{error}</div>}
      {history && (
        <HistoryPanel
          contentKey={contentKey}
          dirty={dirty}
          onClose={() => setHistory(false)}
          onRestored={() => {
            setHistory(false);
            onRestored();
          }}
        />
      )}
    </>
  );
}
