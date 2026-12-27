// Gives every screen the same tools: data of the shop, actions, texts and navigation.
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { loadDebts } from '../core/data/ledger.js';
import { activeRows, remember, shopSettings } from '../core/data/tables.js';
import { today } from '../core/dates.js';
import { createTranslator, LANGUAGES, loadDictionary } from '../core/texts/translate.js';

const ShopContext = createContext(null);
const debtsOf = remember(loadDebts);
const branchesOf = remember((tables) => activeRows(tables, 'branches')
  .sort((one, two) => one.created_at.localeCompare(two.created_at)));

/** The function t() of the chosen language. The dictionary is loaded when it is needed. */
function useTranslator(language) {
  const [loaded, setLoaded] = useState({ language: 'uz', dictionary: {} });
  useEffect(() => {
    let isActual = true;
    loadDictionary(language).then((dictionary) => {
      if (isActual) setLoaded({ language, dictionary });
    });
    const { page } = LANGUAGES.find(({ code }) => code === language);
    document.documentElement.lang = page;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    return () => { isActual = false; };
  }, [language]);
  return useMemo(() => createTranslator(loaded.language, loaded.dictionary), [loaded]);
}

/** Wraps the whole app. `show(text)` puts a short message on the screen for two seconds. */
export function ShopProvider({ app, nav, children }) {
  const state = useSyncExternalStore(app.store.listen, app.store.get);
  const { cards, isAsking } = useSyncExternalStore(nav.store.listen, nav.store.get);
  const t = useTranslator(state.language ?? 'uz');
  const [message, setMessage] = useState(null);
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(null), 2200);
    return () => clearTimeout(timer);
  }, [message]);
  const value = {
    app, nav, state, t, cards, isAsking, message,
    show: (text) => setMessage({ text }),
  };
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

/** Tools for a screen. Works also before the login: then there is no user and no branch. */
export function useShop() {
  const shop = useContext(ShopContext);
  const { app, state } = shop;
  const { tables, session } = state;
  const day = today();
  const branches = branchesOf(tables);
  const user = session?.user ?? null;
  const isOwner = user?.role === 'owner';
  return {
    ...shop, tables, day, user, isOwner,
    seesCost: isOwner || Boolean(user?.can_see_cost),
    settings: shopSettings(tables),
    branches, branch: branches.find((branch) => branch.id === state.branchId) ?? branches[0],
    debts: debtsOf(tables, day),
    act: app.act, newId: app.newId,
    /** Name of the person who made a record. */
    personName: (id) => tables.users.get(id)?.name ?? '',
    /** Name of a branch by its id. */
    branchName: (id) => tables.branches.get(id)?.name ?? '',
  };
}
