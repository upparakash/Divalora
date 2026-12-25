import { app } from "./app.js";
import { env } from "./config/env.js";
import { sequelize } from "./db/sequelize.js";
import { startDigestScheduler } from "./services/notifications.js";
import { startOrderJobs } from "./services/orders.js";

// Refuse to start in production with settings that would be unsafe.
if (env.isProduction) {
  const problems = [];
  if (env.jwtSecret.length < 32) problems.push("JWT_SECRET must be at least 32 random characters");
  if (!env.siteUrl.startsWith("https://")) problems.push("SITE_URL must be the public https:// address of the site");
  if (problems.length) {
    console.error(`Refusing to start in production:\n - ${problems.join("\n - ")}`);
    process.exit(1);
  }
}

const server = app.listen(env.port, () => {
  console.log(`Divalora API listening on http://localhost:${env.port}${env.serveClient ? " (serving the storefront)" : ""}`);
});

startDigestScheduler();
startOrderJobs();

// Log anything that slipped past the request error handler instead of
// silently dying; the host's process manager restarts us if we must exit.
process.on("unhandledRejection", (reason) => {
  console.error("[unhandledRejection]", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err);
  process.exit(1);
});

// Graceful shutdown on deploys/restarts: finish in-flight requests first.
function shutdown(signal) {
  console.log(`${signal} received — shutting down`);
  server.close(() => {
    sequelize.close().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 10000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
