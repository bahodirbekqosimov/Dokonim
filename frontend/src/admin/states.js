// What the panel says about a shop: the state of its subscription and what the administrator should do.
import { addDays, daysBetween, localDay } from '../core/dates.js';
import { daysUntilStop } from '../core/rules/subscription.js';

/** After so many days without a new record the owner probably stopped using the app. */
const QUIET_DAYS = 7;
/** Backups are made every night, so an older one means a problem on the server. */
const BACKUP_DAYS = 2;

/** All states of a shop in the order of the filters. `tone` is the colour of the mark. */
export const STATES = {
  paid: { label: "To'langan", tone: 'good' },
  trial: { label: 'Sinov', tone: 'info' },
  ending: { label: 'Tugayapti', tone: 'warn' },
  grace: { label: "Muddati o'tgan", tone: 'bad' },
  stopped: { label: "Faqat o'qiydi", tone: 'bad' },
  free: { label: 'Bepul', tone: 'plain' },
  blocked: { label: 'Bloklangan', tone: 'dark' },
  deleted: { label: "O'chirilgan", tone: 'dark' },
};

/** Name of the shop's state, see STATES. */
export function stateOf(shop) {
  if (shop.deleted_at) return 'deleted'; // the server calls it blocked too, because nobody can log in
  if (shop.is_blocked) return 'blocked';
  const { state } = shop.subscription;
  if (state === 'active') return shop.has_paid ? 'paid' : 'trial';
  return state === 'read_only' ? 'stopped' : state;
}

/** How many days nobody wrote anything in the shop. A new shop is counted from its first day. */
export function quietDays(shop, day) {
  return daysBetween(localDay(shop.last_change_at ?? shop.created_at), day);
}

/** True if the shop works, but nobody has used it for a week. */
export function isQuiet(shop, day) {
  return !shop.is_blocked && quietDays(shop, day) >= QUIET_DAYS;
}

/** True if the shop waits for a payment now. */
export const mustPay = (shop) => ['ending', 'grace', 'stopped'].includes(stateOf(shop));

/** True if the owner asked for a new PIN on the login page. */
export const asksPin = (shop) => Boolean(shop.pin_asked_at) && !shop.is_blocked;

/** True if last night's backup of the shop was not made. A shop opened today has none yet, a deleted one needs none. */
export function lacksBackup(shop, day) {
  if (shop.deleted_at) return false;
  const limit = addDays(day, -BACKUP_DAYS);
  if (localDay(shop.created_at) > limit) return false;
  return !shop.last_backup_at || localDay(shop.last_backup_at) < limit;
}

/** The place of a shop in the list "to do today": the smaller, the more urgent. */
function urgency(shop) {
  if (asksPin(shop)) return 0; // the owner cannot open the app at all
  const { days } = shop.subscription;
  // Shops that stop soon are first, then those that end soon, then the stopped and the quiet ones.
  return { grace: daysUntilStop(days), ending: 10 + days, stopped: 100 + days }[stateOf(shop)] ?? 1000;
}

/** Shops that need the administrator today, the most urgent first. */
export function shopsToCall(shops, day) {
  return shops.filter((shop) => asksPin(shop) || mustPay(shop) || isQuiet(shop, day))
    .sort((one, two) => urgency(one) - urgency(two));
}

/** Shops without the deleted ones. */
export const existingShops = (shops) => shops.filter((shop) => !shop.deleted_at);

/** Shops for the list: those that wait for a payment first, then by name. */
export function sortShops(shops) {
  const place = (shop) => (asksPin(shop) || mustPay(shop) ? urgency(shop) : 1000);
  return [...shops].sort((one, two) => place(one) - place(two) || one.name.localeCompare(two.name));
}
