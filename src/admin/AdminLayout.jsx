import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { getCrmBadges, listStaff } from "../lib/adminApi.js";
import GlobalSearch from "./crm/GlobalSearch.jsx";
import ContactFormModal from "./crm/ContactFormModal.jsx";
import { canManageCatalog, ROLE_LABEL } from "./crm/shared.js";
import "./admin.css";
import { money } from "./orders/orderLabels.js";

const ICONS = {
  dashboard: "M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z",
  contacts: "M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.7 0-6 1.3-6 3.5V19h6v-2.5c0-1 .4-1.9 1.1-2.7A9 9 0 0 0 8 13zm8 0c-3 0-7 1.5-7 4v2h14v-2c0-2.5-4-4-7-4z",
  orders: "M3 4h18v4H3zm1 6h16v10H4zm5 3v2h6v-2z",
  pipeline: "M3 4h5v16H3zm7 0h5v10h-5zm7 0h4v6h-4z",
  tasks: "M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z",
  products: "M7 7V6a5 5 0 0 1 10 0v1h3l-1 14H5L4 7zm2 0h6V6a3 3 0 0 0-6 0z",
  banners: "M21 5v14H3V5zm-2 2H5v8l4-4 3 3 2-2 5 5z",
  settings: "M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-1.7-1L15 3.5h-4L10.7 6a7 7 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 1.7 1l.3 2.5h4l.3-2.5a7 7 0 0 0 1.7-1l2.4 1 2-3.4zM13 15.5A3.5 3.5 0 1 1 13 8.5a3.5 3.5 0 0 1 0 7z",
  templates: "M4 4h16v12H7l-3 3zm3 4v2h10V8zm0 4v2h7v-2z",
  website: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 6h-2.9a15.6 15.6 0 0 0-1.4-3.6A8 8 0 0 1 18.9 8zM12 4c.8 1.2 1.5 2.5 1.9 4h-3.8c.4-1.5 1.1-2.8 1.9-4zM4.3 14a8.2 8.2 0 0 1 0-4h3.4a16.5 16.5 0 0 0 0 4zm.8 2h2.9c.3 1.3.8 2.5 1.4 3.6A8 8 0 0 1 5.1 16zM8 8H5.1a8 8 0 0 1 4.3-3.6C8.8 5.5 8.3 6.7 8 8zm4 12c-.8-1.2-1.5-2.5-1.9-4h3.8c-.4 1.5-1.1 2.8-1.9 4zm2.3-6H9.7a14.7 14.7 0 0 1 0-4h4.6a14.7 14.7 0 0 1 0 4zm.3 5.6c.6-1.1 1.1-2.3 1.4-3.6h2.9a8 8 0 0 1-4.3 3.6zm1.7-5.6a16.5 16.5 0 0 0 0-4h3.4a8.2 8.2 0 0 1 0 4z",
  map: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 0 1 7.7 6H17l-2-2h-3l-1 3 2 2v2l-2 3v2.9A8 8 0 0 1 4 12c0-.7.1-1.4.3-2L8 13v-2l2-2V6l-1-1.5A8 8 0 0 1 12 4z",
  offers: "M21.4 11.6 12.4 2.6A2 2 0 0 0 11 2H4a2 2 0 0 0-2 2v7c0 .6.2 1.1.6 1.4l9 9a2 2 0 0 0 2.8 0l7-7a2 2 0 0 0 0-2.8zM6.5 8A1.5 1.5 0 1 1 8 6.5 1.5 1.5 0 0 1 6.5 8z",
  reviews: "M12 17.3 18.2 21l-1.6-7L22 9.2l-7.2-.6L12 2 9.2 8.6 2 9.2 7.5 14l-1.7 7z",
  markets: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 0 1 7.7 6H17l-2-2h-3l-1 3 2 2v2l-2 3v2.9A8 8 0 0 1 4 12c0-.7.1-1.4.3-2L8 13v-2l2-2V6l-1-1.5A8 8 0 0 1 12 4z",
  team: "M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm0 2c-3 0-8 1.5-8 4.5V21h16v-2.5c0-3-5-4.5-8-4.5z",
};

function Icon({ name }) {
  return (
    <svg className="admin-side__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} fill="currentColor" />
    </svg>
  );
}

const BADGE_POLL_MS = 30 * 1000;

export default function AdminLayout({ children, user, onLogout }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [badges, setBadges] = useState({ myDue: 0, newUnassigned: 0, toShip: 0, returnsOpen: 0 });
  const [menuOpen, setMenuOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [staff, setStaff] = useState([]);
  const [toasts, setToasts] = useState([]);
  const lastLeadId = useRef(null);
  const lastOrderId = useRef(null);

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const refreshBadges = useCallback(() => {
    getCrmBadges()
      .then((b) => {
        setBadges(b);
        const latest = b.latestLead;
        // First load just remembers where we are; later polls announce anything newer.
        if (lastLeadId.current !== null && latest && latest.id > lastLeadId.current) {
          setToasts((t) => [...t.slice(-2), latest]);
          setTimeout(() => dismissToast(latest.id), 12000);
        }
        if (latest) lastLeadId.current = Math.max(lastLeadId.current ?? 0, latest.id);
        else if (lastLeadId.current === null) lastLeadId.current = 0;
        // Same for orders.
        const order = b.latestOrder;
        if (lastOrderId.current !== null && order && order.id > lastOrderId.current) {
          const toast = { id: `o${order.id}`, kind: "order", ...order };
          setToasts((t) => [...t.slice(-2), toast]);
          setTimeout(() => dismissToast(toast.id), 15000);
        }
        if (order) lastOrderId.current = Math.max(lastOrderId.current ?? 0, order.id);
        else if (lastOrderId.current === null) lastOrderId.current = 0;
      })
      .catch(() => {});
  }, [dismissToast]);

  useEffect(() => {
    refreshBadges();
    const timer = setInterval(() => document.visibilityState === "visible" && refreshBadges(), BADGE_POLL_MS);
    window.addEventListener("crm:changed", refreshBadges);
    return () => {
      clearInterval(timer);
      window.removeEventListener("crm:changed", refreshBadges);
    };
  }, [refreshBadges]);

  // Close the mobile menu on navigation.
  useEffect(() => setMenuOpen(false), [location.pathname]);

  // "Add contact" can be requested from anywhere (dashboard quick action,
  // header button, or the N keyboard shortcut).
  useEffect(() => {
    function openAdd() {
      if (!staff.length) listStaff({ active: "true" }).then(setStaff).catch(() => {});
      setAdding(true);
    }
    function onKey(e) {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "n") {
        e.preventDefault();
        openAdd();
      }
    }
    window.addEventListener("crm:add-contact", openAdd);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("crm:add-contact", openAdd);
      window.removeEventListener("keydown", onKey);
    };
  }, [staff.length]);

  const link = (to, icon, label, { end, badge, badgeTone } = {}) => (
    <NavLink to={to} end={end} className={({ isActive }) => "admin-side__link" + (isActive ? " is-active" : "")}>
      <Icon name={icon} />
      <span>{label}</span>
      {badge > 0 && (
        <span className={"admin-side__badge" + (badgeTone ? ` admin-side__badge--${badgeTone}` : "")} aria-label={`${badge} pending`}>
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </NavLink>
  );

  return (
    <div className={"admin admin--shell" + (menuOpen ? " is-menu-open" : "")}>
      <title>DIVELORA Admin</title>
      <meta name="robots" content="noindex" />
      <aside className="admin-side" aria-label="Admin navigation">
        <Link to="/admin" className="admin-side__brand">
          DIVELORA <span>Admin</span>
        </Link>

        <nav className="admin-side__nav">
          <span className="admin-side__group">CRM</span>
          {link("/admin", "dashboard", "Dashboard", { end: true })}
          {link("/admin/orders", "orders", "Orders", { badge: badges.toShip + badges.returnsOpen, badgeTone: "warn" })}
          {link("/admin/contacts", "contacts", "Contacts", { badge: badges.newUnassigned, badgeTone: "info" })}
          {link("/admin/pipeline", "pipeline", "Pipeline")}
          {link("/admin/tasks", "tasks", "Follow-ups", { badge: badges.myDue, badgeTone: "warn" })}
          {link("/admin/map", "map", "World map")}

          {canManageCatalog(user) && (
            <>
              <span className="admin-side__group">Store</span>
              {link("/admin/products", "products", "Products")}
              {link("/admin/offers", "offers", "Offers")}
              {link("/admin/reviews", "reviews", "Reviews", { badge: badges.reviewsPending, badgeTone: "info" })}
              <span className="admin-side__group">Website</span>
              {link("/admin/website", "website", "Pages & content")}
              {link("/admin/banners", "banners", "Banners")}
            </>
          )}

          {canManageCatalog(user) && (
            <>
              <span className="admin-side__group">Settings</span>
              {link("/admin/settings", "settings", "Store settings")}
              {link("/admin/markets", "markets", "Markets & shipping")}
              {link("/admin/templates", "templates", "WhatsApp templates")}
              {user.role === "owner" && link("/admin/team", "team", "Team")}
            </>
          )}
        </nav>

        <div className="admin-side__foot">
          <Link to="/admin/account" className="admin-side__user">
            <span className="crm-avatar" aria-hidden="true">
              {user.name.charAt(0).toUpperCase()}
            </span>
            <span>
              <strong>{user.name}</strong>
              <small>{ROLE_LABEL[user.role]} · My account</small>
            </span>
          </Link>
          <div className="admin-side__foot-links">
            <a href="/" target="_blank" rel="noreferrer">
              View store ↗
            </a>
            <button className="admin-link-btn" onClick={onLogout}>
              Log out
            </button>
          </div>
        </div>
      </aside>

      <div className="admin-side__scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />

      <div className="admin-main">
        <div className="admin__banner">Internal tool — authorized staff only.</div>
        <header className="admin-topbar">
          <button className="admin-topbar__menu" onClick={() => setMenuOpen((v) => !v)} aria-label="Menu" aria-expanded={menuOpen}>
            <span />
            <span />
            <span />
          </button>
          <GlobalSearch />
          <button className="admin-btn admin-topbar__add" onClick={() => window.dispatchEvent(new CustomEvent("crm:add-contact"))} title="Add contact (N)">
            + Add contact
          </button>
        </header>
        <div className="admin__body">{children}</div>
      </div>

      <div className="crm-toasts" aria-live="polite">
        {toasts.map((t) =>
          t.kind === "order" ? (
            <div key={t.id} className="crm-toast crm-toast--order" role="status">
              <span className="crm-toast__dot" aria-hidden="true" />
              <div className="crm-toast__text">
                <strong>New order {t.number}</strong>
                <span>
                  {t.name} · {money(t.total, t.currency || "INR")} ·{" "}
                  {t.paymentMethod === "cod" ? "COD" : "paid online"}
                </span>
              </div>
              <Link to={`/admin/orders/${t.number}`} className="admin-btn admin-btn--sm" onClick={() => dismissToast(t.id)}>
                Open
              </Link>
              <button className="crm-toast__close" onClick={() => dismissToast(t.id)} aria-label="Dismiss">
                ×
              </button>
            </div>
          ) : (
          <div key={t.id} className="crm-toast" role="status">
            <span className="crm-toast__dot" aria-hidden="true" />
            <div className="crm-toast__text">
              <strong>{t.type === "enquiry" ? "New enquiry" : t.type === "order_request" ? "New order request" : "New message"}</strong>
              <span>
                {t.name || "A customer"}
                {t.type === "order_request"
                  ? " wants to order from their bag"
                  : t.productName
                    ? ` asked about the ${t.productName}`
                    : " sent a Contact Us message"}
              </span>
            </div>
            {t.contactId && (
              <Link
                to={`/admin/contacts/${t.contactId}`}
                className="admin-btn admin-btn--sm"
                onClick={() => dismissToast(t.id)}
              >
                Open
              </Link>
            )}
            <button className="crm-toast__close" onClick={() => dismissToast(t.id)} aria-label="Dismiss">
              ×
            </button>
          </div>
          )
        )}
      </div>

      {adding && (
        <ContactFormModal
          staff={staff}
          onClose={() => setAdding(false)}
          onSaved={(contact) => {
            refreshBadges();
            navigate(`/admin/contacts/${contact.id}`);
          }}
        />
      )}
    </div>
  );
}
