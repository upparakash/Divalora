// Exports every DIVELORA table (Divalora_*) to one JSON file, e.g.
//   backups/divelora-2026-12-05T10-30-00.json
// Use it before risky changes, on a schedule, or to move the data to a
// dedicated database. Uploaded images are not included — back up the
// uploads folder / storage bucket separately.
//
//   npm run backup --prefix server            (writes to ./backups)
//   BACKUP_DIR=/path npm run backup --prefix server
import fs from "fs/promises";
import path from "path";
import { sequelize } from "../db/sequelize.js";
import { PROJECT_ROOT } from "../config/paths.js";

async function run() {
  const dir = path.resolve(process.env.BACKUP_DIR || path.join(PROJECT_ROOT, "backups"));
  await fs.mkdir(dir, { recursive: true });
  const out = { createdAt: new Date().toISOString(), database: sequelize.config.database, tables: {} };

  // Read every Divalora_* table directly (not through the models), so a
  // backup works even when the code and database are momentarily out of
  // step — e.g. right before running a migration. Includes staff password
  // hashes so a restore keeps logins working: treat backups as confidential.
  const tables = (await sequelize.getQueryInterface().showAllTables())
    .map((t) => (typeof t === "string" ? t : t.tableName))
    .filter((t) => t.startsWith("Divalora_"))
    .sort();
  for (const table of tables) {
    const [rows] = await sequelize.query(`SELECT * FROM \`${table}\``);
    out.tables[table] = rows;
    console.log(`  ${table}: ${rows.length} row(s)`);
  }

  const file = path.join(dir, `divelora-${out.createdAt.replace(/[:.]/g, "-").slice(0, 19)}.json`);
  await fs.writeFile(file, JSON.stringify(out, null, 2), { mode: 0o600 });
  console.log(`Backup written to ${file}`);
  await sequelize.close();
}

run().catch((err) => {
  console.error("Backup failed:", err.message);
  process.exit(1);
});
