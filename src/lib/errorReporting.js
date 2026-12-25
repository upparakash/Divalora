// Sends uncaught browser errors to the server log (POST /api/client-errors),
// at most a handful per page view, so problems real customers hit are visible.
let sent = 0;
const seen = new Set();

function report(message, source, stack) {
  if (!message || sent >= 5 || seen.has(message)) return;
  seen.add(message);
  sent++;
  const body = JSON.stringify({ message: String(message).slice(0, 500), source, stack: stack ? String(stack).slice(0, 2000) : undefined, page: location.pathname });
  try {
    if (navigator.sendBeacon) navigator.sendBeacon("/api/client-errors", new Blob([body], { type: "application/json" }));
    else fetch("/api/client-errors", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true });
  } catch {
    // Never let error reporting itself throw.
  }
}

export function installErrorReporting() {
  if (import.meta.env.DEV) return;
  window.addEventListener("error", (e) => report(e.message, e.filename ? `${e.filename}:${e.lineno}` : undefined, e.error?.stack));
  window.addEventListener("unhandledrejection", (e) => report(e.reason?.message || String(e.reason), "promise", e.reason?.stack));
}
