import { Counter } from "../models/index.js";

// Gap-free sequential numbers (orders, GST invoices). Must be called inside
// the caller's transaction: the row lock keeps two orders from getting the
// same number, and a rolled-back order doesn't use one up.
export async function nextNumber(name, transaction) {
  const [row] = await Counter.findOrCreate({ where: { name }, defaults: { name, value: 0 }, transaction, lock: transaction.LOCK.UPDATE });
  await row.increment("value", { by: 1, transaction });
  await row.reload({ transaction });
  return row.value;
}

// Indian financial year label for a date: April 2026 – March 2027 → "26-27".
export function financialYear(date = new Date()) {
  const ist = new Date(date.getTime() + 330 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${String(start).slice(-2)}-${String(start + 1).slice(-2)}`;
}
