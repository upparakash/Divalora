import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { analyticsAvailable } from "../../lib/analytics.js";
import "./PreferenceCenter.css";

const MOBILE_QUERY = "(max-width: 720px)";

function useIsMobile() {
  const [mobile, setMobile] = useState(() => typeof window !== "undefined" && window.matchMedia?.(MOBILE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(MOBILE_QUERY);
    if (!mq) return undefined;
    const update = () => setMobile(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return Boolean(mobile);
}

// Each category: `toggle` is "always" (always active), "on" (visitor choice),
// "unused" (shown off and disabled), or null (no toggle).
function categories() {
  const ga = analyticsAvailable();
  return [
    {
      key: "privacy",
      title: "Your privacy",
      toggle: null,
      body: (
        <>
          <p>
            When you visit our website, it may store or read information in your browser, mostly in the form of cookies and local storage. Some of it
            is needed for the site to work; the rest helps us remember your preferences or understand how the site is used.
          </p>
          <p>
            Choose which categories you allow below. Strictly necessary storage cannot be switched off. You can change your choice at any time from
            “Cookie preferences” at the bottom of every page. Read more in our <Link to="/policies/privacy#cookies">Privacy &amp; Cookie Policy</Link>.
          </p>
        </>
      ),
    },
    {
      key: "necessary",
      title: "Strictly necessary",
      toggle: "always",
      body: (
        <>
          <p>These are required for the website to work and cannot be switched off. They do not identify you for marketing.</p>
          <ul>
            <li>Your sign-in session, so you stay signed in to your DIVELORA account</li>
            <li>The contents of your bag and checkout progress</li>
            <li>Security, such as protection against fraudulent requests and abuse</li>
            <li>Remembering the cookie choice you make here</li>
          </ul>
        </>
      ),
    },
    {
      key: "analytics",
      title: "Analytics / Performance",
      toggle: "on",
      body: (
        <>
          <p>
            These help us understand how visitors use the site — for example which pages are visited and how long they take to load — so we can
            improve it. We use Google Analytics 4 with IP anonymisation; advertising features are switched off.
          </p>
          {!ga && <p className="prefs__note">Analytics are not running on this site at present. Your choice will apply if we enable them.</p>}
        </>
      ),
    },
    {
      key: "functional",
      title: "Functional",
      toggle: "on",
      body: (
        <>
          <p>These remember choices you make, for a more personal experience. If you switch them off, these features simply won’t remember you:</p>
          <ul>
            <li>Whether the Lora shopping assistant chat panel is open or closed</li>
            <li>Pieces you have recently viewed</li>
            <li>Pop-ups and notices you have already dismissed</li>
          </ul>
        </>
      ),
    },
    {
      key: "marketing",
      title: "Marketing / Targeting",
      toggle: "unused",
      body: (
        <p>
          These would be used to show you relevant advertising on other websites. DIVELORA does not use any marketing or targeting cookies at present.
          If that changes, we will ask for your permission first.
        </p>
      ),
    },
  ];
}

function Toggle({ id, labelId, state, checked, onChange }) {
  if (state === "always") return <span className="prefs__always">Always active</span>;
  const disabled = state === "unused";
  return (
    <span className="prefs__toggle-wrap">
      {disabled && <span className="prefs__always prefs__always--muted">Not used at present</span>}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={disabled ? false : checked}
        aria-labelledby={labelId}
        disabled={disabled}
        className={`prefs__switch${checked && !disabled ? " is-on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="prefs__knob" aria-hidden="true" />
      </button>
    </span>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Cookie preference centre: modal dialog (full-screen accordion on mobile).
export default function PreferenceCenter({ initial, onSave, onClose }) {
  const uid = useId();
  const mobile = useIsMobile();
  const dialog = useRef(null);
  const [active, setActive] = useState("privacy");
  const [openKey, setOpenKey] = useState(null);
  const [choice, setChoice] = useState(() => ({ analytics: Boolean(initial?.analytics), functional: Boolean(initial?.functional) }));
  const cats = categories();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  // Focus management, Escape, focus trap and scroll lock.
  useEffect(() => {
    const previous = document.activeElement;
    const node = dialog.current;
    node?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !node) return;
      const items = [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (previous && typeof previous.focus === "function" && document.contains(previous)) previous.focus();
    };
  }, []);

  const set = (key) => (value) => setChoice((c) => ({ ...c, [key]: value }));
  const titleId = `${uid}-title`;

  function tabKeys(e, index) {
    let next = null;
    if (e.key === "ArrowDown") next = (index + 1) % cats.length;
    else if (e.key === "ArrowUp") next = (index - 1 + cats.length) % cats.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = cats.length - 1;
    if (next === null) return;
    e.preventDefault();
    setActive(cats[next].key);
    document.getElementById(`${uid}-tab-${cats[next].key}`)?.focus();
  }

  const current = cats.find((c) => c.key === active) || cats[0];

  return (
    <div className="prefs" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialog} className="prefs__dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <header className="prefs__head">
          <span className="prefs__brand">DIVELORA</span>
          <h2 id={titleId} className="prefs__title">
            Privacy Preference Centre
          </h2>
          <button type="button" className="prefs__close" aria-label="Close cookie preferences" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="1.4" fill="none" />
            </svg>
          </button>
        </header>

        {mobile ? (
          <div className="prefs__accordion">
            {cats.map((c) => {
              const open = openKey === c.key;
              const labelId = `${uid}-lbl-${c.key}`;
              return (
                <section key={c.key} className={`prefs__acc${open ? " is-open" : ""}`}>
                  <div className="prefs__acc-row">
                    <button
                      type="button"
                      className="prefs__acc-btn"
                      aria-expanded={open}
                      aria-controls={`${uid}-acc-${c.key}`}
                      onClick={() => setOpenKey(open ? null : c.key)}
                    >
                      <span className="prefs__acc-sign" aria-hidden="true">{open ? "−" : "+"}</span>
                      <span id={labelId}>{c.title}</span>
                    </button>
                    {c.toggle && <Toggle id={`${uid}-sw-${c.key}`} labelId={labelId} state={c.toggle} checked={Boolean(choice[c.key])} onChange={set(c.key)} />}
                  </div>
                  <div id={`${uid}-acc-${c.key}`} className="prefs__acc-panel" hidden={!open}>
                    {c.body}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="prefs__main">
            <div className="prefs__tabs" role="tablist" aria-orientation="vertical" aria-label="Cookie categories">
              {cats.map((c, i) => (
                <button
                  key={c.key}
                  id={`${uid}-tab-${c.key}`}
                  type="button"
                  role="tab"
                  aria-selected={active === c.key}
                  aria-controls={`${uid}-panel`}
                  tabIndex={active === c.key ? 0 : -1}
                  className={`prefs__tab${active === c.key ? " is-active" : ""}`}
                  onClick={() => setActive(c.key)}
                  onKeyDown={(e) => tabKeys(e, i)}
                >
                  {c.title}
                </button>
              ))}
            </div>
            <div id={`${uid}-panel`} className="prefs__panel" role="tabpanel" aria-labelledby={`${uid}-tab-${current.key}`} key={current.key}>
              <div className="prefs__panel-head">
                <h3 id={`${uid}-lbl-${current.key}`}>{current.title}</h3>
                {current.toggle && (
                  <Toggle
                    id={`${uid}-sw-${current.key}`}
                    labelId={`${uid}-lbl-${current.key}`}
                    state={current.toggle}
                    checked={Boolean(choice[current.key])}
                    onChange={set(current.key)}
                  />
                )}
              </div>
              <div className="prefs__panel-body">{current.body}</div>
            </div>
          </div>
        )}

        <footer className="prefs__foot">
          <button type="button" className="btn-outline prefs__btn" onClick={() => onSave({ analytics: false, functional: false })}>
            Reject All
          </button>
          <button type="button" className="btn-outline prefs__btn" onClick={() => onSave(choice)}>
            Confirm My Choices
          </button>
          <button type="button" className="btn-gold prefs__btn" onClick={() => onSave({ analytics: true, functional: true })}>
            Allow All
          </button>
        </footer>
      </div>
    </div>
  );
}
