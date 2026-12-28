// Rules of the shop's subscription. The server counts the same way (contract/subscription.json).
import { addMonths } from '../dates.js';

const GRACE_DAYS = 5;

/** In how many days an unpaid shop stops writing. `passed` is how many days ago the paid time ended. */
export function daysUntilStop(passed) {
  return Math.max(0, GRACE_DAYS + 1 - passed);
}

/**
 * The last paid day after a payment made on `day`. `until` is the last paid day now, or null.
 * An early payment keeps the remaining days, a late one starts from its own day.
 */
export function endAfterPayment(until, day, months) {
  return addMonths(until && until > day ? until : day, months);
}
