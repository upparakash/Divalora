import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { getConsent, loadAnalytics, setConsent, trackPageView } from "../lib/analytics.js";
import PreferenceCenter from "./privacy/PreferenceCenter.jsx";
import "./CookieConsent.css";

// Cookie banner (first visit, fixed to the bottom of the screen) and the
// cookie preference centre. The preference centre can be reopened from
// anywhere with: window.dispatchEvent(new CustomEvent("cookies:open")).
export default function CookieConsent() {
  const location = useLocation();
  const [banner, setBanner] = useState(() => !getConsent());
  const [prefs, setPrefs] = useState(false);

  useEffect(() => {
    loadAnalytics();
    function reopen() {
      setPrefs(true);
    }
    // Another tab (or the privacy page) saved a choice: hide the banner.
    function changed() {
      if (getConsent()) setBanner(false);
    }
    window.addEventListener("cookies:open", reopen);
    window.addEventListener("cookies:changed", changed);
    return () => {
      window.removeEventListener("cookies:open", reopen);
      window.removeEventListener("cookies:changed", changed);
    };
  }, []);

  // One page_view per route change (the SPA never reloads the page).
  useEffect(() => {
    const t = setTimeout(() => trackPageView(location.pathname + location.search), 50);
    return () => clearTimeout(t);
  }, [location.pathname, location.search]);

  function save(choice) {
    const before = getConsent();
    const next = setConsent(choice);
    setBanner(false);
    setPrefs(false);
    if (next.analytics && !before?.analytics) trackPageView(location.pathname + location.search);
  }

  return (
    <>
      {banner && (
        <section className="cookie" role="region" aria-label="Cookie notice">
          <div className="cookie__inner">
            <p className="cookie__text">
              We use cookies and similar technologies to keep you signed in, remember your bag and keep the site secure. With your permission we also use
              them to remember your preferences and to understand how our website is used. You can change your choice at any time. See our{" "}
              <Link to="/policies/privacy">Privacy Policy</Link> and <Link to="/policies/privacy#cookies">Cookie Policy</Link>.
            </p>
            <div className="cookie__actions">
              <button type="button" className="cookie__settings" onClick={() => setPrefs(true)}>
                Cookie Settings
              </button>
              <button type="button" className="btn-outline cookie__btn" onClick={() => save({ analytics: false, functional: false })}>
                Reject All
              </button>
              <button type="button" className="btn-gold cookie__btn" onClick={() => save({ analytics: true, functional: true })}>
                Accept All Cookies
              </button>
            </div>
          </div>
        </section>
      )}
      {prefs && <PreferenceCenter initial={getConsent()} onSave={save} onClose={() => setPrefs(false)} />}
    </>
  );
}
