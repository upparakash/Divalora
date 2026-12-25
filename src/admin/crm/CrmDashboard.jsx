import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getCrmDashboard, getSalesSummary, updateContact, updateTask } from "../../lib/adminApi.js";
import { useAdminUser } from "../AdminContext.js";
import DailyChart from "./DailyChart.jsx";
import WorldMap from "../insights/WorldMap.jsx";
import "../engagement/engagement.css";
import WhatsAppMenu from "./WhatsAppMenu.jsx";
import {
  STAGES,
  SOURCE_LABEL,
  ACTIVITY_ICON,
  contactLabel,
  formatPhone,
  isOverdue,
  notifyCrmChanged,
  timeAgo,
} from "./shared.js";

const PERIODS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
];

const CHART_METRICS = [
  { key: "leads", label: "New leads", one: "new lead" },
  { key: "enquiries", label: "Enquiries", one: "enquiry" },
  { key: "subscribers", label: "Sign-ups", one: "sign-up" },
];

const REFRESH_MS = 60 * 1000;

const rupees = (n) => Number(n).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function CrmDashboard() {
  const user = useAdminUser();
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [sales, setSales] = useState(null);
  const [error, setError] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [, forceTick] = useState(0);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [crm, s] = await Promise.all([getCrmDashboard(days), getSalesSummary(days).catch(() => null)]);
      setData(crm);
      setSales(s);
      setUpdatedAt(new Date());
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  }, [days]);

  useEffect(() => {
    load();
    // Keep the numbers fresh while the dashboard is left open on a shop counter.
    const timer = setInterval(() => document.visibilityState === "visible" && load(), REFRESH_MS);
    const tick = setInterval(() => forceTick((n) => n + 1), 15000);
    return () => {
      clearInterval(timer);
      clearInterval(tick);
    };
  }, [load]);

  async function act(key, action) {
    setBusyId(key);
    try {
      await action();
      notifyCrmChanged();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  if (!data) {
    return error ? <p className="admin-state">Couldn't load the dashboard — {error}</p> : <DashboardSkeleton />;
  }

  const { totals, daily, byStage, bySource, topProducts, tasks, myTasks, attention, unassignedNew, recent } = data;
  const pipelineTotal = Object.values(byStage).reduce((a, b) => a + b, 0);
  const maxSource = Math.max(1, ...bySource.map((s) => s.count));
  const periodLabel = `last ${days} days`;
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="crm-dash">
      <div className="crm-dash__hero">
        <div>
          <h1>
            {greeting()}, {user.name.split(" ")[0]}
          </h1>
          <p className="crm-muted">
            {today}
            {" · "}
            <button className="admin-link-btn crm-dash__refresh" onClick={load} disabled={refreshing} title="Refresh now">
              {refreshing ? "Refreshing…" : `Updated ${timeAgo(updatedAt)}`}
            </button>
          </p>
        </div>
        <div className="crm-dash__hero-actions">
          <div className="crm-segmented" role="group" aria-label="Period">
            {PERIODS.map((p) => (
              <button key={p.days} className={p.days === days ? "is-active" : ""} aria-pressed={p.days === days} onClick={() => setDays(p.days)}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="admin-form__error">{error}</div>}

      {sales && (
        <div className="crm-stats crm-sales">
          <Link to="/admin/orders?view=active" className="crm-stat crm-stat--link">
            <span className="crm-stat__label">Sales today</span>
            <strong className="crm-stat__value">{rupees(sales.today.revenue)}</strong>
            <span className="crm-stat__hint">{sales.today.orders} order(s)</span>
          </Link>
          <Link to="/admin/orders?view=active" className="crm-stat crm-stat--link">
            <span className="crm-stat__label">Sales, {periodLabel}</span>
            <strong className="crm-stat__value">{rupees(sales.period.revenue)}</strong>
            <span className="crm-stat__hint">
              {sales.period.orders} orders · avg {rupees(sales.period.averageOrder)}
            </span>
          </Link>
          <Link to="/admin/orders?view=to_ship" className={"crm-stat crm-stat--link" + (sales.toShip ? " crm-stat--warn" : "")}>
            <span className="crm-stat__label">To ship</span>
            <strong className="crm-stat__value">{sales.toShip}</strong>
            <span className="crm-stat__hint">{sales.returnsOpen} return(s) open</span>
          </Link>
          <Link to="/admin/products" className={"crm-stat crm-stat--link" + (sales.soldOut ? " crm-stat--warn" : "")}>
            <span className="crm-stat__label">Stock alerts</span>
            <strong className="crm-stat__value">{sales.lowStock + sales.soldOut}</strong>
            <span className="crm-stat__hint">
              {sales.lowStock} low · {sales.soldOut} sold out
            </span>
          </Link>
        </div>
      )}

      <div className="crm-quick">
        <button className="crm-quick__btn" onClick={() => window.dispatchEvent(new CustomEvent("crm:add-contact"))}>
          <span className="crm-quick__icon" aria-hidden="true">＋</span>
          <span>
            <strong>Add contact</strong>
            <small>Walk-in, call or DM</small>
          </span>
        </button>
        <Link className="crm-quick__btn" to="/admin/pipeline">
          <span className="crm-quick__icon" aria-hidden="true">▥</span>
          <span>
            <strong>Pipeline board</strong>
            <small>{pipelineTotal} open in pipeline</small>
          </span>
        </Link>
        <Link className="crm-quick__btn" to="/admin/tasks">
          <span className="crm-quick__icon" aria-hidden="true">✓</span>
          <span>
            <strong>Follow-ups</strong>
            <small>
              {tasks.today} today{tasks.overdue ? ` · ${tasks.overdue} overdue` : ""}
            </small>
          </span>
        </Link>
        <Link className="crm-quick__btn" to="/admin/contacts?view=prospects&stage=new&assignedTo=none">
          <span className="crm-quick__icon" aria-hidden="true">✦</span>
          <span>
            <strong>Unassigned leads</strong>
            <small>{unassignedNew ? `${unassignedNew} waiting` : "All picked up"}</small>
          </span>
        </Link>
      </div>

      <div className="crm-stats">
        <Stat label="New leads" metric={totals.newProspects} period={periodLabel} to="/admin/contacts?view=prospects&sort=newest" />
        <Stat label="Product enquiries" metric={totals.enquiries} period={periodLabel} to="/admin/contacts?view=prospects&source=enquiry&sort=newest" />
        <Stat label="Newsletter sign-ups" metric={totals.newSubscribers} period={periodLabel} to="/admin/contacts?view=subscribers&sort=newest" />
        <Stat label="Converted" metric={totals.converted} period={periodLabel} to="/admin/contacts?view=prospects&stage=converted" />
        <Stat
          label="Win rate"
          value={totals.winRate === null ? "—" : `${totals.winRate}%`}
          period={totals.winRate === null ? "no closed leads yet" : "of closed leads"}
          title="Converted ÷ (Converted + Lost), all time"
        />
      </div>

      <div className="crm-dash__map">
        <WorldMap compact />
        <Link to="/admin/map" className="admin-link-btn">Open the full map →</Link>
      </div>

      <div className="crm-dash__main">
        <section className="crm-card crm-dash__chart">
          <div className="crm-card__head">
            <h2>Activity by day</h2>
            <span className="crm-muted">{periodLabel}</span>
          </div>
          <DailyChart data={daily} metrics={CHART_METRICS} />
        </section>

        <section className="crm-card">
          <div className="crm-card__head">
            <h2>My follow-ups</h2>
            <Link to="/admin/tasks">All →</Link>
          </div>
          {myTasks.length === 0 ? (
            <div className="crm-done">
              <span aria-hidden="true">✓</span>
              <p>You're all caught up for today.</p>
            </div>
          ) : (
            <ul className="crm-task-list">
              {myTasks.map((t) => (
                <li key={t.id} className={"crm-task" + (isOverdue(t) ? " is-overdue" : "")}>
                  <input
                    type="checkbox"
                    disabled={busyId === `t${t.id}`}
                    onChange={() => act(`t${t.id}`, () => updateTask(t.id, { completed: true }))}
                    aria-label={`Mark "${t.title}" done`}
                  />
                  <div className="crm-task__body">
                    <div className="crm-task__title">{t.title}</div>
                    <div className="crm-muted">
                      {isOverdue(t) ? "Overdue · " : ""}
                      {new Date(t.dueAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                      {t.contact && (
                        <>
                          {" · "}
                          <Link to={`/admin/contacts/${t.contact.id}`}>{contactLabel(t.contact)}</Link>
                        </>
                      )}
                    </div>
                  </div>
                  {t.contact?.phone && (
                    <a className="crm-icon-btn" href={`tel:${t.contact.phone}`} title="Call" aria-label={`Call ${contactLabel(t.contact)}`}>
                      ☎
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="crm-card crm-attention">
        <div className="crm-card__head">
          <h2>
            Needs attention
            {attention.length > 0 && <span className="crm-count">{attention.length}</span>}
          </h2>
          <span className="crm-muted">New leads not yet contacted — oldest first</span>
        </div>
        {attention.length === 0 ? (
          <div className="crm-done">
            <span aria-hidden="true">✓</span>
            <p>No new leads are waiting. Nice work.</p>
          </div>
        ) : (
          <ul className="crm-attention__list">
            {attention.map((c) => {
              const last = c.submissions?.[0];
              const mine = c.assignedToId === user.id;
              return (
                <li key={c.id} className="crm-attention__item">
                  <button className="crm-attention__main" onClick={() => navigate(`/admin/contacts/${c.id}`)}>
                    <span className="crm-avatar" aria-hidden="true">
                      {contactLabel(c).charAt(0).toUpperCase()}
                    </span>
                    <span className="crm-attention__text">
                      <strong>{contactLabel(c)}</strong>
                      <span className="crm-muted">
                        {last?.type === "enquiry"
                          ? `Asked about ${last.productName}`
                          : last?.type === "order_request"
                            ? "Sent an order request"
                            : SOURCE_LABEL[c.source]}
                        {" · "}
                        {timeAgo(c.createdAt)}
                      </span>
                      {last?.message && <span className="crm-attention__msg">“{last.message}”</span>}
                    </span>
                  </button>
                  <div className="crm-attention__actions">
                    {c.phone && (
                      <>
                        <WhatsAppMenu contact={c} product={last?.productName} onLogged={load} />
                        <a className="admin-btn admin-btn--ghost admin-btn--sm" href={`tel:${c.phone}`} title={formatPhone(c.phone)}>
                          Call
                        </a>
                      </>
                    )}
                    {!c.phone && c.email && (
                      <a className="admin-btn admin-btn--ghost admin-btn--sm" href={`mailto:${c.email}`}>
                        Email
                      </a>
                    )}
                    {mine ? (
                      <span className="crm-pill-mine">Yours</span>
                    ) : (
                      <button
                        className="admin-btn admin-btn--sm"
                        disabled={busyId === `c${c.id}`}
                        onClick={() => act(`c${c.id}`, () => updateContact(c.id, { assignedToId: user.id }))}
                      >
                        Assign to me
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="crm-grid crm-grid--3">
        <section className="crm-card">
          <div className="crm-card__head">
            <h2>Pipeline</h2>
            <Link to="/admin/pipeline">Board →</Link>
          </div>
          {pipelineTotal === 0 ? (
            <p className="crm-empty">No leads in the pipeline yet.</p>
          ) : (
            <>
              <div className="crm-funnel">
                {STAGES.map((s) =>
                  byStage[s.value] ? (
                    <Link
                      key={s.value}
                      to={`/admin/contacts?view=prospects&stage=${s.value}`}
                      className={`crm-funnel__seg crm-stage-bg--${s.value}`}
                      style={{ flexGrow: byStage[s.value] }}
                      title={`${s.label}: ${byStage[s.value]}`}
                      aria-label={`${s.label}: ${byStage[s.value]}`}
                    />
                  ) : null
                )}
              </div>
              <ul className="crm-legend">
                {STAGES.map((s) => (
                  <li key={s.value}>
                    <Link to={`/admin/contacts?view=prospects&stage=${s.value}`}>
                      <span className={`crm-dot crm-stage-bg--${s.value}`} />
                      {s.label}
                      <strong>{byStage[s.value]}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="crm-card">
          <div className="crm-card__head">
            <h2>Most-enquired bags</h2>
            <span className="crm-muted">{periodLabel}</span>
          </div>
          {topProducts.length === 0 ? (
            <p className="crm-empty">No product enquiries in this period.</p>
          ) : (
            <ol className="crm-rank">
              {topProducts.map((p) => (
                <li key={p.slug}>
                  <a href={`/product/${p.slug}`} target="_blank" rel="noreferrer">
                    {p.name}
                  </a>
                  <strong>{p.count}</strong>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="crm-card">
          <div className="crm-card__head">
            <h2>Lead sources</h2>
            <span className="crm-muted">{periodLabel}</span>
          </div>
          {bySource.length === 0 ? (
            <p className="crm-empty">No new contacts in this period.</p>
          ) : (
            <ul className="crm-bars">
              {bySource.map((s) => (
                <li key={s.source}>
                  <Link to={`/admin/contacts?view=&source=${s.source}&sort=newest`} className="crm-bars__label">
                    {SOURCE_LABEL[s.source]}
                  </Link>
                  <span className="crm-bars__track">
                    <span className="crm-bars__fill" style={{ width: `${(s.count / maxSource) * 100}%` }} />
                  </span>
                  <strong>{s.count}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="crm-card">
        <div className="crm-card__head">
          <h2>Recent activity</h2>
        </div>
        {recent.length === 0 ? (
          <p className="crm-empty">Nothing yet. Activity from the website and your team appears here.</p>
        ) : (
          <ul className="crm-feed">
            {recent.map((a) => (
              <li key={a.id}>
                <span className={`crm-feed__icon crm-feed__icon--${a.type}`} aria-hidden="true">
                  {ACTIVITY_ICON[a.type]}
                </span>
                <div>
                  <Link to={`/admin/contacts/${a.contactId}`} className="crm-feed__who">
                    {contactLabel(a.contact)}
                  </Link>
                  <span className="crm-feed__what">
                    {a.staff ? `${a.staff.name}: ` : ""}
                    {a.body}
                  </span>
                </div>
                <span className="crm-muted crm-feed__when">{timeAgo(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// A stat card; clicking it opens the matching filtered contact list.
function Stat({ label, metric, value, period, to, title }) {
  const shown = metric ? metric.current : value;
  let trend = null;
  if (metric) {
    const { current, previous } = metric;
    if (previous === 0 && current === 0) trend = { dir: "flat", text: "no change" };
    else if (previous === 0) trend = { dir: "up", text: "new" };
    else {
      const pct = Math.round(((current - previous) / previous) * 100);
      trend = { dir: pct > 0 ? "up" : pct < 0 ? "down" : "flat", text: `${pct > 0 ? "+" : ""}${pct}%` };
    }
  }
  const content = (
    <>
      <span className="crm-stat__label">{label}</span>
      <strong className="crm-stat__value">{shown}</strong>
      <span className="crm-stat__hint">
        {trend && (
          <span className={`crm-trend crm-trend--${trend.dir}`} title={`Previous period: ${metric.previous}`}>
            {trend.dir === "up" ? "▲" : trend.dir === "down" ? "▼" : "•"} {trend.text}
          </span>
        )}
        {period}
      </span>
    </>
  );
  return to ? (
    <Link to={to} className="crm-stat crm-stat--link" title={title}>
      {content}
    </Link>
  ) : (
    <div className="crm-stat" title={title}>
      {content}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="crm-dash" aria-busy="true" aria-label="Loading dashboard">
      <div className="crm-skel crm-skel--title" />
      <div className="crm-quick">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="crm-skel crm-skel--quick" />
        ))}
      </div>
      <div className="crm-stats">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="crm-skel crm-skel--stat" />
        ))}
      </div>
      <div className="crm-skel crm-skel--chart" />
    </div>
  );
}
