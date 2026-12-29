// Joins all parts of the app without screens. The website and the Android app both start it.
import { createApi } from './api.js';
import { createCopy } from './data/copy.js';
import { emptyTables, shopSettings } from './data/tables.js';
import { nowIso } from './dates.js';
import { hashPin } from './hash.js';
import { makeUuid } from './ids.js';
import { createSession } from './session.js';
import { createStore } from './store.js';
import { createSync } from './sync.js';

const SYNC_EVERY = 60 * 1000;

const FIRST_STATE = {
  isLoaded: false, session: null, me: null, isLocked: false, tables: emptyTables(), queue: [],
  sync: { isRunning: false, lastTime: null, error: null }, rejected: 0, branchId: null,
  language: null, look: { theme: 'auto', isBig: false }, baskets: {},
  // Notifications of the Android app. `toldGoods` are the products it has already told about.
  notices: { isOn: true, wasAsked: false, toldGoods: [] },
};

/** Small values kept in memory and on the phone at the same time. */
function createValues(storage) {
  let values = {};
  return {
    load: (saved) => { values = saved; },
    get: (name) => values[name] ?? null,
    set(name, value) {
      values = { ...values, [name]: value };
      return storage.setValue(name, value);
    },
  };
}

/**
 * Creates the app. The platform gives: apiUrl, fetch, storage, randomBytes, deviceName
 * and onWake(callback), which calls back when the app is opened again or the internet returns.
 * It may also give its own faster hashPin; the result must be the same.
 */
export function createApp(platform) {
  const { storage, apiUrl, fetch, randomBytes, deviceName, onWake } = platform;
  const store = createStore(FIRST_STATE);
  const values = createValues(storage);
  const newId = () => makeUuid(randomBytes);

  /** Saves the renewed token. */
  function setAccess(access) {
    const session = { ...store.get().session, access };
    store.change({ session });
    values.set('session', session);
  }

  const api = createApi({
    baseUrl: apiUrl, fetch,
    tokens: { get: () => store.get().session ?? {}, setAccess },
    onLoggedOut: () => session.forget(),
  });
  const copy = createCopy({ storage, onChange: (fields) => store.change(fields) });
  const session = createSession({ api, store, values, copy, deviceName, makeSalt: newId,
    hashPin: platform.hashPin ?? hashPin });
  const sync = createSync({
    api, data: copy,
    onState: (fields) => {
      store.change({ sync: { ...store.get().sync, ...fields } });
      if (fields.lastTime) values.set('last_sync', fields.lastTime);
    },
    onRejected: (count) => store.change({ rejected: store.get().rejected + count }),
  });

  /** Sends and downloads news if someone is logged in. */
  async function syncNow() {
    if (!store.get().session) return;
    await sync.run();
    if (!store.get().sync.error) await session.loadMe().catch(() => {});
  }

  /** Writes a record: first to the phone, then to the server when there is internet. */
  async function act(name, data) {
    await copy.addAction({ op: newId(), action: name, data, made_at: nowIso() });
    sync.run();
  }

  /** Reads everything saved on the phone. The shop opens even without internet. */
  async function start() {
    values.load(await copy.load());
    const savedSession = values.get('session');
    if (savedSession) await copy.setPerson(savedSession.user, values.get('rows_of'));
    store.change({
      isLoaded: true, session: savedSession, me: values.get('me'),
      isLocked: Boolean(savedSession && values.get('pin')) && shopSettings(store.get().tables).pin_lock,
      language: values.get('language'), look: values.get('look') ?? FIRST_STATE.look,
      branchId: values.get('branch_id'), baskets: values.get('baskets') ?? {},
      notices: values.get('notices') ?? FIRST_STATE.notices,
      sync: { ...FIRST_STATE.sync, lastTime: values.get('last_sync') },
    });
    onWake(syncNow);
    setInterval(syncNow, SYNC_EVERY);
    syncNow();
  }

  /** Closes the app with the PIN if the shop wants it. */
  function lock() {
    if (store.get().session && values.get('pin')) store.change({ isLocked: true });
  }

  /** Remembers a choice of this phone: language, look, branch or notifications. */
  function choose(name, value) {
    const names = { language: 'language', look: 'look', branchId: 'branch_id', notices: 'notices' };
    store.change({ [name]: value });
    return values.set(names[name], value);
  }

  /** Saves the open basket of a branch, so it is not lost when the phone turns off. */
  function setBasket(branchId, lines) {
    const baskets = { ...store.get().baskets, [branchId]: lines };
    store.change({ baskets });
    return values.set('baskets', baskets);
  }

  return { store, api, session, start, act, syncNow, newId, choose, setBasket, lock };
}
