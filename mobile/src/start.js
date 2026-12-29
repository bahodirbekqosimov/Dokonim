// Connects the app core to the phone and opens the shop saved on it.
import { createApp } from 'core/app.js';
import { shopSettings } from 'core/data/tables.js';
import { startNotices } from './notices.js';
import { createPhonePlatform, onPhone } from './platform/phone.js';
import { createNavigation } from './ui/navigation.js';

const AWAY_TIME = 5 * 60 * 1000;

/** Locks the shop when nobody used the phone for some minutes. */
function lockWhenAway(app) {
  let leftAt = Date.now();
  onPhone('sleep', () => { leftAt = Date.now(); });
  onPhone('wake', () => {
    if (Date.now() - leftAt > AWAY_TIME && shopSettings(app.store.get().tables).pin_lock) app.lock();
  });
}

/** After a logout the next person starts from the home page. */
function goHomeAfterLogout(app, nav) {
  let wasInside = Boolean(app.store.get().session);
  app.store.listen(() => {
    const isInside = Boolean(app.store.get().session);
    if (wasInside && !isInside) nav.goTo('home');
    wasInside = isInside;
  });
}

/** A pressed notification opens its page: goods that are running out, or people to remind. */
function openPressedNotice(app, nav, kind) {
  if (app.store.get().session) nav.openFromNotice(kind === 'goods' ? 'lowGoods' : 'reminders');
}

/** Reads the phone's memory and returns {app, nav}. The shop opens also without internet. */
export async function startShop() {
  const app = createApp(createPhonePlatform());
  await app.start();
  lockWhenAway(app);
  const nav = createNavigation({ onLeave: () => NativeModules.Phone.leave() });
  goHomeAfterLogout(app, nav);
  onPhone('back', () => {
    const { session, isLocked } = app.store.get();
    if (session && !isLocked) nav.back();
    else nav.backBeforeLogin();
  });
  onPhone('notice', (kind) => openPressedNotice(app, nav, kind));
  if (lynx.__globalProps.notice) openPressedNotice(app, nav, lynx.__globalProps.notice);
  startNotices(app);
  return { app, nav };
}
