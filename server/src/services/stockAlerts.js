import { env } from "../config/env.js";
import { StockAlert, Task, Contact } from "../models/index.js";
import { sendMail, renderEmail } from "./mailer.js";

// Called when a sold-out option gets stock again. Emails everyone who asked
// to be notified; phone-only requests become a CRM follow-up for the team.
export async function notifyBackInStock(variant, product) {
  const alerts = await StockAlert.findAll({ where: { variantId: variant.id, notifiedAt: null } });
  if (!alerts.length) return { emailed: 0, followUps: 0 };
  const url = `${env.siteUrl}/product/${product.slug}`;
  const label = `${product.name}${variant.colorway ? ` — ${variant.colorway}` : ""}${variant.size ? `, ${variant.size}` : ""}`;
  let emailed = 0;
  let followUps = 0;

  for (const alert of alerts) {
    if (alert.email) {
      const { html, text } = renderEmail({
        heading: "It's back",
        intro: `Good news — the ${label} you asked about is available again. Pieces in limited supply sell quickly.`,
        ctaLabel: "View it now",
        ctaHref: url,
        footer: "You're receiving this because you asked DIVELORA to tell you when this item was back in stock.",
      });
      const result = await sendMail({ to: alert.email, subject: `Back in stock: ${product.name}`, html, text });
      if (result.sent) {
        alert.notifiedAt = new Date();
        await alert.save();
        emailed++;
        continue;
      }
    }
    if (alert.phone) {
      const contact = await Contact.findOne({ where: { phone: alert.phone } });
      await Task.create({
        title: `Tell ${contact?.name || alert.phone} the ${label} is back in stock`,
        dueAt: new Date(),
        contactId: contact?.id || null,
        assignedToId: contact?.assignedToId || null,
      });
      alert.notifiedAt = new Date();
      await alert.save();
      followUps++;
    }
  }
  return { emailed, followUps };
}
