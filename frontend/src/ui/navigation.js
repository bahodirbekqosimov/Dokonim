// Which screen is open. Screens lie on each other like cards: "Back" takes the top one away.
// The phone's own Back button does the same, through the history of the browser.
import { createStore } from '../core/store.js';

/** Creates the navigation. A card is {name, params}; the first card is one of the menu screens. */
export function createNavigation() {
  const store = createStore({ cards: [{ name: 'home', params: {} }], isAsking: false });
  let hasUnsaved = false;

  const cards = () => store.get().cards;
  const show = (next) => {
    hasUnsaved = false;
    store.change({ cards: next, isAsking: false });
  };

  /** Opens a screen on top of the others. */
  function open(name, params = {}) {
    window.history.pushState({ depth: cards().length + 1 }, '');
    show([...cards(), { name, params }]);
  }

  /** Changes the top card, for example the form becomes its result. */
  function replace(name, params = {}) {
    show([...cards().slice(0, -1), { name, params }]);
  }

  /** Opens a menu screen and removes all others. "Back" from it leads to the home screen. */
  function goTo(name, params = {}) {
    const isFromHome = cards().length === 1 && cards()[0].name === 'home';
    if (isFromHome && name !== 'home') window.history.pushState({ depth: 1 }, '');
    else window.history.replaceState({ depth: 1 }, '');
    show([{ name, params }]);
    window.scrollTo(0, 0);
  }

  /** Goes back by one card or more. If something is typed but not saved, asks first. */
  function back(count = 1) {
    if (hasUnsaved) store.change({ isAsking: true });
    else window.history.go(-count);
  }

  /** Runs when the browser went back, by our button or by the phone's one. */
  function onPop(event) {
    const depth = event.state?.depth ?? 1;
    if (hasUnsaved) {
      // Stay here: put the removed step of the history back and ask.
      window.history.pushState({ depth: cards().length }, '');
      store.change({ isAsking: true });
    } else if (depth > cards().length) {
      window.history.back(); // a step of a page that is closed already
    } else if (depth < cards().length) {
      show(cards().slice(0, depth));
    } else if (cards()[0].name !== 'home') {
      show([{ name: 'home', params: {} }]);
    }
  }
  window.addEventListener('popstate', onPop);

  return {
    store, open, replace, goTo, back,
    /** Tells that the top card has something typed but not saved. */
    setUnsaved(value) { hasUnsaved = value; },
    stay() { store.change({ isAsking: false }); },
    leave() {
      hasUnsaved = false;
      store.change({ isAsking: false });
      window.history.back();
    },
  };
}
