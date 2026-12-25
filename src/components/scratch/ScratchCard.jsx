import { useCallback, useEffect, useRef, useState } from "react";
import { engagementApi } from "../../lib/accountApi.js";
import { formatPrice } from "../../lib/format.js";
import "./ScratchCard.css";

const REVEAL_AT = 0.55; // share of the foil scratched away before it falls off
const BRUSH = 22;

// A foil card the shopper scratches (mouse, finger or pen) to reveal their
// private promo code. The code only leaves the server once they start
// scratching. Keyboard users get a "Reveal" button.
export default function ScratchCard({ card: initialCard, onChange, compact = false }) {
  const [card, setCard] = useState(initialCard);
  const [revealed, setRevealed] = useState(!!initialCard?.scratched);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(null);
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const drawing = useRef(false);
  const last = useRef(null);
  const request = useRef(null);
  const moves = useRef(0);

  useEffect(() => setCard(initialCard), [initialCard]);

  // Ask the server for the code (once), as soon as scratching starts.
  const fetchCode = useCallback(() => {
    if (!request.current) {
      request.current = engagementApi
        .scratch(card.id)
        .then((next) => {
          setCard(next);
          onChange?.(next);
          return next;
        })
        .catch((err) => {
          request.current = null;
          setError(err.message);
          throw err;
        });
    }
    return request.current;
  }, [card?.id, onChange]);

  const finish = useCallback(() => {
    fetchCode()
      .then(() => setRevealed(true))
      .catch(() => {});
  }, [fetchCode]);

  // Paint the foil.
  useEffect(() => {
    if (revealed) return;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const paint = () => {
      const { width, height } = wrap.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const ctx = canvas.getContext("2d");
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const g = ctx.createLinearGradient(0, 0, width, height);
      g.addColorStop(0, "#b9b2a6");
      g.addColorStop(0.35, "#ece7de");
      g.addColorStop(0.55, "#a9a196");
      g.addColorStop(0.8, "#e3ddd2");
      g.addColorStop(1, "#9d958a");
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      // Fine diagonal brushed-metal lines.
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 1;
      for (let x = -height; x < width; x += 5) {
        ctx.beginPath();
        ctx.moveTo(x, height);
        ctx.lineTo(x + height, 0);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(20,18,15,0.72)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `500 ${compact ? 11 : 12}px Jost, Helvetica, Arial, sans-serif`;
      ctx.letterSpacing = "4px";
      ctx.fillText("SCRATCH TO REVEAL", width / 2, height / 2 + (compact ? 12 : 16));
      ctx.font = `${compact ? 20 : 26}px "Bodoni Moda", Didot, serif`;
      ctx.letterSpacing = "6px";
      ctx.fillText("DIVELORA", width / 2, height / 2 - (compact ? 8 : 12));
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [revealed, compact]);

  function point(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function scratchTo(p) {
    const ctx = canvasRef.current.getContext("2d");
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = BRUSH * 2;
    ctx.beginPath();
    const from = last.current || p;
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(p.x + 0.01, p.y);
    ctx.stroke();
    last.current = p;
    if (++moves.current % 8 === 0 && cleared() >= REVEAL_AT) {
      drawing.current = false;
      finish();
    }
  }

  // Share of transparent pixels, sampled on a coarse grid.
  function cleared() {
    const canvas = canvasRef.current;
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    let clear = 0;
    let total = 0;
    const step = 4 * 12;
    for (let i = 3; i < data.length; i += step) {
      total++;
      if (data[i] < 64) clear++;
    }
    return total ? clear / total : 0;
  }

  function onPointerDown(e) {
    if (revealed) return;
    e.preventDefault();
    canvasRef.current.setPointerCapture?.(e.pointerId);
    drawing.current = true;
    last.current = null;
    fetchCode().catch(() => {});
    scratchTo(point(e));
  }

  function onPointerMove(e) {
    if (!drawing.current) return;
    scratchTo(point(e));
  }

  function onPointerUp() {
    drawing.current = false;
    last.current = null;
    if (canvasRef.current && !revealed && cleared() >= REVEAL_AT) finish();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(card.code);
    } catch {
      // Older browsers: select-and-copy fallback.
      const input = document.createElement("input");
      input.value = card.code;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }

  if (!card) return null;
  const terms = [
    card.minSubtotal ? `On bags of ${formatPrice(card.minSubtotal, card.currency || "INR")} or more` : null,
    card.firstOrderOnly ? "First order only" : null,
    card.expiresAt ? `Valid until ${new Date(card.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}` : null,
    "One use",
  ].filter(Boolean);

  return (
    <div className={`scratch${compact ? " scratch--compact" : ""}${revealed ? " is-revealed" : ""}`}>
      <div className="scratch__card" ref={wrapRef}>
        <div className="scratch__prize" aria-live="polite">
          <span className="scratch__offer">{card.offer}</span>
          {revealed && card.code ? (
            <>
              <code className="scratch__code">{card.code}</code>
              {card.used ? (
                <span className="scratch__used">Already used</span>
              ) : (
                <button type="button" className="scratch__copy" onClick={copy}>
                  {copied ? "Copied ✓" : "Copy code"}
                </button>
              )}
            </>
          ) : (
            <code className="scratch__code scratch__code--hidden" aria-hidden="true">
              DV-••••-••••
            </code>
          )}
        </div>
        {!revealed && (
          <canvas
            ref={canvasRef}
            className="scratch__foil"
            aria-label="Scratch card: drag across the card to reveal your code"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
        )}
        {revealed && <Confetti />}
      </div>
      {!revealed && (
        <button type="button" className="scratch__reveal" onClick={finish}>
          Or tap to reveal
        </button>
      )}
      {error && <p className="scratch__error" role="alert">{error}</p>}
      {revealed && card.description && <p className="scratch__desc">{card.description}</p>}
      {revealed && <p className="scratch__terms">{terms.join(" · ")}. Applied at checkout — we'll fill it in for you.</p>}
    </div>
  );
}

const COLORS = ["#0a0a0a", "#b89b6a", "#d8cbb3", "#8a6d4b", "#ffffff"];

function Confetti() {
  const [pieces] = useState(() =>
    Array.from({ length: 28 }, (_, i) => ({
      id: i,
      x: Math.random() * 100,
      dx: (Math.random() - 0.5) * 160,
      delay: Math.random() * 0.25,
      rot: Math.random() * 720 - 360,
      color: COLORS[i % COLORS.length],
    }))
  );
  return (
    <div className="scratch__confetti" aria-hidden="true">
      {pieces.map((p) => (
        <i key={p.id} style={{ left: `${p.x}%`, "--dx": `${p.dx}px`, "--rot": `${p.rot}deg`, animationDelay: `${p.delay}s`, background: p.color }} />
      ))}
    </div>
  );
}
