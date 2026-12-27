// The phone's memory in a browser (IndexedDB): downloaded rows, waiting records, small values.
const NAME = 'dokonim';
const VERSION = 1;

/** Waits for one IndexedDB request. */
function done(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Opens the database and creates its three stores the first time. */
function open() {
  const request = indexedDB.open(NAME, VERSION);
  request.onupgradeneeded = () => {
    const database = request.result;
    database.createObjectStore('rows', { keyPath: ['table', 'id'] });
    database.createObjectStore('queue', { keyPath: 'op' });
    database.createObjectStore('values', { keyPath: 'name' });
  };
  return done(request);
}

/** Creates the storage the app core works with (see core/data/copy.js). */
export async function createStorage() {
  const database = await open();

  /** Runs changes in one step: all of them are saved, or none. */
  function change(stores, work) {
    return new Promise((resolve, reject) => {
      const step = database.transaction(stores, 'readwrite');
      step.oncomplete = () => resolve();
      step.onerror = () => reject(step.error);
      step.onabort = () => reject(step.error);
      work((store) => step.objectStore(store));
    });
  }

  /** All records of one store. */
  function readAll(store) {
    return done(database.transaction(store).objectStore(store).getAll());
  }

  return {
    async load() {
      const [saved, queue, values] = await Promise.all(['rows', 'queue', 'values'].map(readAll));
      const rows = {};
      for (const { table, row } of saved) (rows[table] ??= []).push(row);
      return { rows, queue, values: Object.fromEntries(values.map(({ name, value }) => [name, value])) };
    },
    saveRows(rows, { clearFirst, values }) {
      return change(['rows', 'values'], (store) => {
        if (clearFirst) store('rows').clear();
        for (const [table, list] of Object.entries(rows)) {
          for (const row of list) store('rows').put({ table, id: row.id, row });
        }
        for (const [name, value] of Object.entries(values)) store('values').put({ name, value });
      });
    },
    putActions: (actions) => change(['queue'], (store) => {
      for (const action of actions) store('queue').put(action);
    }),
    removeActions: (ops) => change(['queue'], (store) => {
      for (const op of ops) store('queue').delete(op);
    }),
    setValue: (name, value) => change(['values'], (store) => store('values').put({ name, value })),
  };
}
