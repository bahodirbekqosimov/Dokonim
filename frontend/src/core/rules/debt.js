// Debt rules. The backend has the same rules; both pass contract/debt.json.
import { addDays } from '../dates.js';

const GRACE_DAYS = 7;

/**
 * Closes the oldest debts first. Extra money waits for the next debt.
 * Events are {day, amount, due} in time order: plus = took on credit, minus = paid or returned.
 */
export function splitDebt(events) {
  const open = [];
  const closed = [];
  let overpaid = 0;
  for (const event of events) {
    if (event.amount > 0) {
      open.push({ day: event.day, left: event.amount, due: event.due ?? null, closedOn: null });
    } else {
      overpaid -= event.amount;
    }
    while (open.length > 0 && overpaid > 0) {
      const part = open[0];
      const used = Math.min(part.left, overpaid);
      part.left -= used;
      overpaid -= used;
      if (part.left === 0) {
        part.closedOn = event.day;
        closed.push(open.shift());
      }
    }
  }
  const debt = open.reduce((sum, part) => sum + part.left, 0);
  return { open, closed, overpaid, debt };
}

/** The day when a debt should be paid. Without a due date: sale day + reminder days. */
export function payBy(part, reminderDays) {
  return part.due ?? addDays(part.day, reminderDays);
}

/** Payment habit: none, green, yellow or red. Only for the shop's own screens. */
export function rateCustomer(states, today, reminderDays) {
  const isLate = (part) =>
    (part.closedOn ?? today) > addDays(payBy(part, reminderDays), GRACE_DAYS);
  const closed = states.flatMap((state) => state.closed);
  const lateOpen = states.flatMap((state) => state.open).filter(isLate);
  const late = lateOpen.length + closed.filter(isLate).length;
  const total = closed.length + lateOpen.length;
  if (total === 0) return 'none';
  if (late === 0) return 'green';
  return late * 3 <= total ? 'yellow' : 'red';
}
