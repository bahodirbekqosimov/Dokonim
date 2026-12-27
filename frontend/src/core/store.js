// A small box for the state of the app. Screens listen to it and draw themselves again.

/** Creates a store. `change` merges new fields into the state and tells all listeners. */
export function createStore(firstState) {
  let state = firstState;
  const listeners = new Set();
  return {
    get: () => state,
    change(fields) {
      state = { ...state, ...fields };
      for (const listener of [...listeners]) listener();
    },
    listen(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
