// Which screen is open. Screens lie on each other like cards: "Back" takes the top one away.
import { createStore } from 'core/store.js';

const HOME = { name: 'home', params: {} };

/**
 * Creates the navigation. A card is {name, params}; the first card is one of the menu screens.
 * `onLeave` runs when there is nothing to go back to.
 */
export function createNavigation({ onLeave }) {
  const store = createStore({ cards: [HOME], isAsking: false });
  let hasUnsaved = false;
  let closeLoginForm = null;

  const cards = () => store.get().cards;
  const show = (next) => {
    hasUnsaved = false;
    store.change({ cards: next, isAsking: false });
  };

  /** Goes back by one card or more. From another menu screen it leads to the home screen. */
  function leave(count = 1) {
    if (cards().length > count) show(cards().slice(0, -count));
    else if (cards()[0].name !== HOME.name) show([HOME]);
    else onLeave();
  }

  return {
    store, leave,
    /** Opens a screen on top of the others. */
    open: (name, params = {}) => show([...cards(), { name, params }]),
    /** Changes the top card, for example the form becomes its result. */
    replace: (name, params = {}) => show([...cards().slice(0, -1), { name, params }]),
    /** Opens a screen from a notification over the home screen. An unsaved form stays, so its text is not lost. */
    openFromNotice(name) { if (!hasUnsaved) show([HOME, { name, params: {} }]); },
    /** Opens a menu screen and removes all others. */
    goTo: (name, params = {}) => show([{ name, params }]),
    /** The same as leave(), but asks first if something is typed and not saved. */
    back(count = 1) {
      if (store.get().isAsking) store.change({ isAsking: false });
      else if (hasUnsaved) store.change({ isAsking: true });
      else leave(count);
    },
    /** Tells that the top card has something typed but not saved. */
    setUnsaved(value) { hasUnsaved = value; },
    stay() { store.change({ isAsking: false }); },
    /** The login page has no cards. `close` shuts its open form (forgot PIN, new shop), null if none is open. */
    setLoginForm(close) { closeLoginForm = close; },
    /** Back button of the phone before the login: shuts the open form, otherwise leaves the app. */
    backBeforeLogin() {
      if (closeLoginForm) closeLoginForm();
      else onLeave();
    },
  };
}
