// "Server rows + waiting records on top": what the screens show. The downloaded rows are never
// changed here, so a record refused by the server disappears by itself.
import { SAVE_ACTIONS } from './view_saves.js';
import { SALE_ACTIONS } from './view_sales.js';
import { STOCK_ACTIONS } from './view_stock.js';

const ACTIONS = { ...SAVE_ACTIONS, ...SALE_ACTIONS, ...STOCK_ACTIONS };

/** Tables that copy themselves before the first change. */
class View {
  constructor(serverTables, info) {
    this.tables = { ...serverTables };
    this.info = info; // {userId, seesCost}
    this.copied = new Set();
  }

  /** A row by its id, also a deleted one. */
  get(name, id) {
    return id ? this.tables[name].get(id) : undefined;
  }

  /** All rows of a table that are not deleted. */
  active(name) {
    return [...this.tables[name].values()].filter((row) => !row.is_deleted);
  }

  /** Writes a whole row. */
  put(name, row) {
    if (!this.copied.has(name)) {
      this.tables[name] = new Map(this.tables[name]);
      this.copied.add(name);
    }
    this.tables[name].set(row.id, row);
  }

  /** Changes some fields of a row. An unknown row is skipped. */
  change(name, id, fields) {
    const row = this.get(name, id);
    if (row) this.put(name, { ...row, ...fields, is_waiting: true });
  }

  /** Adds a new row with the usual fields. `is_waiting` means the server does not have it yet. */
  add(name, action, fields) {
    this.put(name, {
      id: action.data.id, rev: 0, created_at: action.made_at, created_by: this.info.userId,
      changed_at: action.made_at, is_deleted: false, deleted_at: null, deleted_by: null,
      is_waiting: true, ...fields,
    });
  }

  /** A new record shows its customer in the list again, also an archived or a deleted one. The server does the same. */
  bringBack(customerId) {
    this.change('customers', customerId,
      { is_archived: false, is_deleted: false, deleted_at: null, deleted_by: null });
  }

  /** Marks a row as deleted by the person of this phone. */
  remove(name, id, action) {
    this.change(name, id, { is_deleted: true, deleted_at: action.made_at, deleted_by: this.info.userId });
  }
}

/** Puts the waiting records on top of the downloaded tables and returns new tables. */
export function buildView(serverTables, queue, info) {
  const view = new View(serverTables, info);
  for (const action of queue) ACTIONS[action.action]?.(view, action);
  return view.tables;
}
