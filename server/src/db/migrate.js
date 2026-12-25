import { sequelize } from "./sequelize.js";
import { migrator } from "./umzug.js";
import { Lead, MessageTemplate } from "../models/index.js";
import { DEFAULT_TEMPLATES } from "../models/MessageTemplate.js";
import { recordWebsiteSubmission } from "../services/crm.js";

// npm run migrate --prefix server            apply pending migrations + seed defaults
// npm run migrate --prefix server -- status  list applied / pending migrations
async function main() {
  await sequelize.authenticate();
  console.log(`Connected to ${sequelize.config.database} at ${sequelize.config.host}`);

  if (process.argv[2] === "status") {
    const executed = await migrator.executed();
    const pending = await migrator.pending();
    console.log("Applied:", executed.map((m) => m.name).join(", ") || "none");
    console.log("Pending:", pending.map((m) => m.name).join(", ") || "none");
    return;
  }

  const applied = await migrator.up();
  console.log(applied.length ? `Applied ${applied.map((m) => m.name).join(", ")}` : "Database is up to date.");

  // Idempotent seeds.
  if ((await MessageTemplate.count()) === 0) {
    await MessageTemplate.bulkCreate(DEFAULT_TEMPLATES.map((t, i) => ({ ...t, sortOrder: i + 1 })));
    console.log(`Added ${DEFAULT_TEMPLATES.length} starter WhatsApp templates.`);
  }
  const orphans = await Lead.findAll({ where: { contactId: null }, order: [["createdAt", "ASC"]] });
  for (const lead of orphans) {
    await recordWebsiteSubmission(lead.get({ plain: true }), { existingLead: lead });
  }
  if (orphans.length) console.log(`Linked ${orphans.length} existing submission(s) to CRM contacts.`);
}

main()
  .catch((err) => {
    console.error("Migration failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
