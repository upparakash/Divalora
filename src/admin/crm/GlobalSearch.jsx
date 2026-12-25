import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listContacts } from "../../lib/adminApi.js";
import { STAGE_LABEL, contactLabel, formatPhone } from "./shared.js";

// Header search: type a name, phone or email and jump straight to the
// contact. "/" focuses it from anywhere; arrows + Enter to pick.
export default function GlobalSearch() {
  const navigate = useNavigate();
  const listId = useId();
  const inputRef = useRef(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    function onKey(e) {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      if (e.key === "/" && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      listContacts({ q: term, view: "", limit: 6 })
        .then((d) => {
          if (cancelled) return;
          setResults(d.items);
          setActive(0);
        })
        .catch(() => !cancelled && setResults([]))
        .finally(() => !cancelled && setLoading(false));
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q]);

  function go(contact) {
    setQ("");
    setResults([]);
    setOpen(false);
    inputRef.current?.blur();
    navigate(`/admin/contacts/${contact.id}`);
  }

  function seeAll() {
    const term = q.trim();
    setOpen(false);
    navigate(`/admin/contacts?view=&q=${encodeURIComponent(term)}`);
  }

  function handleKey(e) {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[active]) go(results[active]);
      else if (q.trim()) seeAll();
    }
  }

  const showPanel = open && q.trim().length >= 2;

  return (
    <div className="admin-search" role="search">
      <svg viewBox="0 0 24 24" className="admin-search__icon" aria-hidden="true">
        <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
        <line x1="21" y1="21" x2="16.2" y2="16.2" stroke="currentColor" strokeWidth="2" />
      </svg>
      <input
        ref={inputRef}
        type="search"
        value={q}
        placeholder="Search customers by name, phone or email…"
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={handleKey}
        role="combobox"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label="Search customers"
      />
      <kbd className="admin-search__kbd" aria-hidden="true">/</kbd>
      {showPanel && (
        <ul className="admin-search__panel" id={listId} role="listbox">
          {loading && results.length === 0 && <li className="admin-search__empty">Searching…</li>}
          {!loading && results.length === 0 && <li className="admin-search__empty">No customers match “{q.trim()}”.</li>}
          {results.map((c, i) => (
            <li
              key={c.id}
              role="option"
              aria-selected={i === active}
              className={"admin-search__item" + (i === active ? " is-active" : "")}
              onMouseDown={(e) => {
                e.preventDefault();
                go(c);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span className="crm-avatar crm-avatar--sm" aria-hidden="true">
                {contactLabel(c).charAt(0).toUpperCase()}
              </span>
              <span className="admin-search__text">
                <strong>{contactLabel(c)}</strong>
                <span className="crm-muted">{[formatPhone(c.phone), c.email].filter(Boolean).join(" · ")}</span>
              </span>
              {c.isProspect && <span className={`crm-stage crm-stage--${c.stage}`}>{STAGE_LABEL[c.stage]}</span>}
            </li>
          ))}
          {results.length > 0 && (
            <li
              role="option"
              aria-selected={active === results.length}
              className={"admin-search__item admin-search__all" + (active === results.length ? " is-active" : "")}
              onMouseDown={(e) => {
                e.preventDefault();
                seeAll();
              }}
              onMouseEnter={() => setActive(results.length)}
            >
              See all results →
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
