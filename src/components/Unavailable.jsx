import { useEffect, useState } from "react";
import "./Unavailable.css";

// Shown when the store's server can't be reached at start-up. Checks again
// every few seconds and reloads the page as soon as it answers.
export default function Unavailable() {
  const [checking, setChecking] = useState(false);

  async function check() {
    setChecking(true);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (res.ok) return window.location.reload();
    } catch {
      // still down
    }
    setChecking(false);
  }

  useEffect(() => {
    const t = setInterval(check, 5000);
    return () => clearInterval(t);
  }, []);

  return (
    <main className="unavailable">
      <p className="unavailable__mark">DIVELORA</p>
      <h1>We'll be right back</h1>
      <p>The boutique is taking a moment to load. This page will refresh by itself as soon as it's ready.</p>
      <button type="button" onClick={check} disabled={checking}>
        {checking ? "Checking…" : "Try again"}
      </button>
    </main>
  );
}
