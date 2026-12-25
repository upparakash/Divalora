import { useCallback, useEffect, useRef, useState } from "react";
import { engagementApi } from "../lib/accountApi.js";
import Stars from "../components/Stars.jsx";
import { useShop } from "./ShopContext.js";
import "./reviews.css";

const SORTS = [
  { value: "recent", label: "Most recent" },
  { value: "highest", label: "Highest rated" },
  { value: "lowest", label: "Lowest rated" },
];

// Reviews panel that slides in from the right of the product page: rating
// summary with the star breakdown, sort / filter, the reviews themselves and
// the shopper's own review form. New reviews are checked by the team first;
// the product's rating updates the moment one is published.
export default function ReviewsPanel({ product, open, onClose, startWriting = false, onSummary }) {
  const shop = useShop();
  const [data, setData] = useState(null);
  const [items, setItems] = useState([]);
  const [sort, setSort] = useState("recent");
  const [stars, setStars] = useState(0);
  const [page, setPage] = useState(1);
  const [writing, setWriting] = useState(false);
  const panelRef = useRef(null);
  const lastFocus = useRef(null);

  const load = useCallback(
    (p = 1) => {
      const params = { sort, page: p };
      if (stars) params.stars = stars;
      return engagementApi.reviews(product.slug, params).then((d) => {
        setData(d);
        setItems((prev) => (p === 1 ? d.items : [...prev, ...d.items]));
        setPage(p);
        onSummary?.(d.summary);
      });
    },
    [product.slug, sort, stars, onSummary]
  );

  useEffect(() => {
    if (open) load(1).catch(() => setData({ error: true }));
  }, [open, load]);

  useEffect(() => {
    if (open) setWriting(startWriting);
  }, [open, startWriting]);

  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement;
    setTimeout(() => panelRef.current?.querySelector(".reviews__close")?.focus(), 50);
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.classList.add("reviews-open");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("reviews-open");
      lastFocus.current?.focus?.();
    };
  }, [open, onClose]);

  const summary = data?.summary;
  const mine = data?.mine;

  return (
    <>
      <div className={`reviews-scrim${open ? " is-open" : ""}`} onClick={onClose} aria-hidden="true" />
      <aside ref={panelRef} className={`reviews${open ? " is-open" : ""}`} role="dialog" aria-modal="true" aria-labelledby="reviews-title" aria-hidden={!open} inert={!open}>
        <header className="reviews__head">
          <h2 id="reviews-title">Reviews</h2>
          <button type="button" className="reviews__close" onClick={onClose} aria-label="Close reviews">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="1.3" fill="none" />
            </svg>
          </button>
        </header>

        <div className="reviews__scroll">
          <p className="reviews__product">{product.name}</p>
          {!data ? (
            <div className="reviews__loading" aria-busy="true" />
          ) : data.error ? (
            <p className="reviews__empty">Couldn't load reviews. Please try again.</p>
          ) : (
            <>
              <section className="reviews__summary" aria-label="Rating summary">
                <div className="reviews__score">
                  <strong key={summary.avg}>{summary.count ? summary.avg.toFixed(1) : "–"}</strong>
                  <Stars value={summary.avg} size={16} />
                  <span>
                    {summary.count} {summary.count === 1 ? "review" : "reviews"}
                  </span>
                </div>
                <div className="reviews__bars">
                  {[5, 4, 3, 2, 1].map((n) => {
                    const c = summary.distribution[n] || 0;
                    const pct = summary.count ? (c / summary.count) * 100 : 0;
                    return (
                      <button key={n} type="button" className={`reviews__bar${stars === n ? " is-active" : ""}`} onClick={() => setStars(stars === n ? 0 : n)} disabled={!c && stars !== n} aria-pressed={stars === n} aria-label={`${n} stars: ${c} reviews. Show only these`}>
                        <span>{n}★</span>
                        <span className="reviews__track">
                          <i style={{ width: `${pct}%` }} />
                        </span>
                        <span>{c}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {mine && !writing && (
                <div className={`reviews__mine is-${mine.status}`}>
                  <span>
                    {mine.status === "pending" ? "Your review is being checked — it will appear here once approved." : mine.status === "rejected" ? "Your review wasn't published. You're welcome to write it again." : "Thank you — your review is published."}
                  </span>
                  <button type="button" onClick={() => setWriting(true)}>
                    Edit my review
                  </button>
                </div>
              )}

              {writing ? (
                shop?.customer ? (
                  <ReviewForm
                    product={product}
                    existing={mine}
                    verifiedBuyer={data.verifiedBuyer}
                    onCancel={() => setWriting(false)}
                    onDone={() => {
                      setWriting(false);
                      load(1).catch(() => {});
                    }}
                  />
                ) : null
              ) : (
                !mine && (
                  <button type="button" className="btn-gold reviews__write" onClick={() => setWriting(true)}>
                    Write a review
                  </button>
                )
              )}

              {summary.count > 0 && (
                <div className="reviews__tools">
                  <label>
                    <span className="sr-only">Sort reviews</span>
                    <select value={sort} onChange={(e) => setSort(e.target.value)}>
                      {SORTS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {stars > 0 && (
                    <button type="button" className="reviews__chip" onClick={() => setStars(0)}>
                      {stars}★ only ✕
                    </button>
                  )}
                </div>
              )}

              <ol className="reviews__list">
                {items.map((r, i) => (
                  <li key={r.id} className="review" style={{ "--i": Math.min(i, 8) }}>
                    <div className="review__top">
                      <Stars value={r.rating} size={13} />
                      <time dateTime={r.date}>{new Date(r.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</time>
                    </div>
                    {r.title && <h3>{r.title}</h3>}
                    <p>{r.body}</p>
                    <span className="review__author">
                      {r.author}
                      {r.verifiedBuyer && <em> · Verified buyer</em>}
                    </span>
                  </li>
                ))}
              </ol>
              {!items.length && summary.count === 0 && <p className="reviews__empty">No reviews yet — be the first to share what you think of this piece.</p>}
              {data.hasMore && (
                <button type="button" className="btn-outline reviews__more" onClick={() => load(page + 1).catch(() => {})}>
                  Show more reviews
                </button>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  );
}

const HINTS = ["", "Disappointing", "Not quite", "Good", "Very good", "Exceptional"];

function ReviewForm({ product, existing, verifiedBuyer, onCancel, onDone }) {
  const [rating, setRating] = useState(existing?.rating || 0);
  const [hover, setHover] = useState(0);
  const [title, setTitle] = useState(existing?.title || "");
  const [body, setBody] = useState(existing?.body || "");
  const [state, setState] = useState("idle");
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);

  async function submit(e) {
    e.preventDefault();
    if (!rating) return setError("Choose a star rating");
    setState("sending");
    setError(null);
    try {
      const res = await engagementApi.submitReview(product.slug, { rating, title, body });
      setMessage(res.message);
      setState("sent");
    } catch (err) {
      setError(err.message);
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <div className="review-form review-form--sent" role="status">
        <span className="review-form__tick" aria-hidden="true">✓</span>
        <p>{message}</p>
        <button type="button" className="btn-outline" onClick={onDone}>
          Back to reviews
        </button>
      </div>
    );
  }

  const shown = hover || rating;
  return (
    <form className="review-form" onSubmit={submit}>
      <fieldset className="review-form__stars" onMouseLeave={() => setHover(0)}>
        <legend>Your rating *</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= shown ? "is-on" : ""} onMouseEnter={() => setHover(n)}>
            <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
            <span aria-hidden="true">★</span>
            <span className="sr-only">
              {n} star{n > 1 ? "s" : ""}
            </span>
          </label>
        ))}
        <span className="review-form__hint">{HINTS[shown]}</span>
      </fieldset>
      <label className="review-form__field">
        <span>Title</span>
        <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Sum it up in a few words" />
      </label>
      <label className="review-form__field">
        <span>Your review *</span>
        <textarea value={body} required minLength={10} maxLength={3000} rows={5} onChange={(e) => setBody(e.target.value)} placeholder="How does it feel, wear and carry? What do you love?" />
      </label>
      {verifiedBuyer && <p className="review-form__note">You bought this bag — your review will show a Verified buyer mark.</p>}
      <p className="review-form__note">Reviews are checked by our team before they appear. Your first name and initial are shown.</p>
      {error && (
        <p className="review-form__error" role="alert">
          {error}
        </p>
      )}
      <div className="review-form__actions">
        <button type="submit" className="btn-gold" disabled={state === "sending"}>
          {state === "sending" ? "Sending…" : existing ? "Update review" : "Submit review"}
        </button>
        <button type="button" className="btn-outline" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
