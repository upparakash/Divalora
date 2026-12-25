const S = "file:///C:/Users/ADMIN/OneDrive/Desktop/Divelora/server/src";
const m = await import(`${S}/models/index.js`);
const email = "showcase-check@example.invalid";
const c = await m.Customer.findOne({ where: { email } });
const contact = await m.Contact.findOne({ where: { email } });
if (contact) { await m.Activity.destroy({ where: { contactId: contact.id } }); await m.Task.destroy({ where: { contactId: contact.id } }); await m.Lead.destroy({ where: { contactId: contact.id } }); }
if (c) {
  for (const name of ["CartItem", "WishlistItem", "CustomerAddress", "Session", "CustomerSession", "GeoEvent", "LikeEvent"]) if (m[name]?.rawAttributes?.customerId) await m[name].destroy({ where: { customerId: c.id } });
  await c.destroy();
}
if (contact) await contact.destroy();
console.log("removed customer", !!c, "contact", !!contact);
process.exit(0);
