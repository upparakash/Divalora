import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { Umzug, SequelizeStorage } from "umzug";
import { sequelize } from "./sequelize.js";

const dir = path.dirname(fileURLToPath(import.meta.url));

// Versioned database migrations: each file in ./migrations runs once, in
// name order, and is recorded in Divalora_migrations.
//
// Rules for new migrations:
//  - Name them NNNN-short-description.js (next number).
//  - Use the queryInterface (context) with explicit column definitions —
//    never model.sync() — so a migration always does the same thing no
//    matter how the models change later.
//  - Changes to tables that 0001-baseline creates must be guarded with the
//    helpers in ./migrationHelpers.js (a fresh database gets those tables
//    from the current models, so the column may already exist).
export const migrator = new Umzug({
  migrations: {
    glob: ["migrations/*.js", { cwd: dir }],
    resolve: ({ name, path: file, context }) => ({
      name,
      up: async () => (await import(pathToFileURL(file).href)).up({ context, sequelize }),
      down: async () => (await import(pathToFileURL(file).href)).down?.({ context, sequelize }),
    }),
  },
  context: sequelize.getQueryInterface(),
  storage: new SequelizeStorage({ sequelize, tableName: "Divalora_migrations" }),
  logger: undefined,
});
