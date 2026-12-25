import { useState } from "react";
import { Link } from "react-router-dom";
import Logo from "./Logo.jsx";
import MarketSelector from "./MarketSelector.jsx";
import { submitLead } from "../lib/api.js";
import { siteSettings } from "../lib/siteConfig.js";
import { trackEvent } from "../lib/analytics.js";
import "./Footer.css";

const COLUMNS = [
  {
    title: "Client Services",
    links: [
      { label: "Contact Us", to: "/contact" },
      { label: "Shipping & Delivery", to: "/policies/shipping" },
      { label: "Returns & Exchanges", to: "/policies/returns" },
      { label: "Care Guide", to: "/policies/care" },
      { label: "FAQ", to: "/faq" },
    ],
  },
  {
    title: "The Maison",
    links: [
      { label: "Our Story", to: "/about" },
      { label: "New Arrivals", to: "/handbags?new=true" },
      { label: "All Handbags", to: "/handbags" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Terms & Conditions", to: "/policies/terms" },
      { label: "Privacy Policy", to: "/policies/privacy" },
      { label: "Cookie preferences", action: "cookies" },
    ],
  },
];

const SOCIALS = [
  { key: "instagramUrl", label: "Instagram", path: "M12 7.4A4.6 4.6 0 1 0 16.6 12 4.6 4.6 0 0 0 12 7.4zm0 7.6a3 3 0 1 1 3-3 3 3 0 0 1-3 3zm5.9-7.8a1.1 1.1 0 1 1-1.1-1.1 1.1 1.1 0 0 1 1.1 1.1zM21 8.1a5.3 5.3 0 0 0-1.4-3.7A5.3 5.3 0 0 0 15.9 3C14.4 3 9.6 3 8.1 3a5.3 5.3 0 0 0-3.7 1.4A5.3 5.3 0 0 0 3 8.1c-.1 1.5-.1 6.3 0 7.8a5.3 5.3 0 0 0 1.4 3.7A5.3 5.3 0 0 0 8.1 21c1.5.1 6.3.1 7.8 0a5.3 5.3 0 0 0 3.7-1.4 5.3 5.3 0 0 0 1.4-3.7c.1-1.5.1-6.3 0-7.8zm-2 9.4a3 3 0 0 1-1.7 1.7c-1.2.5-4 .4-5.3.4s-4.1.1-5.3-.4a3 3 0 0 1-1.7-1.7c-.5-1.2-.4-4-.4-5.3s-.1-4.1.4-5.3a3 3 0 0 1 1.7-1.7c1.2-.5 4-.4 5.3-.4s4.1-.1 5.3.4a3 3 0 0 1 1.7 1.7c.5 1.2.4 4 .4 5.3s.1 4.1-.4 5.3z" },
  { key: "facebookUrl", label: "Facebook", path: "M14 8.5V6.8c0-.8.2-1.3 1.4-1.3H17V2.6a20 20 0 0 0-2.4-.1c-2.4 0-4 1.4-4 4.1v1.9H8v3.2h2.6V21H14v-9.3h2.6l.4-3.2z" },
  { key: "pinterestUrl", label: "Pinterest", path: "M12.3 2C6.8 2 4 5.9 4 9.2c0 2 .8 3.7 2.4 4.4.3.1.5 0 .6-.3l.2-.9c.1-.3 0-.4-.2-.7a3.5 3.5 0 0 1-.8-2.4 5.8 5.8 0 0 1 6-5.8c3.3 0 5.1 2 5.1 4.7 0 3.5-1.6 6.5-3.9 6.5a1.9 1.9 0 0 1-2-2.4c.4-1.6 1.1-3.2 1.1-4.4a1.6 1.6 0 0 0-1.6-1.8c-1.3 0-2.3 1.3-2.3 3.1a4.6 4.6 0 0 0 .4 1.9l-1.5 6.4a13 13 0 0 0 0 4.5h.2a12 12 0 0 0 2-3.8l.8-3a3.2 3.2 0 0 0 2.7 1.4c3.6 0 6-3.2 6-7.6C20 5.2 17 2 12.3 2z" },
  { key: "youtubeUrl", label: "YouTube", path: "M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8A26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3z" },
];

export default function Footer() {
  const [email, setEmail] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const settings = siteSettings();
  const socials = SOCIALS.filter((sc) => settings[sc.key]);
  const [state, setState] = useState("idle"); // idle | sending | sent | error
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email || state === "sending") return;
    setState("sending");
    setError(null);
    try {
      await submitLead({ type: "newsletter", email, website: honeypot });
      setState("sent");
      setEmail("");
      trackEvent("sign_up", { method: "newsletter" });
    } catch (err) {
      setError(err.message);
      setState("error");
    }
  }

  return (
    <footer className="footer">
      <div className="container footer__top">
        <div className="footer__newsletter">
          <h3>Join the House of DIVELORA</h3>
          <p>Be the first to know about new collections, private events and the DIVELORA world.</p>
          <form className="footer__form" onSubmit={handleSubmit}>
            <label htmlFor="footer-email" className="sr-only">
              Email address
            </label>
            <input
              id="footer-email"
              type="email"
              required
              autoComplete="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              type="text"
              name="website"
              className="hp-field"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
            <button type="submit" className="btn-outline" disabled={state === "sending"}>
              {state === "sending" ? "Sending…" : "Subscribe"}
            </button>
          </form>
          <p className="footer__thanks" role="status">
            {state === "sent" && "Thank you — welcome to DIVELORA."}
            {state === "error" && error}
          </p>
        </div>

        <div className="footer__columns">
          {COLUMNS.map((col) => (
            <div key={col.title} className="footer__col">
              <h4>{col.title}</h4>
              <ul>
                {col.links.map((link) => (
                  <li key={link.label}>
                    {link.action === "cookies" ? (
                      <button type="button" className="footer__link-btn" onClick={() => window.dispatchEvent(new CustomEvent("cookies:open"))}>
                        {link.label}
                      </button>
                    ) : (
                      <Link to={link.to}>{link.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="footer__divider container" />

      <div className="container footer__bottom">
        <Logo variant="compact" tone="dark" />
        <p className="footer__copy">&copy; {new Date().getFullYear()} DIVELORA. All rights reserved.</p>
        <MarketSelector variant="footer" />
        {socials.length > 0 && (
          <div className="footer__social">
            {socials.map((sc) => (
              <a key={sc.key} href={settings[sc.key]} target="_blank" rel="noreferrer" aria-label={`DIVELORA on ${sc.label}`}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d={sc.path} fill="currentColor" />
                </svg>
              </a>
            ))}
          </div>
        )}
      </div>
    </footer>
  );
}
