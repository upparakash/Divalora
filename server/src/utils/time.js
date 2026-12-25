// The team works in India time; "today" and "this morning" mean IST,
// whatever the server's own timezone is.
export const IST_OFFSET_MS = 330 * 60 * 1000;

export function istDayBounds(date = new Date()) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const start = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS;
  return { start: new Date(start), end: new Date(start + 24 * 60 * 60 * 1000) };
}

export function istDateKey(date = new Date()) {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}
