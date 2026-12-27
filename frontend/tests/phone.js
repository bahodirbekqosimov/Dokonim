// A phone for the tests: the real app core with memory instead of a browser.
import { randomBytes } from 'node:crypto';
import { createApp } from '../src/core/app.js';

/** Memory that works like platform/storage.js. */
export function memoryStorage() {
  const saved = { rows: {}, queue: new Map(), values: {} };
  return {
    load: async () => ({
      rows: Object.fromEntries(Object.entries(saved.rows).map(([name, rows]) => [name, [...rows.values()]])),
      queue: [...saved.queue.values()], values: { ...saved.values },
    }),
    async saveRows(rows, { clearFirst, values }) {
      if (clearFirst) saved.rows = {};
      for (const [table, list] of Object.entries(rows)) {
        saved.rows[table] ??= new Map();
        for (const row of list) saved.rows[table].set(row.id, row);
      }
      Object.assign(saved.values, values);
    },
    async putActions(actions) {
      for (const action of actions) saved.queue.set(action.op, action);
    },
    async removeActions(ops) {
      for (const op of ops) saved.queue.delete(op);
    },
    async setValue(name, value) {
      saved.values[name] = value;
    },
  };
}

/** Creates a phone. `phone.isOnline = false` turns its internet off. */
export async function createPhone(apiUrl, storage = memoryStorage()) {
  const phone = { isOnline: true, storage };
  phone.app = createApp({
    apiUrl, storage, deviceName: 'test', onWake: () => {},
    randomBytes: (count) => new Uint8Array(randomBytes(count)),
    fetch: (...parameters) =>
      (phone.isOnline ? fetch(...parameters) : Promise.reject(new Error('no internet'))),
  });
  await phone.app.start();
  phone.state = () => phone.app.store.get();
  return phone;
}
