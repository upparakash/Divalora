import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { siteContent } from "../lib/siteConfig.js";
import { contentImage } from "../lib/contentImage.js";
import { engagementApi } from "../lib/accountApi.js";
import { submitLead } from "../lib/api.js";
import { hasConsent, trackEvent } from "../lib/analytics.js";
import { useShop } from "../shop/ShopContext.js";
import ScratchCard from "./scratch/ScratchCard.jsx";
import "./WelcomePopup.css";

const SEEN_KEY = "divelora_popup_seen";
// Never interrupt someone who is paying or reading the small print.
const QUIET = [/^\/checkout/, /^\/bag/, /^\/policies\//, /^\/account\/orders/];

function seenRecently(days) {
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return true;
    const at = Number(localStorage.getItem(SEEN_KEY));
    return at > 0 && Date.now() - at < days * 86400000;
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, "1");
    // Remembering it for days needs the visitor's OK for functional storage.
    if (hasConsent("functional")) localStorage.setItem(SEEN_KEY, String(Date.now()));
  } catch {
    // storage blocked: it may show again next visit
  }
}

// Welcome pop-up shown a few seconds after a signed-in visit starts:
// a curtain-style opening reveal, an editorial image and either the
// shopper's scratch card or a newsletter sign-up. Admin → Website → Pop-up.
export default function WelcomePopup() {
  const content = siteContent("popup");
  const location = useLocation();
  const shop = useShop();
  const [card, setCard] = useState(undefined);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const dialogRef = useRef(null);
  const lastFocus = useRef(null);
  const quiet = QUIET.some((re) => re.test(location.pathname));

  const enabled = content?.enabled && !seenRecently(content.showAgainDays ?? 7);

  // Fetch the scratch card (if a campaign is running) before showing.
  useEffect(() => {
    if (!enabled || content.mode !== "scratch") return;
    let live = true;
    engagementApi
      .scratchCard()
      .then((c) => live && setCard(c && !c.used ? c : null))
      .catch(() => live && setCard(null));
    return () => {
      live = false;
    };
  }, [enabled, content?.mode]);

  const ready = enabled && (content.mode !== "scratch" || card !== undefined);

  useEffect(() => {
    if (!ready || open || quiet) return;
    const t = setTimeout(() => {
      lastFocus.current = document.activeElement;
      setOpen(true);
      markSeen();
      trackEvent("view_promotion", { promotion_name: card ? "scratch_card" : content.mode });
    }, (content.delaySeconds ?? 3) * 1000);
    return () => clearTimeout(t);
  }, [ready, open, quiet, content, card]);

  function close() {
    setClosing(true);
    setTimeout(() => {
      setOpen(false);
      setClosing(false);
      lastFocus.current?.focus?.();
    }, 420);
  }

  // Focus the dialog, trap Tab inside it and close on Escape.
  useEffect(() => {
    if (!open) return;
    const node = dialogRef.current;
    node?.querySelector("[data-autofocus]")?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") close();
      if (e.key !== "Tab" || !node) return;
      const items = [...node.querySelectorAll("button, a[href], input, [tabindex]:not([tabindex='-1'])")].filter((el) => !el.disabled);
      if (!items.length) return;
      const first = items[0];
      const lastItem = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        lastItem.focus();
      } else if (!e.shiftKey && document.activeElement === lastItem) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.classList.add("welcome-open");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("welcome-open");
    };
  }, [open]);

  if (!open) return null;
  const showCard = content.mode === "scratch" && card;
  const art = contentImage(content.image);

  return (
    <div className={`welcome${closing ? " is-closing" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="welcome__dialog" role="dialog" aria-modal="true" aria-labelledby="welcome-title" ref={dialogRef}>
        <div className="welcome__art">
          {art.src && <img src={art.src} srcSet={art.srcSet} sizes="440px" alt="" />}
          <span className="welcome__mark">DIVELORA</span>
        </div>
        <div className="welcome__body">
          <button type="button" className="welcome__close" onClick={close} aria-label="Close" data-autofocus>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="1.3" fill="none" />
            </svg>
          </button>
          <h2 id="welcome-title" className="welcome__title">
            {content.title}
          </h2>
          {content.body && <p className="welcome__text">{content.body}</p>}
          {showCard ? (
            <ScratchCard card={card} onChange={setCard} />
          ) : content.mode === "newsletter" ? (
            <Newsletter email={shop.customer?.email} />
          ) : null}
          {content.ctaLabel && content.ctaLink && (
            <Link className="welcome__cta" to={content.ctaLink} onClick={close}>
              {content.ctaLabel}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function Newsletter({ email: initial }) {
  const [email, setEmail] = useState(initial || "");
  const [state, setState] = useState("idle");
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setState("sending");
    setError(null);
    try {
      await submitLead({ type: "newsletter", email, name: "", website: "" });
      setState("sent");
      trackEvent("sign_up", { method: "newsletter_popup" });
    } catch (err) {
      setError(err.message);
      setState("idle");
    }
  }

  if (state === "sent") return <p className="welcome__thanks">Thank you — you're on the list for new arrivals and private previews.</p>;
  return (
    <form className="welcome__form" onSubmit={submit}>
      <label className="sr-only" htmlFor="welcome-email">
        Email
      </label>
      <input id="welcome-email" type="email" required autoComplete="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button type="submit" disabled={state === "sending"}>
        {state === "sending" ? "…" : "Subscribe"}
      </button>
      {error && (
        <p className="welcome__error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
