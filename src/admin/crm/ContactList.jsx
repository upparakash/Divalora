import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { listContacts, listContactTags, listStaff, contactsExportUrl, bulkContacts, updateContact } from "../../lib/adminApi.js";
import { useAdminUser } from "../AdminContext.js";
import {
  STAGES,
  STAGE_LABEL,
  SOURCES,
  SOURCE_LABEL,
  canManageCatalog,
  contactLabel,
  formatPhone,
  notifyCrmChanged,
  timeAgo,
} from "./shared.js";

const FILTER_KEYS = ["view", "stage", "source", "tag", "assignedTo", "q", "sort", "inactiveDays"];

// One-click saved views. Each is a full set of filters.
const QUICK_VIEWS = [
  { label: "All leads", params: {} },
  { label: "My leads", params: { assignedTo: "me" } },
  { label: "New & unassigned", params: { stage: "new", assignedTo: "none" } },
  { label: "Interested", params: { stage: "interested" } },
  { label: "Gone quiet (7+ days)", params: { inactiveDays: "7" } },
  { label: "Customers", params: { stage: "converted" } },
  { label: "Newsletter", params: { view: "subscribers" } },
  { label: "Everyone", params: { view: "" } },
];

function viewMatches(params, filters) {
  const full = { view: "prospects", ...params };
  return FILTER_KEYS.filter((k) => k !== "q" && k !== "sort").every((k) => (full[k] ?? "") === (filters[k] ?? ""));
}

export default function ContactList() {
  const user = useAdminUser();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? (k === "view" ? "prospects" : "")]));
  const page = Number(params.get("page")) || 1;
  const paramsKey = params.toString();

  const [search, setSearch] = useState(filters.q);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [staff, setStaff] = useState([]);
  const [tags, setTags] = useState([]);
  const [showMore, setShowMore] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Keep the box in sync when the search changes from outside (header search, back button).
  useEffect(() => setSearch(filters.q), [filters.q]);

  useEffect(() => {
    listStaff({ active: "true" }).then(setStaff).catch(() => {});
    listContactTags().then(setTags).catch(() => {});
  }, [reloadKey]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    listContacts({ ...filters, page, limit: 50 })
      .then((d) => {
        if (cancelled) return;
        setData(d);
        // Drop selections that are no longer on screen.
        setSelected((sel) => new Set(d.items.filter((c) => sel.has(c.id)).map((c) => c.id)));
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
    // paramsKey captures every filter and the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey, reloadKey]);

  function setFilter(key, value) {
    const next = new URLSearchParams(params);
    if (value || (key === "view" && value === "")) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    setParams(next, { replace: true });
  }

  function applyView(viewParams) {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(viewParams)) next.set(k, v);
    if (filters.sort) next.set("sort", filters.sort);
    setSearch("");
    setParams(next, { replace: true });
  }

  function handleSearch(e) {
    e.preventDefault();
    setFilter("q", search.trim());
  }

  function goToPage(p) {
    const next = new URLSearchParams(params);
    next.set("page", p);
    setParams(next);
  }

  function toggle(id) {
    setSelected((sel) => {
      const next = new Set(sel);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (!data) return;
    setSelected((sel) => (sel.size === data.items.length ? new Set() : new Set(data.items.map((c) => c.id))));
  }

  async function runBulk(action, value, describe) {
    if (!selected.size) return;
    if (action === "delete" && !window.confirm(`Delete ${selected.size} contact(s) and their timelines? This can't be undone.`)) return;
    setBulkBusy(true);
    setNotice(null);
    try {
      const { changed } = await bulkContacts([...selected], action, value);
      setNotice(`${describe} — ${changed} contact${changed === 1 ? "" : "s"} updated.`);
      setSelected(new Set());
      notifyCrmChanged();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBulkBusy(false);
    }
  }

  async function changeStage(contact, stage) {
    setData((d) => ({ ...d, items: d.items.map((c) => (c.id === contact.id ? { ...c, stage, isProspect: true } : c)) }));
    try {
      await updateContact(contact.id, { stage });
      notifyCrmChanged();
    } catch (err) {
      setError(err.message);
      setReloadKey((k) => k + 1);
    }
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const activeView = QUICK_VIEWS.find((v) => viewMatches(v.params, filters));
  const hasExtraFilters = !activeView || !!filters.q;
  const manager = canManageCatalog(user);
  const allSelected = data && data.items.length > 0 && selected.size === data.items.length;

  return (
    <>
      <div className="admin__toolbar">
        <h1>Contacts {data && <span className="crm-muted">({data.total})</span>}</h1>
        <div className="crm-toolbar-actions">
          {manager && (
            <>
              <Link className="admin-btn admin-btn--ghost" to="/admin/contacts/duplicates">
                Find duplicates
              </Link>
              <a className="admin-btn admin-btn--ghost" href={contactsExportUrl({ ...filters })} download>
                Export CSV
              </a>
            </>
          )}
        </div>
      </div>

      <div className="crm-views" role="tablist" aria-label="Saved views">
        {QUICK_VIEWS.map((v) => {
          const active = activeView === v;
          return (
            <button key={v.label} role="tab" aria-selected={active} className={active ? "is-active" : ""} onClick={() => applyView(v.params)}>
              {v.label}
            </button>
          );
        })}
      </div>

      <form className="crm-filters" onSubmit={handleSearch}>
        <input
          type="search"
          placeholder="Search name, phone, email, city…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search contacts"
        />
        <button type="submit" className="admin-btn admin-btn--sm">
          Search
        </button>
        <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore}>
          {showMore ? "Fewer filters" : "More filters"}
        </button>
        {hasExtraFilters && (
          <button type="button" className="admin-link-btn" onClick={() => applyView({})}>
            Reset
          </button>
        )}
      </form>

      {showMore && (
        <div className="crm-filters crm-filters--more">
          <select value={filters.stage} onChange={(e) => setFilter("stage", e.target.value)} aria-label="Stage">
            <option value="">All stages</option>
            {STAGES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <select value={filters.source} onChange={(e) => setFilter("source", e.target.value)} aria-label="Source">
            <option value="">All sources</option>
            {SOURCES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <select value={filters.assignedTo} onChange={(e) => setFilter("assignedTo", e.target.value)} aria-label="Assigned to">
            <option value="">Anyone</option>
            <option value="me">Assigned to me</option>
            <option value="none">Unassigned</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select value={filters.tag} onChange={(e) => setFilter("tag", e.target.value)} aria-label="Tag">
            <option value="">Any tag</option>
            {tags.map((t) => (
              <option key={t.tag} value={t.tag}>
                {t.tag} ({t.count})
              </option>
            ))}
          </select>
          <select value={filters.inactiveDays} onChange={(e) => setFilter("inactiveDays", e.target.value)} aria-label="Last activity">
            <option value="">Any activity</option>
            <option value="3">Quiet 3+ days</option>
            <option value="7">Quiet 7+ days</option>
            <option value="30">Quiet 30+ days</option>
          </select>
          <select value={filters.sort} onChange={(e) => setFilter("sort", e.target.value)} aria-label="Sort">
            <option value="">Sort: recent activity</option>
            <option value="newest">Sort: newest first</option>
            <option value="name">Sort: name A–Z</option>
          </select>
        </div>
      )}

      {notice && <p className="crm-success">{notice}</p>}

      {selected.size > 0 && (
        <BulkBar
          count={selected.size}
          staff={staff}
          tags={tags}
          busy={bulkBusy}
          canDelete={manager}
          onAction={runBulk}
          onClear={() => setSelected(new Set())}
        />
      )}

      {error ? (
        <p className="admin-state">Couldn't load contacts — {error}</p>
      ) : !data ? (
        <p className="admin-state">Loading…</p>
      ) : data.items.length === 0 ? (
        <div className="crm-card crm-empty-state">
          <p>
            {hasExtraFilters || activeView?.label !== "All leads"
              ? "No contacts match this view."
              : "No contacts yet. Website enquiries, contact messages and newsletter sign-ups appear here automatically."}
          </p>
          <button className="admin-btn" onClick={() => window.dispatchEvent(new CustomEvent("crm:add-contact"))}>
            + Add a contact
          </button>
        </div>
      ) : (
        <>
          <div className="admin-table-scroll crm-list">
            <table className="admin-table crm-table">
              <thead>
                <tr>
                  <th className="crm-table__check">
                    <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all on this page" />
                  </th>
                  <th>Name</th>
                  <th>Phone / Email</th>
                  <th>Stage</th>
                  <th>Source</th>
                  <th>Tags</th>
                  <th>Assigned</th>
                  <th>Last activity</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <tr
                    key={c.id}
                    className={"crm-table__row" + (selected.has(c.id) ? " is-selected" : "")}
                    onClick={(e) => {
                      if (e.target.closest("input, select, a, button")) return;
                      navigate(`/admin/contacts/${c.id}`);
                    }}
                  >
                    <td className="crm-table__check">
                      <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Select ${contactLabel(c)}`} />
                    </td>
                    <td data-label="Name">
                      <Link to={`/admin/contacts/${c.id}`} className="crm-table__name">
                        {contactLabel(c)}
                      </Link>
                      {c.city && <div className="crm-muted">{c.city}</div>}
                    </td>
                    <td data-label="Contact">
                      {c.phone && (
                        <div>
                          <a href={`tel:${c.phone}`} className="crm-table__phone">
                            {formatPhone(c.phone)}
                          </a>
                        </div>
                      )}
                      {c.email && <div className="crm-muted">{c.email}</div>}
                    </td>
                    <td data-label="Stage">
                      <select
                        className={`crm-stage-select crm-stage--${c.isProspect ? c.stage : "none"}`}
                        value={c.isProspect ? c.stage : ""}
                        onChange={(e) => changeStage(c, e.target.value)}
                        aria-label={`Stage for ${contactLabel(c)}`}
                      >
                        {!c.isProspect && <option value="">Subscriber</option>}
                        {STAGES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Source" className="crm-muted">
                      {SOURCE_LABEL[c.source]}
                    </td>
                    <td data-label="Tags">
                      <div className="crm-tags">
                        {c.tags.map((t) => (
                          <button key={t} type="button" className="crm-tag crm-tag--btn" onClick={() => setFilter("tag", t)} title={`Show everyone tagged ${t}`}>
                            {t}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td data-label="Assigned">{c.assignedTo?.name || <span className="crm-muted">—</span>}</td>
                    <td data-label="Last activity" className="crm-muted crm-nowrap">
                      {timeAgo(c.lastActivityAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="crm-pager">
              <button className="admin-btn admin-btn--ghost admin-btn--sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                ← Previous
              </button>
              <span className="crm-muted">
                Page {page} of {totalPages}
              </span>
              <button className="admin-btn admin-btn--ghost admin-btn--sm" disabled={page >= totalPages} onClick={() => goToPage(page + 1)}>
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function BulkBar({ count, staff, tags, busy, canDelete, onAction, onClear }) {
  const [tag, setTag] = useState("");
  const staffName = (id) => staff.find((s) => s.id === id)?.name;

  return (
    <div className="crm-bulk" role="region" aria-label="Bulk actions">
      <strong>{count} selected</strong>
      <select
        disabled={busy}
        value=""
        onChange={(e) => e.target.value && onAction("stage", e.target.value, `Moved to ${STAGE_LABEL[e.target.value]}`)}
        aria-label="Move selected to stage"
      >
        <option value="">Move to stage…</option>
        {STAGES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      <select
        disabled={busy}
        value=""
        onChange={(e) => {
          const v = e.target.value;
          if (!v) return;
          const id = v === "none" ? null : Number(v);
          onAction("assign", id, id ? `Assigned to ${staffName(id)}` : "Unassigned");
        }}
        aria-label="Assign selected"
      >
        <option value="">Assign to…</option>
        {staff.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
        <option value="none">Nobody (unassign)</option>
      </select>
      <form
        className="crm-bulk__tag"
        onSubmit={(e) => {
          e.preventDefault();
          if (tag.trim()) onAction("addTag", tag.trim(), `Tagged “${tag.trim()}”`);
          setTag("");
        }}
      >
        <input list="crm-bulk-tags" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Add tag…" aria-label="Tag to add" disabled={busy} />
        <datalist id="crm-bulk-tags">
          {tags.map((t) => (
            <option key={t.tag} value={t.tag} />
          ))}
        </datalist>
        <button type="submit" className="admin-btn admin-btn--sm" disabled={busy || !tag.trim()}>
          Tag
        </button>
      </form>
      {canDelete && (
        <button className="admin-btn admin-btn--danger admin-btn--sm" disabled={busy} onClick={() => onAction("delete", null, "Deleted")}>
          Delete
        </button>
      )}
      <button className="admin-link-btn crm-bulk__clear" onClick={onClear}>
        Clear selection
      </button>
    </div>
  );
}
