import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { INDIA_GRID, INDIA_TILES } from "./indiaTiles.js";
import { COUNTRY_CENTROIDS } from "./countryCentroids.js";
import { loadWorldDots, makeProjection, MAP_WIDTH } from "./worldDots.js";
import {
  METRICS,
  ariaSummary,
  countryName,
  formatMetric,
  fullCount,
  fullINR,
  hasActivity,
} from "./geoFormat.js";
import "./worldMap.css";

// Animated activity map for the admin: likes, wishlist adds, orders and
// revenue per Indian state (tile cartogram — no borders drawn) or per
// country (dotted world map). Data: GET /api/admin/geo?days=N.

const PERIODS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
];
const REFRESH_MS = 60_000;
const STAGGER_MS = 60;
const ZERO = { likes: 0, wishlist: 0, orders: 0, revenue: 0 };
const METRIC_KEYS = ["likes", "wishlist", "orders", "revenue"];
const WORLD_DEFAULT_HEIGHT = 426;

/* ------------------------------------------------------------- helpers */

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
function subscribeReduced(cb) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener?.("change", cb);
  return () => mq.removeEventListener?.("change", cb);
}
function getReduced() {
  return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(REDUCED_QUERY).matches;
}
function useReducedMotion() {
  return useSyncExternalStore(subscribeReduced, getReduced, () => false);
}

function useCountUp(target, reduced, delay = 0, duration = 800) {
  const [shown, setShown] = useState(reduced ? target : 0);
  const shownRef = useRef(reduced ? target : 0);
  useEffect(() => {
    if (reduced) {
      shownRef.current = target;
      setShown(target);
      return undefined;
    }
    const from = shownRef.current;
    if (from === target) return undefined;
    const t0 = performance.now() + delay;
    let raf = 0;
    const tick = (now) => {
      const p = Math.max(0, Math.min(1, (now - t0) / duration));
      const eased = 1 - Math.pow(1 - p, 3);
      const v = from + (target - from) * eased;
      shownRef.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced, delay, duration]);
  return reduced ? target : shown;
}

function withAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a.toFixed(3)})`;
}

function metricOf(key) {
  return METRICS.find((m) => m.key === key) || METRICS[3];
}

function sumRows(rows) {
  const out = { ...ZERO };
  for (const r of rows) for (const k of METRIC_KEYS) out[k] += Number(r[k]) || 0;
  return out;
}

/* ---------------------------------------------------------------- data */

function useGeo(days) {
  const [state, setState] = useState({ data: null, error: "", loading: true, refreshing: false });
  const [tick, setTick] = useState(0);
  const lastLoad = useRef(0);

  useEffect(() => {
    let alive = true;
    let ctrl = null;

    async function load(initial) {
      ctrl?.abort();
      ctrl = new AbortController();
      lastLoad.current = Date.now();
      setState((s) => ({ ...s, loading: initial && !s.data ? true : s.loading, refreshing: true }));
      try {
        const res = await fetch(`/api/admin/geo?days=${days}`, { credentials: "include", signal: ctrl.signal });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(
            res.status === 401 || res.status === 403
              ? "Your admin session has expired. Sign in again to see the map."
              : body.error || `Couldn't load map data (${res.status}).`,
          );
        }
        const data = await res.json();
        if (alive) setState({ data, error: "", loading: false, refreshing: false });
      } catch (err) {
        if (err.name === "AbortError" || !alive) return;
        setState((s) => ({ ...s, error: err.message || "Couldn't load map data.", loading: false, refreshing: false }));
      }
    }

    load(true);
    const id = setInterval(() => {
      if (!document.hidden) load(false);
    }, REFRESH_MS);
    const onVisible = () => {
      if (!document.hidden && Date.now() - lastLoad.current > REFRESH_MS) load(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      ctrl?.abort();
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [days, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

/* --------------------------------------------------------------- icons */

function MetricIcon({ metric, size = 12 }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": true, focusable: "false", className: "geo-icon" };
  switch (metric) {
    case "likes":
      return (
        <svg {...common}>
          <path fill="currentColor" d="M12 20.6s-7.7-4.7-9.6-9.5C1.1 7.6 3.4 4 7 4c2.1 0 3.9 1.2 5 3 1.1-1.8 2.9-3 5-3 3.6 0 5.9 3.6 4.6 7.1-1.9 4.8-9.6 9.5-9.6 9.5z" />
        </svg>
      );
    case "wishlist":
      return (
        <svg {...common}>
          <path fill="currentColor" d="M6.5 3h11A1.5 1.5 0 0 1 19 4.5V21l-7-4.4L5 21V4.5A1.5 1.5 0 0 1 6.5 3z" />
        </svg>
      );
    case "orders":
      return (
        <svg {...common}>
          <path fill="currentColor" d="M5.2 8h13.6l1 13H4.2l1-13z" />
          <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M9 10V7a3 3 0 0 1 6 0v3" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6.5 4h11M6.5 8.5h11M6.5 4h3.8a4.6 4.6 0 0 1 0 9.2H6.5L14 21"
          />
        </svg>
      );
  }
}

/* ------------------------------------------------------------- numbers */

function Num({ metric, value, compact = true, reduced, delay = 0 }) {
  const v = useCountUp(Number(value) || 0, reduced, delay);
  const ref = useRef(null);
  const prev = useRef(value);
  useEffect(() => {
    if (prev.current === value) return;
    prev.current = value;
    if (!reduced && ref.current?.animate) {
      ref.current.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.2)", filter: "brightness(1.15)" }, { transform: "scale(1)" }],
        { duration: 520, easing: "ease-out" },
      );
    }
  }, [value, reduced]);
  return (
    <span ref={ref} className="geo-num">
      {formatMetric(metric, v, compact)}
    </span>
  );
}

function MetricLines({ row, reduced, delay, keys = METRIC_KEYS }) {
  return (
    <span className="geo-lines">
      {keys.map((k) => (
        <span key={k} className={`geo-line geo-line--${k}${row[k] > 0 ? "" : " is-zero"}`}>
          <MetricIcon metric={k} />
          <Num metric={k} value={row[k]} reduced={reduced} delay={delay} />
        </span>
      ))}
    </span>
  );
}

/* ------------------------------------------------------------- tooltip */

function Tooltip({ tip, stageWidth }) {
  if (!tip) return null;
  const half = 112;
  const x = Math.max(half, Math.min(stageWidth - half, tip.x));
  const below = tip.top < 150;
  return (
    <div
      className={`geo-tip${below ? " is-below" : ""}`}
      role="tooltip"
      style={{ left: x, top: below ? tip.bottom + 10 : tip.top - 10 }}
    >
      <strong className="geo-tip__name">{tip.name}</strong>
      {hasActivity(tip.row) ? (
        <dl className="geo-tip__rows">
          {METRICS.map((m) => (
            <div key={m.key} className={`geo-tip__row geo-tip__row--${m.key}`}>
              <dt>
                <MetricIcon metric={m.key} /> {m.label}
              </dt>
              <dd>{m.key === "revenue" ? fullINR(tip.row.revenue) : fullCount(tip.row[m.key])}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <span className="geo-tip__none">No activity in this period</span>
      )}
      {tip.note && <span className="geo-tip__note">{tip.note}</span>}
    </div>
  );
}

function useTooltip(stageRef) {
  const [tip, setTip] = useState(null);
  const show = useCallback(
    (el, name, row, note) => {
      const stage = stageRef.current;
      if (!stage || !el) return;
      const s = stage.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      setTip({ name, row, note, x: r.left - s.left + r.width / 2, top: r.top - s.top, bottom: r.bottom - s.top });
    },
    [stageRef],
  );
  const hide = useCallback(() => setTip(null), []);
  return { tip, show, hide };
}

/* ----------------------------------------------------------- India view */

function IndiaTiles({ rows, shade, reduced, empty, tooltip }) {
  const byName = useMemo(() => {
    const m = new Map();
    for (const r of rows) m.set(r.region, r);
    return m;
  }, [rows]);

  const shadeMetric = metricOf(shade);
  const { max, rank } = useMemo(() => {
    const active = INDIA_TILES.map((t) => byName.get(t.name)).filter(hasActivity);
    active.sort((a, b) => (b[shade] || 0) - (a[shade] || 0) || b.revenue - a.revenue || b.orders - a.orders);
    const rk = new Map(active.map((r, i) => [r.region, i]));
    return { max: Math.max(0, ...active.map((r) => Number(r[shade]) || 0)), rank: rk };
  }, [byName, shade]);

  return (
    <div className="geo-india" style={{ "--geo-cols": INDIA_GRID.cols, "--geo-rows": INDIA_GRID.rows }}>
      <div className="geo-india__grid">
        {INDIA_TILES.map((t) => {
          const row = byName.get(t.name) || { region: t.name, ...ZERO };
          const active = !empty && hasActivity(row);
          const i = rank.get(t.name) ?? 0;
          const intensity = active && max > 0 ? Math.sqrt((Number(row[shade]) || 0) / max) : 0;
          const style = { gridColumn: t.col + 1, gridRow: t.row + 1, "--geo-i": i };
          if (active) {
            style["--geo-tint"] = withAlpha(shadeMetric.color, 0.08 + 0.34 * intensity);
            style["--geo-edge"] = withAlpha(shadeMetric.color, 0.35 + 0.5 * intensity);
          }
          return (
            <button
              key={t.code}
              type="button"
              className={`geo-tile${active ? " is-active" : ""}`}
              style={style}
              aria-label={ariaSummary(t.name, row)}
              onMouseEnter={(e) => tooltip.show(e.currentTarget, t.name, row)}
              onMouseLeave={tooltip.hide}
              onFocus={(e) => tooltip.show(e.currentTarget, t.name, row)}
              onBlur={tooltip.hide}
            >
              <span className="geo-tile__code" aria-hidden="true">
                {t.code}
              </span>
              {active && (
                <>
                  <span className="geo-tile__ring" aria-hidden="true" />
                  <span className="geo-card geo-card--tile" aria-hidden="true">
                    <MetricLines row={row} reduced={reduced} delay={i * STAGGER_MS} />
                  </span>
                  <span className="geo-tile__dot" aria-hidden="true" />
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- World view */

function useElementWidth(ref) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver((entries) => setWidth(entries[0].contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

function rectsOverlap(a, b, pad = 4) {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

/** Greedy placement: biggest first; each card tries spots around its marker. */
function placeCards(items, width, height, cardW, cardH) {
  const placed = [];
  const gap = 6;
  const lift = 12;
  // Spots on a half-card grid around the default position, nearest first.
  const candidates = [];
  for (let cy = -6; cy <= 6; cy += 1) {
    for (let cx = -6; cx <= 6; cx += 1) candidates.push([cx / 2, cy / 2]);
  }
  const cost = ([cx, cy]) => Math.hypot(cx * cardW, cy * cardH * 1.15) + (cy > 0 ? cardH * 0.3 : 0);
  candidates.sort((a, b) => cost(a) - cost(b));
  const clamp = (r) => ({
    ...r,
    x: Math.max(2, Math.min(width - r.w - 2, r.x)),
    y: Math.max(2, Math.min(height - r.h - 2, r.y)),
  });
  for (const it of items) {
    const base = { x: it.px - cardW / 2, y: it.py - lift - cardH, w: cardW, h: cardH };
    let chosen = null;
    for (const [cx, cy] of candidates) {
      const r = clamp({ ...base, x: base.x + cx * (cardW + gap), y: base.y + cy * (cardH + gap) });
      if (!placed.some((p) => rectsOverlap(p.rect, r))) {
        chosen = r;
        break;
      }
    }
    if (!chosen) chosen = clamp(base);
    const nudged = Math.abs(chosen.x - base.x) > 1 || Math.abs(chosen.y - base.y) > 1;
    placed.push({ ...it, rect: chosen, nudged });
  }
  return placed;
}

function WorldDots({ rows, shade, reduced, empty, compact, tooltip }) {
  const wrapRef = useRef(null);
  const width = useElementWidth(wrapRef);
  const [dots, setDots] = useState(null);
  const [dotError, setDotError] = useState("");

  useEffect(() => {
    let alive = true;
    loadWorldDots()
      .then((d) => alive && setDots(d))
      .catch(() => alive && setDotError("The world map couldn't be drawn. The table below still has every country."));
    return () => {
      alive = false;
    };
  }, []);

  const projection = useMemo(() => makeProjection(), []);
  const vbH = dots?.height || WORLD_DEFAULT_HEIGHT;
  const scale = width > 0 ? width / MAP_WIDTH : 0;
  const pxH = vbH * scale;
  const mini = width > 0 && width < 560;
  const cardW = mini ? 66 : compact ? 98 : 108;
  const cardH = mini ? 22 : compact ? 72 : 78;
  const shadeMetric = metricOf(shade);

  const placed = useMemo(() => {
    if (empty || !scale) return [];
    const items = rows
      .filter((r) => hasActivity(r) && COUNTRY_CENTROIDS[r.country])
      .map((r) => {
        const [lat, lon] = COUNTRY_CENTROIDS[r.country];
        const [x, y] = projection([lon, lat]);
        return { row: r, code: r.country, name: countryName(r.country), x, y, px: x * scale, py: y * scale };
      })
      .sort((a, b) => (b.row[shade] || 0) - (a.row[shade] || 0) || b.row.revenue - a.row.revenue || b.row.orders - a.row.orders);
    return placeCards(items, width, pxH, cardW, cardH);
  }, [rows, shade, empty, scale, width, pxH, cardW, cardH, projection]);

  const max = Math.max(0, ...placed.map((p) => Number(p.row[shade]) || 0));

  return (
    <div className="geo-world" ref={wrapRef} style={{ aspectRatio: `${MAP_WIDTH} / ${vbH}` }}>
      <svg className="geo-world__svg" viewBox={`0 0 ${MAP_WIDTH} ${vbH}`} role="img" aria-label="Dotted world map">
        <defs>
          {placed.map((p) => (
            <radialGradient key={p.code} id={`geo-glow-${p.code}`}>
              <stop offset="0%" stopColor={shadeMetric.color} stopOpacity="0.45" />
              <stop offset="100%" stopColor={shadeMetric.color} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>
        {dots ? <path className="geo-world__land" d={dots.path} /> : <rect className="geo-world__loading" x="0" y="0" width={MAP_WIDTH} height={vbH} rx="12" />}
        {placed.map((p, i) => {
          const intensity = max > 0 ? Math.sqrt((Number(p.row[shade]) || 0) / max) : 0;
          const glowR = 14 + 22 * intensity;
          const cx = p.rect.x / scale + p.rect.w / scale / 2;
          const cy = (p.rect.y + p.rect.h) / scale;
          const ty = p.rect.y / scale;
          // leader line from the marker to the nearest edge of a nudged card
          const ly = p.y < ty ? ty : p.y > cy ? cy : p.y;
          return (
            <g key={p.code} className="geo-marker" style={{ "--geo-i": i, "--geo-c": shadeMetric.color }}>
              <circle cx={p.x} cy={p.y} r={glowR} fill={`url(#geo-glow-${p.code})`} className="geo-marker__glow" />
              {p.nudged && <line x1={p.x} y1={p.y} x2={cx} y2={ly} className="geo-marker__leader" />}
              <circle cx={p.x} cy={p.y} r="9" className="geo-marker__ring" />
              <circle cx={p.x} cy={p.y} r="4" className="geo-marker__dot" />
            </g>
          );
        })}
      </svg>

      {placed.map((p, i) => (
        <button
          key={p.code}
          type="button"
          className={`geo-card geo-card--world${mini ? " is-mini" : ""}`}
          style={{ left: p.rect.x, top: p.rect.y, width: p.rect.w, minHeight: p.rect.h, "--geo-i": i, "--geo-c": shadeMetric.color }}
          aria-label={ariaSummary(p.name, p.row)}
          onMouseEnter={(e) => tooltip.show(e.currentTarget, p.name, p.row)}
          onMouseLeave={tooltip.hide}
          onFocus={(e) => tooltip.show(e.currentTarget, p.name, p.row)}
          onBlur={tooltip.hide}
        >
          <span className="geo-card__title" aria-hidden="true">
            {p.code}
            {!mini && <span className="geo-card__name">{p.name}</span>}
          </span>
          {mini ? (
            <span className={`geo-line geo-line--${shade}`} aria-hidden="true">
              <Num metric={shade} value={p.row[shade]} reduced={reduced} delay={i * STAGGER_MS} />
            </span>
          ) : (
            <span aria-hidden="true">
              <MetricLines row={p.row} reduced={reduced} delay={i * STAGGER_MS} />
            </span>
          )}
        </button>
      ))}

      {dotError && <p className="geo-world__error">{dotError}</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- table */

function GeoTable({ rows, view }) {
  const [sort, setSort] = useState({ key: "revenue", dir: "desc" });
  const sorted = useMemo(() => {
    const list = rows.filter(hasActivity).map((r) => ({
      ...r,
      name: view === "india" ? r.region : countryName(r.country),
      offMap: view === "world" && !COUNTRY_CENTROIDS[r.country],
    }));
    const { key, dir } = sort;
    const mul = dir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      const d = key === "name" ? a.name.localeCompare(b.name) : (Number(a[key]) || 0) - (Number(b[key]) || 0);
      return d * mul || b.revenue - a.revenue || a.name.localeCompare(b.name);
    });
    return list;
  }, [rows, view, sort]);

  if (!sorted.length) return null;

  const cols = [{ key: "name", label: view === "india" ? "State / UT" : "Country" }, ...METRICS.map((m) => ({ key: m.key, label: m.label }))];
  const toggle = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" }));

  return (
    <div className="geo-table-wrap">
      <table className="geo-table">
        <thead>
          <tr>
            {cols.map((c) => {
              const active = sort.key === c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  className={c.key === "name" ? "" : `geo-num-col geo-th--${c.key}`}
                  aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                >
                  <button type="button" onClick={() => toggle(c.key)}>
                    {c.key !== "name" && <MetricIcon metric={c.key} />}
                    {c.label}
                    <span className="geo-sort" aria-hidden="true">
                      {active ? (sort.dir === "asc" ? "▲" : "▼") : ""}
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.name}>
              <th scope="row">
                {r.name}
                {r.offMap && <span className="geo-offmap">not on map</span>}
              </th>
              <td className="geo-num-col">{fullCount(r.likes)}</td>
              <td className="geo-num-col">{fullCount(r.wishlist)}</td>
              <td className="geo-num-col">{fullCount(r.orders)}</td>
              <td className="geo-num-col">{fullINR(r.revenue)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ----------------------------------------------------------------- KPIs */

function Kpi({ metric, value, reduced, index }) {
  return (
    <div className={`geo-kpi geo-kpi--${metric.key}`} style={{ "--geo-i": index }}>
      <span className="geo-kpi__icon">
        <MetricIcon metric={metric.key} size={15} />
      </span>
      <span className="geo-kpi__body">
        <span className="geo-kpi__label">{metric.label}</span>
        <strong className="geo-kpi__value">
          <Num metric={metric.key} value={value} compact={false} reduced={reduced} delay={index * STAGGER_MS} />
        </strong>
      </span>
    </div>
  );
}

function describeCounts(row) {
  const parts = [];
  if (row.likes) parts.push(`${fullCount(row.likes)} like${row.likes === 1 ? "" : "s"}`);
  if (row.wishlist) parts.push(`${fullCount(row.wishlist)} wishlist add${row.wishlist === 1 ? "" : "s"}`);
  if (row.orders) parts.push(`${fullCount(row.orders)} order${row.orders === 1 ? "" : "s"}`);
  if (row.revenue) parts.push(`${fullINR(row.revenue)} revenue`);
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function timeLabel(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

/* ----------------------------------------------------------- component */

export default function WorldMap({ compact = false }) {
  const [view, setView] = useState("india");
  const [days, setDays] = useState(30);
  const [shadeChoice, setShadeChoice] = useState(null);
  const reduced = useReducedMotion();
  const { data, error, loading, refreshing, reload } = useGeo(days);

  const stageRef = useRef(null);
  const stageWidth = useElementWidth(stageRef);
  const tooltip = useTooltip(stageRef);
  const hideTip = tooltip.hide;

  const totals = { ...ZERO, ...(data?.totals || {}) };
  const unknown = { ...ZERO, ...(data?.unknown || {}) };
  const india = useMemo(() => data?.india || [], [data]);
  const countries = useMemo(() => data?.countries || [], [data]);
  const rows = view === "india" ? india : countries;
  const viewHas = rows.some(hasActivity);
  const anyData = hasActivity(totals) || countries.some(hasActivity) || india.some(hasActivity);

  const autoShade = useMemo(() => {
    for (const k of ["revenue", "orders", "wishlist", "likes"]) if (rows.some((r) => Number(r[k]) > 0)) return k;
    return "revenue";
  }, [rows]);
  const shade = shadeChoice || autoShade;

  // India activity whose state couldn't be resolved, and activity outside India.
  const { indiaUnplaced, abroad } = useMemo(() => {
    const inRow = countries.find((c) => c.country === "IN") || ZERO;
    const states = sumRows(india);
    const unplaced = {};
    for (const k of METRIC_KEYS) unplaced[k] = Math.max(0, (Number(inRow[k]) || 0) - states[k]);
    return { indiaUnplaced: unplaced, abroad: sumRows(countries.filter((c) => c.country !== "IN")) };
  }, [countries, india]);

  const offMap = useMemo(
    () => countries.filter((c) => hasActivity(c) && !COUNTRY_CENTROIDS[c.country]),
    [countries],
  );

  useEffect(() => {
    hideTip();
  }, [view, days, hideTip]);

  const emptyMessage = !data
    ? ""
    : !anyData
      ? `No likes, wishlist adds or orders in the last ${days} days yet.`
      : !viewHas
        ? view === "india"
          ? `No activity could be placed in an Indian state in the last ${days} days.`
          : `No activity could be placed on the map in the last ${days} days.`
        : "";

  const Heading = compact ? "h2" : "h1";

  return (
    <section className={`geo${compact ? " geo--compact crm-card" : ""}${reduced ? " geo--still" : ""}`} aria-busy={loading}>
      <header className="geo-head">
        <div className="geo-head__text">
          <Heading className="geo-title">World map</Heading>
          {!compact && (
            <p className="crm-muted geo-sub">
              Where shoppers like, wishlist and buy — last {days} days. Updates every minute.
            </p>
          )}
        </div>
        <div className="geo-controls">
          <div className="crm-segmented geo-seg" role="group" aria-label="Map view">
            <button type="button" className={view === "india" ? "is-active" : ""} aria-pressed={view === "india"} onClick={() => setView("india")}>
              India
            </button>
            <button type="button" className={view === "world" ? "is-active" : ""} aria-pressed={view === "world"} onClick={() => setView("world")}>
              World
            </button>
          </div>
          <div className="crm-segmented geo-seg" role="group" aria-label="Period">
            {PERIODS.map((p) => (
              <button key={p.days} type="button" className={p.days === days ? "is-active" : ""} aria-pressed={p.days === days} onClick={() => setDays(p.days)}>
                {compact ? p.label.replace(" days", "d").replace("1 year", "1y") : p.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {error && (
        <div className="admin-form__error geo-error">
          {error}{" "}
          <button type="button" className="admin-link-btn" onClick={reload}>
            Try again
          </button>
        </div>
      )}

      <div className="geo-kpis" key={`kpi-${days}`}>
        {METRICS.map((m, i) => (
          <Kpi key={m.key} metric={m} value={totals[m.key]} reduced={reduced} index={i} />
        ))}
      </div>

      <div className="geo-legend" role="group" aria-label="Shade map by">
        <span className="geo-legend__label">Shade by</span>
        {METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            className={`geo-legend__item geo-legend__item--${m.key}${shade === m.key ? " is-active" : ""}`}
            aria-pressed={shade === m.key}
            onClick={() => setShadeChoice(m.key)}
          >
            <MetricIcon metric={m.key} />
            {m.label}
          </button>
        ))}
        <span className="geo-legend__meta crm-muted">
          {refreshing && data ? "Refreshing…" : data?.updatedAt ? `Updated ${timeLabel(data.updatedAt)}` : ""}
        </span>
      </div>

      <div
        ref={stageRef}
        className={`geo-stage geo-stage--${view}${emptyMessage ? " is-empty" : ""}${loading && !data ? " is-loading" : ""}`}
      >
        {view === "india" ? (
          <IndiaTiles key={`india-${days}`} rows={india} shade={shade} reduced={reduced} empty={!!emptyMessage} tooltip={tooltip} />
        ) : (
          <WorldDots key={`world-${days}`} rows={countries} shade={shade} reduced={reduced} empty={!!emptyMessage} compact={compact} tooltip={tooltip} />
        )}
        {emptyMessage && (
          <div className="geo-empty">
            <p>{emptyMessage}</p>
            {anyData && view === "india" && hasActivity(abroad) && (
              <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => setView("world")}>
                See the world view
              </button>
            )}
          </div>
        )}
        {loading && !data && !error && <div className="geo-empty geo-empty--loading">Loading map…</div>}
        <Tooltip tip={tooltip.tip} stageWidth={stageWidth} />
      </div>

      <div className="geo-notes">
        {view === "india" && !emptyMessage && hasActivity(abroad) && (
          <p className="geo-note">
            Outside India: {describeCounts(abroad)}.{" "}
            <button type="button" className="admin-link-btn" onClick={() => setView("world")}>
              See the world view
            </button>
          </p>
        )}
        {view === "india" && hasActivity(indiaUnplaced) && (
          <p className="geo-note">In India, state not known: {describeCounts(indiaUnplaced)}.</p>
        )}
        {view === "world" && offMap.length > 0 && (
          <p className="geo-note">
            {offMap.length === 1 ? "1 country isn't" : `${offMap.length} countries aren't`} pinned on the map
            {compact ? ": " : " (listed in the table below): "}
            {offMap.map((c) => countryName(c.country)).join(", ")}.
          </p>
        )}
        {hasActivity(unknown) && (
          <p className="geo-note geo-note--unknown">
            <strong>Location unknown:</strong> {describeCounts(unknown)}. Approximate location comes from the delivery or saved
            address, or from the visitor&rsquo;s IP address; local or private-network traffic can&rsquo;t be placed.
          </p>
        )}
      </div>

      {!compact && <GeoTable rows={rows} view={view} />}
    </section>
  );
}
