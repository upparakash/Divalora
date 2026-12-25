import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

// Single-series daily bar chart. One measure at a time (switchable), so no
// legend is needed — the control above names the series. Hover, tap or use
// the arrow keys for a per-day tooltip; "Show table" gives every value.

const HEIGHT = 190;
const PAD = { top: 12, right: 8, bottom: 26, left: 32 };

// Axis top with 4 whole-number steps: 7 -> 8, 13 -> 20, 130 -> 200.
function niceMax(value) {
  if (value <= 4) return 4;
  const rough = value / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const steps = pow === 1 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  return steps.find((s) => s * pow >= rough) * pow * 4;
}

function formatDay(iso, opts = { day: "numeric", month: "short" }) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", opts);
}

// Rounded top corners (4px), square at the baseline.
function barPath(x, y, w, h) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export default function DailyChart({ data, metrics }) {
  const [metric, setMetric] = useState(metrics[0].key);
  const [active, setActive] = useState(null);
  const [showTable, setShowTable] = useState(false);
  const [width, setWidth] = useState(600);
  const wrapRef = useRef(null);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => setActive(null), [data, metric]);

  const current = metrics.find((m) => m.key === metric);
  const values = data.map((d) => d[metric]);
  const total = values.reduce((a, b) => a + b, 0);
  const max = niceMax(Math.max(0, ...values));
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];

  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotW / data.length;
  const gap = data.length > 45 ? 1 : 2;
  const barW = Math.max(1, slot - gap);
  const y = (v) => PAD.top + plotH - (v / max) * plotH;

  // ~6 evenly spaced date labels, always including the last (today).
  const labelEvery = Math.max(1, Math.ceil(data.length / 6));
  const labelIdx = useMemo(() => {
    const set = new Set();
    for (let i = data.length - 1; i >= 0; i -= labelEvery) set.add(i);
    return set;
  }, [data.length, labelEvery]);

  function handleKey(e) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    setActive((i) => {
      const cur = i ?? data.length - 1;
      if (e.key === "Home") return 0;
      if (e.key === "End") return data.length - 1;
      return Math.min(data.length - 1, Math.max(0, cur + (e.key === "ArrowRight" ? 1 : -1)));
    });
  }

  const activeDay = active !== null ? data[active] : null;
  const tipLeft = active !== null ? Math.min(Math.max(PAD.left + slot * active + slot / 2, 70), width - 70) : 0;

  return (
    <div className="crm-chart">
      <div className="crm-chart__controls">
        <div className="crm-segmented" role="group" aria-label="Measure">
          {metrics.map((m) => (
            <button key={m.key} className={m.key === metric ? "is-active" : ""} aria-pressed={m.key === metric} onClick={() => setMetric(m.key)}>
              {m.label}
            </button>
          ))}
        </div>
        <span className="crm-chart__total">
          <strong>{total}</strong> {total === 1 ? current.one : current.label.toLowerCase()} in this period
        </span>
      </div>

      <div className="crm-chart__plot" ref={wrapRef}>
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`${current.label} per day. Use the arrow keys to read each day.`}
          tabIndex={0}
          onKeyDown={handleKey}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className={t === 0 ? "crm-chart__axis" : "crm-chart__grid"} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="crm-chart__tick">
                {Number.isInteger(t) ? t : t.toFixed(1)}
              </text>
            </g>
          ))}

          {data.map((d, i) => {
            const v = d[metric];
            const x = PAD.left + slot * i + gap / 2;
            const h = (v / max) * plotH;
            return (
              <g key={d.date}>
                {v > 0 && (
                  <path d={barPath(x, y(v), barW, h)} className={"crm-chart__bar" + (active === i ? " is-active" : "")} />
                )}
                {/* Full-height hit target: easier to hover than the bar itself. */}
                <rect
                  x={PAD.left + slot * i}
                  y={PAD.top}
                  width={slot}
                  height={plotH}
                  className="crm-chart__hit"
                  onPointerEnter={() => setActive(i)}
                  onPointerDown={() => setActive(i)}
                />
                {labelIdx.has(i) && (
                  <text x={PAD.left + slot * i + slot / 2} y={HEIGHT - 8} textAnchor="middle" className="crm-chart__tick">
                    {formatDay(d.date)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {activeDay && (
          <div className="crm-chart__tip" style={{ left: tipLeft }} role="status">
            <strong>{activeDay[metric]}</strong>
            <span>{activeDay[metric] === 1 ? current.one : current.label.toLowerCase()}</span>
            <span className="crm-chart__tip-date">{formatDay(activeDay.date, { weekday: "short", day: "numeric", month: "short" })}</span>
          </div>
        )}
      </div>

      <button className="admin-link-btn crm-chart__table-toggle" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>
        {showTable ? "Hide table" : "Show as table"}
      </button>
      {showTable && (
        <div className="admin-table-scroll crm-chart__table">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Date</th>
                {metrics.map((m) => (
                  <th key={m.key}>{m.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.date}>
                  <td>{formatDay(d.date, { weekday: "short", day: "numeric", month: "short" })}</td>
                  {metrics.map((m) => (
                    <td key={m.key}>{d[m.key]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
