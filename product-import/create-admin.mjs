// Creates a separate owner-level staff account for previewing the admin.
import crypto from "node:crypto";
import { createRequire } from "node:module";
const bcrypt = createRequire(new URL("../server/package.json", import.meta.url))("bcryptjs");
import { Staff } from "../server/src/models/index.js";

const username = "preview-owner";
const password = `Divelora-Admin-${crypto.randomBytes(4).toString("hex")}`;
const existing = await Staff.findOne({ where: { username } });
if (existing) {
  console.log("exists");
  process.exit(0);
}
await Staff.create({ name: "Owner Preview", username, role: "owner", isActive: true, passwordHash: await bcrypt.hash(password, 12) });
console.log(`${username} ${password}`);
process.exit(0);
