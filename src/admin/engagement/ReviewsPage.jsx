import { useCallback, useEffect, useState } from "react";
import { listReviews, moderateReview, deleteReview } from "../../lib/adminApi.js";
import { notifyCrmChanged } from "../crm/shared.js";
import "./engagement.css";

const TABS = [
  { value: "pending", label: "To check" },
  { value: "published", label: "Published" },
  { value: "rejected", label: "Rejected" },
];

// Admin → Reviews: approve or reject shoppers' reviews. Publishing (or
// unpublishing) one updates the bag's star rating straight away.
export default function ReviewsPage() {
  const [tab, setTab] = useState("pending");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => {
    setError(null);
    listReviews(tab)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [tab]);
  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  async function act(r, status) {
    setBusy(r.id);
    try {
      if (status === "delete") {
        if (!window.confirm("Delete this review for good?")) return;
        await deleteReview(r.id);
      } else {
        await moderateReview(r.id, { status });
      }
      notifyCrmChanged();
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="admin__toolbar">
        <div>
          <h1>Reviews</h1>
          <p className="crm-muted">New reviews wait here until you publish them. The bag's rating updates as soon as you do.</p>
        </div>
      </div>
      <div className="crm-tabs">
        {TABS.map((t) => (
          <button key={t.value} className={tab === t.value ? "is-active" : ""} onClick={() => setTab(t.value)}>
            {t.label}
            {data?.counts?.[t.value] ? ` (${data.counts[t.value]})` : ""}
          </button>
        ))}
      </div>
      {error && <div className="admin-form__error">{error}</div>}
      {!data ? (
        <p className="admin-state">Loading…</p>
      ) : !data.items.length ? (
        <div className="crm-card crm-done">
          <span aria-hidden="true">✓</span>
          <p>{tab === "pending" ? "Nothing to check." : "No reviews here."}</p>
        </div>
      ) : (
        <ul className="eng-reviews">
          {data.items.map((r) => (
            <li key={r.id} className="crm-card">
              <div className="crm-card__head">
                <h2>
                  <span className="eng-stars" aria-label={`${r.rating} stars`}>
                    {"★".repeat(r.rating)}
                    <span>{"★".repeat(5 - r.rating)}</span>
                  </span>{" "}
                  {r.title || <em className="crm-muted">No title</em>}
                </h2>
                <span className="crm-muted">{new Date(r.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
              </div>
              <p className="eng-reviews__body">{r.body}</p>
              <p className="crm-muted">
                {r.authorName}
                {r.verifiedBuyer ? " · Verified buyer" : ""} · on{" "}
                {r.product ? (
                  <a href={`/product/${r.product.slug}`} target="_blank" rel="noreferrer">
                    {r.product.name} ↗
                  </a>
                ) : (
                  "a removed product"
                )}
                {r.product?.ratingCount ? ` (now ${Number(r.product.ratingAvg).toFixed(1)}★ from ${r.product.ratingCount})` : ""}
              </p>
              <div className="admin-form__actions">
                {r.status !== "published" && (
                  <button className="admin-btn admin-btn--sm" disabled={busy === r.id} onClick={() => act(r, "published")}>
                    Publish
                  </button>
                )}
                {r.status !== "rejected" && (
                  <button className="admin-btn admin-btn--ghost admin-btn--sm" disabled={busy === r.id} onClick={() => act(r, "rejected")}>
                    {r.status === "published" ? "Unpublish" : "Reject"}
                  </button>
                )}
                <button className="admin-btn admin-btn--ghost admin-btn--sm" disabled={busy === r.id} onClick={() => act(r, "delete")}>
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
