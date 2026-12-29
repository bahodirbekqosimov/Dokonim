// Notifications of the phone: in the morning about debts whose day has come, at once about goods that are running out.
// The app counts them while it is open. The phone keeps the plan and shows it also when the app is closed.
import { loadDebts } from 'core/data/ledger.js';
import { debtNotices, lowGoodsNotice } from 'core/data/notices.js';
import { today } from 'core/dates.js';
import { createTranslator, loadDictionary } from 'core/texts/translate.js';
import { allowNotices, areNoticesAllowed, planNotices, showNotice } from './platform/device.js';
import { onPhone } from './platform/phone.js';

// One sale writes several records, so the count starts when nothing has changed for this time.
const QUIET_TIME = 3000;
// Only these tables change the notifications. A table without news stays the same object after a sync.
const WATCHED = ['settings', 'branches', 'customers', 'plans', 'payments', 'sales', 'returns', 'items'];

/** Counts again after every change of the shop and gives the result to the phone. */
export function startNotices(app) {
  let counted = [];
  let timer = null;

  /** Everything that changes the notifications. */
  const inputs = () => {
    const { tables, session, language, notices, isLocked } = app.store.get();
    return [...WATCHED.map((name) => tables[name]), session?.user.id, language, notices.isOn, isLocked];
  };

  /** True if notifications may be shown. The person is asked only once, and not on the page with the PIN. */
  async function isAllowed() {
    const { notices, isLocked } = app.store.get();
    if (areNoticesAllowed()) return true;
    if (notices.wasAsked || isLocked) return false;
    app.choose('notices', { ...notices, wasAsked: true });
    return allowNotices();
  }

  async function count() {
    timer = null;
    counted = inputs();
    const { tables, session, language, notices } = app.store.get();
    if (!session || !language || !notices.isOn) return planNotices([], {});
    const t = createTranslator(language, await loadDictionary(language));
    const debts = debtNotices({ tables, debts: loadDebts(tables, today()), day: today() }, t);
    planNotices(debts.map((one) => ({ ...one, kind: 'debts' })),
      { debts: t('Qarz va eslatmalar'), goods: t('Kam qolgan tovar') });
    const { ids, notice } = lowGoodsNotice({ tables, known: notices.toldGoods }, t);
    if (debts.length + ids.length > 0 && !(await isAllowed())) return undefined;
    if (notice) showNotice('goods', notice);
    if (ids.join() === notices.toldGoods.join()) return undefined;
    return app.choose('notices', { ...app.store.get().notices, toldGoods: ids });
  }

  /** Starts the count a little later if something has changed. */
  function plan() {
    const now = inputs();
    if (now.every((value, index) => value === counted[index])) return;
    clearTimeout(timer);
    timer = setTimeout(count, QUIET_TIME);
  }

  app.store.listen(plan);
  // The phone may close the app at any moment after this, so the count does not wait.
  onPhone('sleep', () => {
    if (timer === null) return;
    clearTimeout(timer);
    count();
  });
  plan();
}
