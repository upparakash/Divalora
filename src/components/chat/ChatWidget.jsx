import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { engagementApi, streamChat } from "../../lib/accountApi.js";
import { getProduct, productImageUrl } from "../../lib/api.js";
import { siteContent } from "../../lib/siteConfig.js";
import { storeWhatsAppUrl } from "../../lib/whatsapp.js";
import { formatPrice } from "../../lib/format.js";
import { trackEvent } from "../../lib/analytics.js";
import { getChatContext } from "../../lib/chatContext.js";
import { WhatsAppIcon } from "../WhatsAppButton.jsx";
import "./ChatWidget.css";

// "Lora", the AI style advisor: a round avatar bubble bottom-right that opens
// a full-height advisor panel from the right. Replies stream in as they're
// written; products the assistant mentions show as cards, and it can hand the
// shopper over to a person (WhatsApp / contact page).
export default function ChatWidget() {
  const content = siteContent("assistant");
  const name = content?.name || "Lora";
  const [open, setOpen] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const [messages, setMessages] = useState(null); // null until history loads
  const [available, setAvailable] = useState(true);
  const [mode, setMode] = useState("ai");
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);

  // Lift the WhatsApp button above the chat bubble.
  useEffect(() => {
    document.body.classList.add("has-chat");
    return () => document.body.classList.remove("has-chat");
  }, []);

  // A small "Need advice?" label slides out once, after a while.
  useEffect(() => {
    const show = setTimeout(() => setTeaser(true), 9000);
    const hide = setTimeout(() => setTeaser(false), 17000);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, []);

  const loadHistory = useCallback(() => {
    engagementApi
      .chatHistory()
      .then((h) => {
        setAvailable(h.available);
        setMode(h.mode || "ai");
        setMessages(h.messages.map((m) => ({ id: m.id, role: m.role, content: m.content })));
      })
      .catch(() => {
        setAvailable(false);
        setMessages([]);
      });
  }, []);

  useEffect(() => {
    if (open && messages === null) loadHistory();
    if (open) setTimeout(() => inputRef.current?.focus(), 350);
  }, [open, messages, loadHistory]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // "Ask Lora about this bag" and similar buttons open the panel with a question.
  const pendingQuestion = useRef(null);
  useEffect(() => {
    const onOpen = (e) => {
      setOpen(true);
      setTeaser(false);
      if (e.detail?.question) pendingQuestion.current = e.detail.question;
    };
    window.addEventListener("chat:open", onOpen);
    return () => window.removeEventListener("chat:open", onOpen);
  }, []);

  // Keep the latest message in view, also when bag photos load and grow the list.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const toBottom = () => {
      el.scrollTop = el.scrollHeight;
    };
    el.addEventListener("load", toBottom, true);
    return () => el.removeEventListener("load", toBottom, true);
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function send(text) {
    const message = text.trim();
    if (!message || busy) return;
    setInput("");
    trackEvent("assistant_message", { length: message.length });
    const replyId = `r${Date.now()}`;
    setMessages((m) => [...(m || []), { id: `u${Date.now()}`, role: "user", content: message }, { id: replyId, role: "assistant", content: "", pending: true }]);
    setBusy(true);
    const update = (fn) => setMessages((m) => m.map((x) => (x.id === replyId ? fn(x) : x)));
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await streamChat(
        message,
        (ev) => {
          if (ev.type === "text") update((x) => ({ ...x, content: x.content + ev.text, pending: false }));
          else if (ev.type === "replace") update((x) => ({ ...x, content: ev.text, pending: false }));
          else if (ev.type === "error") {
            if (ev.offline) setAvailable(false);
            update((x) => ({ ...x, content: x.content || ev.error, pending: false, error: true, handoff: ev.handoff }));
          }
        },
        controller.signal,
        getChatContext()
      );
    } catch (err) {
      if (err.name !== "AbortError") update((x) => ({ ...x, content: x.content || "Sorry, I couldn't connect. Please try again.", pending: false, error: true, handoff: true }));
    } finally {
      update((x) => ({ ...x, pending: false }));
      setBusy(false);
    }
  }

  useEffect(() => {
    if (open && messages !== null && !busy && pendingQuestion.current) {
      const q = pendingQuestion.current;
      pendingQuestion.current = null;
      send(q);
    }
  });

  async function clear() {
    abortRef.current?.abort();
    await engagementApi.clearChat().catch(() => {});
    setMessages([]);
  }

  if (!content?.enabled) return null;
  const empty = messages && messages.length === 0;

  return (
    <>
      <div className={`chat-fab${open ? " is-hidden" : ""}`}>
        {teaser && !open && (
          <button type="button" className="chat-fab__teaser" onClick={() => setOpen(true)}>
            Need advice? Ask {name}
          </button>
        )}
        <button
          type="button"
          className="chat-fab__button"
          onClick={() => {
            setOpen(true);
            setTeaser(false);
            trackEvent("assistant_open");
          }}
          aria-label={`Chat with ${name}, your DIVELORA style advisor`}
          aria-expanded={open}
        >
          <Avatar name={name} />
          <span className="chat-fab__dot" aria-hidden="true" />
        </button>
      </div>

      <div className={`chat-scrim${open ? " is-open" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <aside className={`chat-panel${open ? " is-open" : ""}`} role="dialog" aria-modal="false" aria-label={`Chat with ${name}`} aria-hidden={!open} inert={!open}>
        <header className="chat-panel__head">
          <Avatar name={name} />
          <div className="chat-panel__who">
            <strong>{name}</strong>
            <span>{!available ? "Advisor offline" : mode === "ai" ? "DIVELORA style advisor · AI" : "DIVELORA style concierge"}</span>
          </div>
          {messages?.length > 0 && (
            <button type="button" className="chat-panel__icon" onClick={clear} title="Start a new conversation" aria-label="Start a new conversation">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" stroke="currentColor" strokeWidth="1.3" fill="none" />
              </svg>
            </button>
          )}
          <button type="button" className="chat-panel__icon" onClick={() => setOpen(false)} aria-label="Close chat">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="1.3" fill="none" />
            </svg>
          </button>
        </header>

        <div className="chat-panel__list" ref={listRef} aria-live="polite">
          <div className="chat-msg chat-msg--assistant">
            <div className="chat-msg__bubble">{content.greeting || `Hello, I'm ${name}. How may I help you today?`}</div>
          </div>
          {!available && (
            <div className="chat-msg chat-msg--assistant">
              <div className="chat-msg__bubble">
                I'm not available at the moment, but our Client Advisors are happy to help.
                <Handoff />
              </div>
            </div>
          )}
          {messages === null && <div className="chat-typing" aria-label="Loading"><i /><i /><i /></div>}
          {messages?.map((m, i) => (
            <Message key={m.id} message={m} last={i === messages.length - 1} busy={busy} onChip={send} onNavigate={() => setOpen(false)} />
          ))}
        </div>

        {available && empty && content.suggestions?.length > 0 && (
          <div className="chat-panel__chips">
            {content.suggestions.map((s) => (
              <button key={s} type="button" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}

        <form
          className="chat-panel__form"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <label className="sr-only" htmlFor="chat-input">
            Message {name}
          </label>
          <textarea
            id="chat-input"
            ref={inputRef}
            rows={1}
            maxLength={1000}
            value={input}
            disabled={!available}
            placeholder={available ? `Write to ${name}…` : "Chat unavailable"}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
          />
          <button type="submit" disabled={!available || busy || !input.trim()} aria-label="Send">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M4 12h15M13 6l6 6-6 6" stroke="currentColor" strokeWidth="1.4" fill="none" />
            </svg>
          </button>
        </form>
        <p className="chat-panel__note">
          {mode === "ai" ? `${name} is an AI assistant and can make mistakes — please check order details in your account.` : "Answers come from our catalogue and store policies; a Client Advisor can help with anything else."} <Link to="/policies/privacy" onClick={() => setOpen(false)}>Privacy</Link>
        </p>
      </aside>
    </>
  );
}

function Avatar({ name }) {
  return (
    <span className="chat-avatar" aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

// [[product:slug]], [[product:slug:Colour]], [[handoff]], [[chips:A|B|C]]
const TOKEN = /\[\[(product:[a-z0-9-]+(?::[^\]]{1,60})?|handoff|chips:[^\]]{1,300})\]\]/gi;

function Message({ message, last, busy, onChip, onNavigate }) {
  if (message.role === "user") {
    return (
      <div className="chat-msg chat-msg--user">
        <div className="chat-msg__bubble">{message.content}</div>
      </div>
    );
  }
  if (message.pending && !message.content) {
    return (
      <div className="chat-typing" aria-label="Typing">
        <i />
        <i />
        <i />
      </div>
    );
  }
  const products = [];
  let chips = [];
  let handoff = !!message.handoff;
  const text = message.content
    .replace(TOKEN, (_, t) => {
      const kind = t.toLowerCase();
      if (kind === "handoff") handoff = true;
      else if (kind.startsWith("chips:")) chips = t.slice(6).split("|").map((c) => c.trim()).filter(Boolean).slice(0, 4);
      else {
        const [slug, colour] = [t.slice(8).split(":")[0].toLowerCase(), t.slice(8).split(":").slice(1).join(":").trim() || null];
        if (!products.some((p) => p.slug === slug && p.colour === colour)) products.push({ slug, colour });
      }
      return "";
    })
    // A token still streaming in shouldn't flash on screen.
    .replace(/\[\[[^\]]*$/, "");
  return (
    <div className={`chat-msg chat-msg--assistant${message.error ? " is-error" : ""}`}>
      {text.trim() && <div className="chat-msg__bubble"><RichText text={text.replace(/\n{3,}/g, "\n\n").trim()} /></div>}
      {products.length > 0 && (
        <div className="chat-products">
          {products.slice(0, 4).map((p) => (
            <ProductChip key={`${p.slug}:${p.colour}`} slug={p.slug} colour={p.colour} onNavigate={onNavigate} />
          ))}
        </div>
      )}
      {handoff && (
        <div className="chat-msg__bubble">
          <Handoff />
        </div>
      )}
      {last && !busy && chips.length > 0 && (
        <div className="chat-followups">
          {chips.map((c) => (
            <button key={c} type="button" onClick={() => onChip(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Paragraphs, "- " bullets and **bold** — all the formatting the assistant uses.
function RichText({ text }) {
  return text.split(/\n{2,}/).map((block, i) => {
    const lines = block.split("\n");
    if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) {
      return (
        <ul key={i}>
          {lines.map((l, j) => (
            <li key={j}>{inline(l.replace(/^\s*[-•*]\s+/, ""))}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={i}>
        {lines.map((l, j) => (
          <span key={j}>
            {j > 0 && <br />}
            {inline(l)}
          </span>
        ))}
      </p>
    );
  });
}

function inline(s) {
  return s.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part));
}

const productCache = new Map();

function ProductChip({ slug, colour, onNavigate }) {
  const [product, setProduct] = useState(() => productCache.get(slug));
  useEffect(() => {
    if (productCache.has(slug)) return;
    let live = true;
    getProduct(slug)
      .then((p) => {
        productCache.set(slug, p);
        if (live) setProduct(p);
      })
      .catch(() => {
        productCache.set(slug, null);
        if (live) setProduct(null);
      });
    return () => {
      live = false;
    };
  }, [slug]);
  if (product === null) return null;
  if (!product) return <div className="chat-product is-loading" />;
  // Show the colour Lora suggested, when it has its own photos.
  const variant = colour ? product.variants?.find((v) => v.colorway?.toLowerCase() === colour.toLowerCase()) : null;
  const index = variant?.images?.length ? Math.max(0, product.images?.indexOf(variant.images[0]) ?? 0) : 0;
  const img = productImageUrl(product, index);
  const to = `/product/${product.slug}${variant ? `?colour=${encodeURIComponent(variant.colorway)}` : ""}`;
  return (
    <Link className="chat-product" to={to} onClick={onNavigate}>
      <span className="chat-product__img">{img ? <img src={img} alt="" loading="lazy" /> : null}</span>
      <span className="chat-product__name">{product.name}</span>
      {variant && <span className="chat-product__colour">{variant.colorway}</span>}
      <span className="chat-product__price">{product.priceOnRequest ? "Price on request" : formatPrice(product.price, product.currency)}</span>
    </Link>
  );
}

function Handoff() {
  const wa = storeWhatsAppUrl("Hello DIVELORA, I was chatting with your assistant and would like to speak to a Client Advisor.");
  return (
    <span className="chat-handoff">
      {wa && (
        <a href={wa} target="_blank" rel="noreferrer" onClick={() => trackEvent("whatsapp_click", { location: "assistant" })}>
          <WhatsAppIcon size={16} /> WhatsApp a Client Advisor
        </a>
      )}
      <Link to="/contact">Contact us</Link>
    </span>
  );
}
