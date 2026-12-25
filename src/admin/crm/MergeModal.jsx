import { useEffect, useState } from "react";
import { listContacts, mergeContacts } from "../../lib/adminApi.js";
import { STAGE_LABEL, contactLabel, formatDate, formatPhone, notifyCrmChanged } from "./shared.js";

// Merge two contacts that are the same person. Either open it with both
// contacts known (duplicates page), or with one and search for the other.
export default function MergeModal({ contacts: initial, onClose, onMerged }) {
  const [pair, setPair] = useState(initial.slice(0, 2));
  const [keepId, setKeepId] = useState(initial[0].id);
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const needsSecond = pair.length < 2;

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!needsSecond || q.trim().length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      listContacts({ q: q.trim(), view: "", limit: 8 })
        .then((d) => !cancelled && setResults(d.items.filter((c) => c.id !== pair[0].id)))
        .catch(() => {});
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, needsSecond, pair]);

  async function merge() {
    const keep = pair.find((c) => c.id === keepId);
    const remove = pair.find((c) => c.id !== keepId);
    setBusy(true);
    setError(null);
    try {
      const merged = await mergeContacts(keep.id, remove.id);
      notifyCrmChanged();
      onMerged(merged, remove);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="crm-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="crm-modal__panel admin-form crm-merge" role="dialog" aria-modal="true" aria-labelledby="merge-title">
        <div className="crm-modal__head">
          <h2 id="merge-title">Merge duplicate contacts</h2>
          <button type="button" className="crm-modal__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {error && <div className="admin-form__error">{error}</div>}

        {needsSecond ? (
          <>
            <p className="crm-muted">Find the other record for {contactLabel(pair[0])}:</p>
            <input
              className="crm-merge__search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name, phone or email…"
              autoFocus
              aria-label="Search for the duplicate"
            />
            <ul className="crm-merge__results">
              {results.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setPair([pair[0], c])}>
                    <strong>{contactLabel(c)}</strong>
                    <span className="crm-muted">{[formatPhone(c.phone), c.email, c.city].filter(Boolean).join(" · ")}</span>
                  </button>
                </li>
              ))}
              {q.trim().length >= 2 && results.length === 0 && <li className="crm-muted">No other contacts match.</li>}
            </ul>
          </>
        ) : (
          <>
            <p className="crm-muted">Choose the record to keep. Everything from the other one — website submissions, timeline, follow-ups and tags — moves onto it, and any missing phone, email or city is filled in.</p>
            <div className="crm-merge__pair" role="radiogroup" aria-label="Record to keep">
              {pair.map((c) => (
                <label key={c.id} className={"crm-merge__option" + (keepId === c.id ? " is-selected" : "")}>
                  <input type="radio" name="keep" checked={keepId === c.id} onChange={() => setKeepId(c.id)} />
                  <span className="crm-merge__badge">{keepId === c.id ? "Keep" : "Merge into the other"}</span>
                  <strong>{contactLabel(c)}</strong>
                  <dl className="crm-dl">
                    <dt>Phone</dt>
                    <dd>{formatPhone(c.phone) || "—"}</dd>
                    <dt>Email</dt>
                    <dd>{c.email || "—"}</dd>
                    <dt>City</dt>
                    <dd>{c.city || "—"}</dd>
                    <dt>Stage</dt>
                    <dd>{c.isProspect ? STAGE_LABEL[c.stage] : "Subscriber"}</dd>
                    <dt>Added</dt>
                    <dd>{formatDate(c.createdAt)}</dd>
                  </dl>
                </label>
              ))}
            </div>
            <p className="crm-muted">If both have a different phone or email, the kept record's is used and the other is noted on its timeline. This can't be undone.</p>
          </>
        )}

        <div className="admin-form__actions">
          <button type="button" className="admin-btn" disabled={needsSecond || busy} onClick={merge}>
            {busy ? "Merging…" : "Merge contacts"}
          </button>
          {!needsSecond && initial.length < 2 && (
            <button type="button" className="admin-btn admin-btn--ghost" onClick={() => setPair([pair[0]])}>
              Pick a different contact
            </button>
          )}
          <button type="button" className="admin-btn admin-btn--ghost" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
