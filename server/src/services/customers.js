import { sequelize } from "../db/sequelize.js";
import { Contact, Activity } from "../models/index.js";
import { findContactByIdentity } from "./crm.js";

// Every customer account has a CRM contact, so staff see sign-ups, wishlists
// and bags alongside enquiries. Links to an existing contact with the same
// phone/email (e.g. someone who enquired before signing up).
export async function linkCustomerToCrm(customer, { how }) {
  await sequelize.transaction(async (transaction) => {
    let contact = customer.contactId ? await Contact.findByPk(customer.contactId, { transaction }) : null;
    if (!contact) contact = await findContactByIdentity({ phone: customer.phone, email: customer.email }, { transaction });

    if (!contact) {
      contact = await Contact.create(
        { name: customer.name, phone: customer.phone, email: customer.email, source: "account", isProspect: false, lastActivityAt: new Date() },
        { transaction }
      );
    } else {
      if (!contact.name && customer.name) contact.name = customer.name;
      if (!contact.phone && customer.phone && !(await Contact.count({ where: { phone: customer.phone }, transaction }))) contact.phone = customer.phone;
      if (!contact.email && customer.email && !(await Contact.count({ where: { email: customer.email }, transaction }))) contact.email = customer.email;
      contact.lastActivityAt = new Date();
      await contact.save({ transaction });
    }

    await Activity.create({ contactId: contact.id, type: "created", body: `Created a website account (${how})` }, { transaction });
    customer.contactId = contact.id;
    await customer.save({ transaction });
  });
}

export async function logCustomerActivity(customer, body, meta) {
  if (!customer.contactId) return;
  await Activity.create({ contactId: customer.contactId, type: "form", body, meta });
  await Contact.update({ lastActivityAt: new Date() }, { where: { id: customer.contactId } });
}
