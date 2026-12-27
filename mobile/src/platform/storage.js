// The phone's memory in the Android app (SQLite). It does the same as storage.js of the website.
// The Kotlin part is in android/.../StorageModule.kt.

/** Saves changes in one step: all of them, or none. */
function change(changes) {
  return new Promise((resolve, reject) => {
    NativeModules.Storage.change(JSON.stringify(changes), (problem) => {
      if (problem) reject(new Error(problem));
      else resolve();
    });
  });
}

/** {name: value} as pairs of texts. */
const asPairs = (values) => Object.entries(values)
  .map(([name, value]) => [name, JSON.stringify(value)]);

/** Creates the storage the app core works with (see core/data/copy.js). */
export function createStorage() {
  return {
    load: async () => JSON.parse(NativeModules.Storage.load()),
    saveRows: (rows, { clearFirst, values }) => change({
      clearRows: Boolean(clearFirst),
      rows: Object.entries(rows).flatMap(([kind, list]) =>
        list.map((row) => [kind, row.id, JSON.stringify(row)])),
      values: asPairs(values),
    }),
    putActions: (actions) => change({
      putActions: actions.map((action) => [action.op, JSON.stringify(action)]),
    }),
    removeActions: (ops) => change({ removeActions: ops.map((op) => [op]) }),
    setValue: (name, value) => change({ values: asPairs({ [name]: value }) }),
  };
}
