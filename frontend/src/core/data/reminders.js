// Who must pay today and who is late. The same rules as services/reminders.py in the backend.
import { addDays, daysBetween, localDay } from '../dates.js';

const ORDER = { late: 0, today: 1, tomorrow: 2, no_date: 3 };

/** Name for a due date: late, today, tomorrow, or null if it is far away. */
function dueStatus(daysLate) {
  if (daysLate > 0) return 'late';
  if (daysLate === 0) return 'today';
  return daysLate === -1 ? 'tomorrow' : null;
}

/** Sum of the open parts. */
function sumLeft(parts) {
  return parts.reduce((sum, part) => sum + part.left, 0);
}

/** The most urgent ordinary debt of a customer in one branch, or null. */
function ordinaryReminder(open, day, reminderDays) {
  const dated = open.filter((part) => part.due);
  if (dated.length > 0) {
    const firstDue = dated.map((part) => part.due).sort()[0];
    const daysLate = daysBetween(firstDue, day);
    const status = dueStatus(daysLate);
    if (status) {
      const amount = sumLeft(dated.filter((part) => part.due <= addDays(day, 1)));
      return { status, days: Math.max(0, daysLate), due: firstDue, amount };
    }
  }
  const old = open.filter((part) => !part.due && daysBetween(part.day, day) >= reminderDays);
  if (old.length === 0) return null;
  const firstDay = old.map((part) => part.day).sort()[0];
  return { status: 'no_date', days: daysBetween(firstDay, day), due: null, amount: sumLeft(old) };
}

/** The first unpaid month of a plan, if its day has come, or null. */
function planReminder(state, day) {
  const month = state.rows.find((row) => row.status !== 'paid');
  if (!month) return null;
  const daysLate = daysBetween(month.due, day);
  const status = dueStatus(daysLate);
  if (!status) return null;
  // Late months are asked for together with today's month.
  const amount = status === 'tomorrow' ? month.amount - month.paid : state.late + state.today;
  return { status, days: Math.max(0, daysLate), due: month.due, amount };
}

/** Customers to remind: late first, then today, tomorrow and old debts without a date. */
export function listReminders(tables, debts, day, reminderDays, branchId = null) {
  const found = [];
  for (const [customerId, money] of debts) {
    const customer = tables.customers.get(customerId);
    if (!customer) continue;
    for (const [branch, debt] of money.branches) {
      if (branchId && branch !== branchId) continue;
      const reminders = [
        { kind: 'debt', reminder: ordinaryReminder(debt.ordinary.open, day, reminderDays) },
        ...debt.plans.map(({ plan, state }) =>
          ({ kind: 'plan', plan, reminder: planReminder(state, day) })),
      ];
      for (const { kind, plan, reminder } of reminders) {
        if (reminder) found.push({ customer, kind, plan, ...reminder });
      }
    }
  }
  return found.sort((one, two) => ORDER[one.status] - ORDER[two.status]
    || two.days - one.days || two.amount - one.amount);
}

/** True if this customer was already reminded today. */
export function wasRemindedToday(customer, day) {
  return Boolean(customer.reminded_at) && localDay(customer.reminded_at) === day;
}

/** How many customers have a reminder of this kind. */
export function countPeople(reminders, status) {
  const chosen = reminders.filter((reminder) => reminder.status === status);
  return new Set(chosen.map((reminder) => reminder.customer.id)).size;
}
