// What the shop owes to its suppliers. Only the owner's phone has these sums.
import { activeRows } from './tables.js';

/** Deliveries, returns and payments of one supplier in time order with the debt after each. */
export function supplierHistory(tables, supplierId) {
  const rows = [];
  for (const row of activeRows(tables, 'stock_ins')) {
    if (row.supplier_id !== supplierId) continue;
    const sign = row.kind === 'in' ? 1 : -1;
    rows.push({ record: row, kind: row.kind === 'in' ? 'delivery' : 'return',
      total: sign * (row.total ?? 0), paid: sign * (row.paid ?? 0) });
  }
  for (const row of activeRows(tables, 'supplier_payments')) {
    if (row.supplier_id === supplierId) {
      rows.push({ record: row, kind: 'payment', total: 0, paid: row.amount });
    }
  }
  rows.sort((one, two) => Date.parse(one.record.happened_at) - Date.parse(two.record.happened_at));
  let balance = 0;
  for (const row of rows) {
    balance += row.total - row.paid;
    row.balance = balance;
  }
  return rows;
}

/** All suppliers with our debt, the biggest first. */
export function supplierRows(tables) {
  return activeRows(tables, 'suppliers')
    .map((supplier) => {
      const history = supplierHistory(tables, supplier.id);
      return { supplier, debt: history.at(-1)?.balance ?? 0,
        needsPrice: history.some((row) => row.record.needs_price) };
    })
    .sort((one, two) => two.debt - one.debt || one.supplier.name.localeCompare(two.supplier.name));
}
