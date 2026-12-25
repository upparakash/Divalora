// Normalises phone numbers to one canonical form so the same person isn't
// split into two CRM contacts ("98765 43210", "+91-98765-43210" and
// "098765 43210" all become "+919876543210").
//
// Returns null for empty input and undefined for something that isn't a
// plausible phone number.
export function normalizePhone(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const hasPlus = value.trim().startsWith("+");
  let digits = value.replace(/\D/g, "");

  if (!hasPlus) {
    if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
    if (digits.length === 10) return `+91${digits}`;
    if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  }
  if (digits.length < 10 || digits.length > 15) return undefined;
  return `+${digits}`;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function cleanString(value, max) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}
