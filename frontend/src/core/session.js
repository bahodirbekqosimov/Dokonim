// Who is logged in on this phone: login, opening a shop, PIN lock and logout.

const LOCK_TRIES = 5;
const FIRST_WAIT = 60 * 1000;

/**
 * Creates the session part. `values` keeps small things on the phone (get, set),
 * `makeSalt()` returns a random text.
 */
export function createSession({ api, store, values, copy, hashPin, makeSalt, deviceName }) {
  /** Saves the login and opens the shop. */
  async function enter(answer, pin) {
    const session = { access: answer.access_token, refresh: answer.refresh_token,
      user: answer.user, account: answer.account };
    await values.set('session', session);
    await rememberPin(pin);
    await copy.setPerson(session.user, values.get('rows_of'));
    store.change({ session, isLocked: false, me: null });
  }

  /** Keeps only a hash of the PIN, to check it without internet. */
  async function rememberPin(pin) {
    const salt = makeSalt();
    await values.set('pin', { salt, hash: hashPin(pin, salt), tries: 0, waitUntil: 0 });
  }

  /** Logs in with a phone number and a PIN. */
  async function login(phone, pin) {
    await enter(await api.post('/auth/login', { phone, pin, device: deviceName }), pin);
  }

  /** Asks the administrator for a new PIN. The server never tells whether it knows the number. */
  async function forgotPin(phone) {
    await api.post('/auth/forgot-pin', { phone });
  }

  /** Opens a new shop with an invite code. */
  async function signup(form) {
    await enter(await api.post('/auth/signup', { ...form, device: deviceName }), form.pin);
  }

  /** Opens the lock. Returns {ok} or {ok: false, waitSeconds}. Works without internet. */
  async function unlock(pin) {
    const saved = values.get('pin');
    const waitSeconds = Math.ceil((saved.waitUntil - Date.now()) / 1000);
    if (waitSeconds > 0) return { ok: false, waitSeconds };
    if (hashPin(pin, saved.salt) === saved.hash) {
      await values.set('pin', { ...saved, tries: 0, waitUntil: 0 });
      store.change({ isLocked: false });
      return { ok: true };
    }
    const tries = saved.tries + 1;
    // After every 5 wrong PINs the wait is twice as long.
    const rounds = Math.floor(tries / LOCK_TRIES);
    const wait = tries % LOCK_TRIES === 0 ? FIRST_WAIT * 2 ** (rounds - 1) : 0;
    await values.set('pin', { ...saved, tries, waitUntil: Date.now() + wait });
    return { ok: false, waitSeconds: Math.ceil(wait / 1000) };
  }

  /** Forgets the login. Waiting records stay on the phone until this person logs in again. */
  async function forget() {
    await values.set('session', null);
    await values.set('pin', null);
    store.change({ session: null, me: null, isLocked: false });
  }

  /** Logs out also on the server, if there is internet. */
  async function logout() {
    try {
      await api.post('/auth/logout');
    } catch {
      // Without internet the login ends on this phone only.
    }
    await forget();
  }

  /** Changes one's own PIN. Other phones are logged out by the server. */
  async function changePin(oldPin, newPin) {
    await api.post('/auth/pin', { old_pin: oldPin, new_pin: newPin });
    await rememberPin(newPin);
  }

  /** Downloads who I am, until when the shop is paid and the branches. */
  async function loadMe() {
    const me = await api.get('/me');
    const session = { ...store.get().session, user: me.user, account: me.account };
    await values.set('session', session);
    await values.set('me', me);
    store.change({ me, session });
  }

  return { login, forgotPin, signup, unlock, forget, logout, changePin, loadMe };
}
