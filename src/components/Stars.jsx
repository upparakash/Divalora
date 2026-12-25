import "./Stars.css";

// Five stars filled to the rating (0–5), e.g. 4.3 fills four and a third.
export default function Stars({ value = 0, size = 14, label }) {
  const pct = Math.max(0, Math.min(100, (Number(value) / 5) * 100));
  return (
    <span className="stars" style={{ "--star": `${size}px` }} role="img" aria-label={label ?? `Rated ${Number(value).toFixed(1)} out of 5`}>
      <span className="stars__empty" aria-hidden="true">★★★★★</span>
      <span className="stars__full" style={{ width: `${pct}%` }} aria-hidden="true">
        ★★★★★
      </span>
    </span>
  );
}
