import { Op, UniqueConstraintError } from "sequelize";
import { sequelize } from "../db/sequelize.js";
import { Contact, Activity, Lead, Task } from "../models/index.js";

const FORM_LABEL = {
  newsletter: "Subscribed to the newsletter",
  contact: "Sent a message through the Contact Us form",
  enquiry: "Enquired about",
  order_request: "Sent an order request from their bag",
};

// Finds the existing contact for this phone/email (phone wins, since it's
// what Indian customers most reliably give the same way twice), or null.
export async function findContactByIdentity({ phone, email }, { transaction, excludeId } = {}) {
  const or = [];
  if (phone) or.push({ phone });
  if (email) or.push({ email });
  if (!or.length) return null;
  const where = { [Op.or]: or };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  const matches = await Contact.findAll({ where, transaction });
  return matches.find((c) => phone && c.phone === phone) || matches[0] || null;
}

// Folds `source` into `target`: moves its submissions, timeline and tasks,
// fills any details the target is missing, then deletes `source`. Returns
// the source's phone/email/name if they couldn't be kept (target already had
// different ones), so the caller can record them on the timeline.
export async function mergeContactInto(target, source, transaction) {
  await Lead.update({ contactId: target.id }, { where: { contactId: source.id }, transaction });
  await Activity.update({ contactId: target.id }, { where: { contactId: source.id }, transaction });
  await Task.update({ contactId: target.id }, { where: { contactId: source.id }, transaction });

  const discarded = {};
  if (source.phone && target.phone && source.phone !== target.phone) discarded.phone = source.phone;
  if (source.email && target.email && source.email !== target.email) discarded.email = source.email;
  const norm = (n) => n.toLowerCase().replace(/\s+/g, " ").trim();
  if (source.name && target.name && norm(source.name) !== norm(target.name)) discarded.name = source.name;

  const { email, phone } = source;
  target.name = target.name || source.name;
  target.city = target.city || source.city;
  target.tags = [...new Set([...(target.tags || []), ...(source.tags || [])])];
  target.newsletter = target.newsletter || source.newsletter;
  target.isProspect = target.isProspect || source.isProspect;
  target.assignedToId = target.assignedToId || source.assignedToId;
  if (source.lastActivityAt && (!target.lastActivityAt || source.lastActivityAt > target.lastActivityAt)) {
    target.lastActivityAt = source.lastActivityAt;
  }
  await source.destroy({ transaction });
  // Set after the source row is gone so the unique indexes don't clash.
  if (!target.email && email) target.email = email;
  if (!target.phone && phone) target.phone = phone;
  await target.save({ transaction });
  return discarded;
}

async function upsertContactForLead(lead, transaction) {
  const { phone, email, name, type } = lead;
  let contact = await findContactByIdentity({ phone, email }, { transaction });
  const now = new Date();

  // Same person known twice — e.g. a newsletter sign-up (email only) who now
  // enquires with phone + email. Merge only when it's unambiguous: the
  // email-only record has no conflicting phone number.
  if (contact && phone && email && contact.phone === phone && contact.email !== email) {
    const emailContact = await Contact.findOne({ where: { email }, transaction });
    if (emailContact && emailContact.id !== contact.id && !emailContact.phone && !contact.email) {
      await mergeContactInto(contact, emailContact, transaction);
      await Activity.create(
        { contactId: contact.id, type: "created", body: `Merged with the contact for ${email} (same person)` },
        { transaction }
      );
    }
  }

  if (!contact) {
    contact = await Contact.create(
      {
        name,
        phone,
        email,
        source: type,
        isProspect: type !== "newsletter",
        newsletter: type === "newsletter",
        lastActivityAt: now,
      },
      { transaction }
    );
    return { contact, created: true };
  }

  // Fill gaps only — never overwrite details staff may have corrected.
  if (!contact.name && name) contact.name = name;
  if (!contact.phone && phone && !(await Contact.count({ where: { phone }, transaction }))) contact.phone = phone;
  if (!contact.email && email && !(await Contact.count({ where: { email }, transaction }))) contact.email = email;
  if (type === "newsletter") contact.newsletter = true;
  else contact.isProspect = true;
  // A past "lost" or "converted" customer asking again is a fresh opportunity.
  if (type !== "newsletter" && ["lost", "converted"].includes(contact.stage)) contact.stage = "new";
  contact.lastActivityAt = now;
  await contact.save({ transaction });
  return { contact, created: false };
}

// Called for every website form submission: stores the raw submission,
// links it to a (new or existing) CRM contact and logs it on the timeline.
// Pass `existingLead` to link a submission that is already stored (backfill).
export async function recordWebsiteSubmission(payload, { existingLead } = {}) {
  const attempt = () =>
    sequelize.transaction(async (transaction) => {
      const { contact } = await upsertContactForLead(payload, transaction);
      let lead;
      if (existingLead) {
        lead = existingLead;
        lead.contactId = contact.id;
        await lead.save({ transaction });
      } else {
        lead = await Lead.create({ ...payload, contactId: contact.id }, { transaction });
      }
      const label = FORM_LABEL[payload.type];
      await Activity.create(
        {
          contactId: contact.id,
          type: "form",
          body: payload.type === "enquiry" ? `${label} ${payload.productName}` : label,
          createdAt: existingLead?.createdAt,
          meta: {
            leadId: lead.id,
            formType: payload.type,
            message: payload.message || undefined,
            productSlug: payload.productSlug || undefined,
            items: payload.items || undefined,
          },
        },
        { transaction }
      );
      return { contact, lead };
    });

  try {
    return await attempt();
  } catch (err) {
    // Two submissions from the same new person at the same moment can race
    // on the unique phone/email index; the retry then finds the contact.
    if (err instanceof UniqueConstraintError) return attempt();
    throw err;
  }
}
