import { useEffect, useState } from "react";
import SmartLink from "./SmartLink.jsx";
import { siteContent } from "../lib/siteConfig.js";
import "./AnnouncementBar.css";

const HEIGHT = "36px";
const DISMISS_KEY = "divelora_announcement_dismissed";

// Thin message strip above the header (Admin → Website → Announcement bar).
// Dismissing hides that exact message for the visitor until it changes.
export default function AnnouncementBar() {
  const a = siteContent("announcement");
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === a?.text;
    } catch {
      return false;
    }
  });
  const show = a?.enabled && a.text && !dismissed;

  // The header and page offsets read --announce-h.
  useEffect(() => {
    document.documentElement.style.setProperty("--announce-h", show ? HEIGHT : "0px");
    return () => document.documentElement.style.setProperty("--announce-h", "0px");
  }, [show]);

  if (!show) return null;

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, a.text);
    } catch {
      // ignore
    }
    setDismissed(true);
  }

  return (
    <div className="announce" role="region" aria-label="Announcement">
      <p>
        {a.text}
        {a.link && (
          <>
            {" "}
            <SmartLink to={a.link} className="announce__link">
              {a.linkLabel || "Learn more"}
            </SmartLink>
          </>
        )}
      </p>
      <button type="button" className="announce__close" onClick={dismiss} aria-label="Dismiss announcement">
        ×
      </button>
    </div>
  );
}
