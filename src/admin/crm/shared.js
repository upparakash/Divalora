export const STAGES = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "interested", label: "Interested" },
  { value: "converted", label: "Converted" },
  { value: "lost", label: "Lost" },
];
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.value, s.label]));

export const SOURCES = [
  { value: "enquiry", label: "Product enquiry" },
  { value: "contact", label: "Contact form" },
  { value: "newsletter", label: "Newsletter" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "instagram", label: "Instagram" },
  { value: "phone", label: "Phone call" },
  { value: "walk_in", label: "Walk-in" },
  { value: "referral", label: "Referral" },
  { value: "other", label: "Other" },
  { value: "account", label: "Website account" },
  { value: "order_request", label: "Order request" },
];
export const SOURCE_LABEL = Object.fromEntries(SOURCES.map((s) => [s.value, s.label]));

// Sources staff can choose when adding someone by hand.
export const MANUAL_SOURCES = SOURCES.filter((s) => !["enquiry", "contact", "newsletter", "account", "order_request"].includes(s.value));

export const ACTIVITY_TYPES = [
  { value: "note", label: "Note" },
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "meeting", label: "Meeting" },
];

export const ACTIVITY_ICON = {
  note: "✎", call: "☎", whatsapp: "✆", email: "✉", meeting: "◎",
  form: "⇣", stage: "→", assignment: "◉", created: "+",
};

export const ROLE_LABEL = { owner: "Owner", manager: "Manager", sales: "Sales" };

export function canManageCatalog(user) {
  return user?.role === "owner" || user?.role === "manager";
}

export function formatDateTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// "3h ago", "2d ago" — for list views where the exact time matters less.
export function timeAgo(iso) {
  if (!iso) return "—";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

// "+919876543210" -> "+91 98765 43210"
export function formatPhone(phone) {
  if (!phone) return "";
  const m = /^\+91(\d{5})(\d{5})$/.exec(phone);
  return m ? `+91 ${m[1]} ${m[2]}` : phone;
}

export function whatsappUrl(phone, text) {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function contactLabel(c) {
  return c?.name || c?.email || formatPhone(c?.phone) || "Unnamed contact";
}

// Value for <input type="datetime-local"> in the browser's timezone.
export function toLocalInput(date) {
  const d = new Date(date);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

// Tomorrow 11:00 — a sensible default for a new follow-up.
export function defaultDue() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(11, 0, 0, 0);
  return toLocalInput(d);
}

export function isOverdue(task) {
  return !task.completedAt && new Date(task.dueAt) < new Date();
}

// Tells the admin shell (sidebar badges) that CRM data changed.
export function notifyCrmChanged() {
  window.dispatchEvent(new CustomEvent("crm:changed"));
}
