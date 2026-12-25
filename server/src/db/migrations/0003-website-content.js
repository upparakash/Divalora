// Website content management: editable page content (JSON documents),
// revision history for undo, and an image library.
import { DataTypes } from "sequelize";
import { tableExists } from "../migrationHelpers.js";

const timestamps = {
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false },
};

export async function up({ context: qi }) {
  if (!(await tableExists(qi, "Divalora_content"))) {
    await qi.createTable("Divalora_content", {
      key: { type: DataTypes.STRING(60), primaryKey: true },
      value: { type: DataTypes.JSON, allowNull: false },
      updated_by_id: { type: DataTypes.INTEGER },
      ...timestamps,
    });
  }
  if (!(await tableExists(qi, "Divalora_content_revisions"))) {
    await qi.createTable("Divalora_content_revisions", {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      key: { type: DataTypes.STRING(60), allowNull: false },
      value: { type: DataTypes.JSON, allowNull: false },
      staff_id: { type: DataTypes.INTEGER },
      ...timestamps,
    });
    await qi.addIndex("Divalora_content_revisions", ["key", "created_at"], { name: "Divalora_content_revisions_key_created_at" });
  }
  if (!(await tableExists(qi, "Divalora_media"))) {
    await qi.createTable("Divalora_media", {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      filename: { type: DataTypes.STRING(120), allowNull: false },
      alt: { type: DataTypes.STRING(200) },
      width: { type: DataTypes.INTEGER },
      height: { type: DataTypes.INTEGER },
      uploaded_by_id: { type: DataTypes.INTEGER },
      ...timestamps,
    });
  }
}

export async function down({ context: qi }) {
  for (const t of ["Divalora_media", "Divalora_content_revisions", "Divalora_content"]) await qi.dropTable(t);
}
