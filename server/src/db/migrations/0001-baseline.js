// Baseline: the schema as it stood when versioned migrations were introduced
// (end of Phase 2 / Phase 1 completion). Existing databases already have
// these tables (from the old sync-based migrate), so this only creates what's
// missing — it never alters an existing table.
import { Product, Banner, Lead, Staff, Contact, Activity, Task, MessageTemplate, Setting } from "../../models/index.js";

export async function up() {
  for (const model of [Product, Banner, Lead, Staff, Contact, Activity, Task, MessageTemplate, Setting]) {
    await model.sync();
  }
}
