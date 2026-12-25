import { Op } from "sequelize";
import { env } from "../config/env.js";
import { Staff, Task, Contact } from "../models/index.js";
import { sendMail, renderEmail } from "./mailer.js";
import { istDayBounds, istDateKey, IST_OFFSET_MS } from "../utils/time.js";
const adminUrl = (path = "") => `${env.siteUrl}/admin${path}`;

function contactName(c) {
  return c?.name || c?.email || c?.phone || "A customer";
}

const LEAD_SUBJECT = {
  enquiry: (c, lead) => `New enquiry: ${contactName(c)} asked about the ${lead.productName}`,
  contact: (c) => `New message from ${contactName(c)}`,
  order_request: (c) => `New order request from ${contactName(c)}`,
};

// Instant email to the team when a customer enquires or sends a message.
// Goes to the assigned staff member if there is one, otherwise to every
// active staff member who has new-lead alerts switched on.
export async function notifyNewLead(contact, lead) {
  if (!LEAD_SUBJECT[lead.type]) return; // newsletter sign-ups don't alert
  const where = { isActive: true, notifyNewLeads: true, email: { [Op.ne]: null } };
  if (contact.assignedToId) where.id = contact.assignedToId;
  const recipients = await Staff.findAll({ where });
  if (!recipients.length) return;

  const lines = [
    [contact.phone, contact.email].filter(Boolean).join(" · "),
    lead.type === "enquiry" ? `Product: ${lead.productName}` : null,
    ...(lead.items || []).map((i) => `${i.quantity} × ${i.name}${i.colorway ? ` (${i.colorway})` : ""}`),
    lead.message ? `“${lead.message}”` : null,
  ].filter(Boolean);
  const { html, text } = renderEmail({
    heading: lead.type === "enquiry" ? "New product enquiry" : lead.type === "order_request" ? "New order request" : "New Contact Us message",
    intro: "Reply quickly — customers who hear back within the hour are far more likely to buy.",
    rows: [{ title: contactName(contact), lines, href: adminUrl(`/contacts/${contact.id}`) }],
    ctaLabel: "Open in CRM",
    ctaHref: adminUrl(`/contacts/${contact.id}`),
  });
  const subject = LEAD_SUBJECT[lead.type](contact, lead);
  await Promise.all(recipients.map((s) => sendMail({ to: s.email, subject, html, text })));
}

// Builds one staff member's morning summary. Returns null when there is
// nothing worth emailing.
async function buildDigest(staff) {
  const { end } = istDayBounds();
  const [tasks, newUnassigned, myNew] = await Promise.all([
    Task.findAll({
      where: { completedAt: null, assignedToId: staff.id, dueAt: { [Op.lt]: end } },
      include: [{ model: Contact, as: "contact", attributes: ["id", "name", "phone", "email"] }],
      order: [["dueAt", "ASC"]],
      limit: 30,
    }),
    Contact.count({ where: { isProspect: true, stage: "new", assignedToId: null } }),
    Contact.findAll({ where: { isProspect: true, stage: "new", assignedToId: staff.id }, order: [["createdAt", "ASC"]], limit: 10 }),
  ]);
  if (!tasks.length && !newUnassigned && !myNew.length) return null;

  const now = Date.now();
  const rows = [
    ...tasks.map((t) => ({
      title: t.title,
      lines: [
        `${new Date(t.dueAt).getTime() < now ? "Overdue — was due " : "Due "}${new Date(t.dueAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}`,
        t.contact ? `${contactName(t.contact)}${t.contact.phone ? ` · ${t.contact.phone}` : ""}` : null,
      ].filter(Boolean),
      href: t.contact ? adminUrl(`/contacts/${t.contact.id}`) : adminUrl("/tasks"),
    })),
    ...myNew.map((c) => ({
      title: `New lead assigned to you: ${contactName(c)}`,
      lines: [[c.phone, c.email].filter(Boolean).join(" · ")],
      href: adminUrl(`/contacts/${c.id}`),
    })),
  ];
  const parts = [];
  if (tasks.length) parts.push(`${tasks.length} follow-up${tasks.length === 1 ? "" : "s"} due`);
  if (myNew.length) parts.push(`${myNew.length} new lead${myNew.length === 1 ? "" : "s"} to contact`);
  if (newUnassigned) parts.push(`${newUnassigned} unassigned lead${newUnassigned === 1 ? "" : "s"} waiting`);

  const { html, text } = renderEmail({
    heading: `Good morning, ${staff.name.split(" ")[0]}`,
    intro: `Today: ${parts.join(", ")}.`,
    rows,
    ctaLabel: "Open the dashboard",
    ctaHref: adminUrl(""),
  });
  return { subject: `DIVELORA today: ${parts.join(", ")}`, html, text };
}

export async function sendDigestTo(staff) {
  const digest = await buildDigest(staff);
  if (!digest) return { sent: false, error: "Nothing due today" };
  return sendMail({ to: staff.email, ...digest });
}

// Sends the daily summary to everyone who wants it, at most once per India
// day per person (the atomic UPDATE claims the send, so a second server
// instance or a restart can't double-send).
export async function runDailyDigests() {
  const today = istDateKey();
  const staff = await Staff.findAll({ where: { isActive: true, dailyDigest: true, email: { [Op.ne]: null } } });
  for (const s of staff) {
    const [claimed] = await Staff.update(
      { lastDigestOn: today },
      { where: { id: s.id, [Op.or]: [{ lastDigestOn: null }, { lastDigestOn: { [Op.ne]: today } }] } }
    );
    if (claimed) await sendDigestTo(s).catch((err) => console.error("[digest]", err.message));
  }
}

// Checks every 10 minutes whether it's past the digest hour (India time).
export function startDigestScheduler() {
  const tick = () => {
    const istHour = new Date(Date.now() + IST_OFFSET_MS).getUTCHours();
    if (istHour >= env.digestHour) runDailyDigests().catch((err) => console.error("[digest]", err.message));
  };
  const timer = setInterval(tick, 10 * 60 * 1000);
  timer.unref();
  setTimeout(tick, 30 * 1000).unref();
}
