export async function tableExists(qi, table) {
  const tables = await qi.showAllTables();
  return tables.map((t) => (typeof t === "string" ? t : t.tableName)).includes(table);
}

export async function columnExists(qi, table, column) {
  const desc = await qi.describeTable(table);
  return column in desc;
}

export async function addColumnIfMissing(qi, table, column, spec) {
  if (!(await columnExists(qi, table, column))) await qi.addColumn(table, column, spec);
}

export async function addIndexIfMissing(qi, table, fields, options = {}) {
  const name = options.name || `${table}_${fields.join("_")}`;
  const indexes = await qi.showIndex(table);
  if (!indexes.some((i) => i.name === name)) await qi.addIndex(table, fields, { ...options, name });
}
