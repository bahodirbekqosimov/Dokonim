// Tables of the shop as the phone keeps them: name -> Map(id -> row).

export const TABLE_NAMES = [
  'settings', 'users', 'branches', 'customer_groups', 'customers', 'plans', 'payments',
  'sales', 'returns', 'items', 'stock_ins', 'suppliers', 'supplier_payments',
  'cash_categories', 'cash_records', 'baskets',
];

/** A set of empty tables. */
export function emptyTables() {
  return Object.fromEntries(TABLE_NAMES.map((name) => [name, new Map()]));
}

/** All rows of a table that are not deleted. */
export function activeRows(tables, name) {
  return [...tables[name].values()].filter((row) => !row.is_deleted);
}

/** Tables with new rows from the server. The old tables stay unchanged. */
export function withRows(tables, newRows) {
  const result = { ...tables };
  for (const [name, rows] of Object.entries(newRows)) {
    if (!result[name]) continue; // a newer server may send a table this version does not know
    result[name] = new Map(result[name]);
    for (const row of rows) result[name].set(row.id, row);
  }
  return result;
}

const DEFAULT_SETTINGS = {
  limit_blocks: false, reminder_days: 14, sellers_can_edit_sales: false, sms_template: '',
  pin_lock: true, usd_rate: 0, usd_rate_at: null, tax_enabled: false, tax_id: '', tax_percent: 4,
  display: {},
};

/** Settings of the shop. Before the first download these are the usual ones. */
export function shopSettings(tables) {
  return activeRows(tables, 'settings')[0] ?? DEFAULT_SETTINGS;
}

/** Remembers the last answer of a calculation while the tables and the other inputs are the same. */
export function remember(calculate) {
  let lastInputs = null;
  let lastResult;
  return (...inputs) => {
    const same = lastInputs !== null && inputs.length === lastInputs.length
      && inputs.every((input, index) => input === lastInputs[index]);
    if (!same) {
      lastResult = calculate(...inputs);
      lastInputs = inputs;
    }
    return lastResult;
  };
}
