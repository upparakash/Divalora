// What the shopper is looking at, so the chat assistant can answer
// "does this bag come in black?" without being told which bag.
let current = {};

export function setChatContext(context) {
  current = context || {};
}

export function getChatContext() {
  return { path: typeof window !== "undefined" ? window.location.pathname : null, ...current };
}

// Opens the chat panel, optionally sending a question straight away.
export function openChat(question) {
  window.dispatchEvent(new CustomEvent("chat:open", { detail: { question } }));
}
