// Instalment plan rules (no interest). The backend has the same rules; both pass contract/plan.json.
import { addMonths } from '../dates.js';

/** Splits a sum into months, rounded up to 1000. The last month takes the rest. */
export function makeSchedule(amount, months, first) {
  const monthly = Math.ceil(amount / (months * 1000)) * 1000;
  const rows = [];
  let left = amount;
  for (let number = 0; number < months && left > 0; number += 1) {
    const part = number === months - 1 ? left : Math.min(monthly, left);
    rows.push([addMonths(first, number), part]);
    left -= part;
  }
  return rows;
}

/** Status of one month: paid, late, today or waiting. */
function monthStatus(due, amount, paid, today) {
  if (paid >= amount) return 'paid';
  if (due < today) return 'late';
  return due === today ? 'today' : 'waiting';
}

/** Fills the months with payments in order and counts what is left, late and due today. */
export function planState(schedule, paid, today) {
  let money = paid;
  const rows = schedule.map(([due, amount]) => {
    const got = Math.min(amount, money);
    money -= got;
    return { due, amount, paid: got, status: monthStatus(due, amount, got, today) };
  });
  const unpaid = (chosen) => chosen.reduce((sum, row) => sum + row.amount - row.paid, 0);
  return {
    rows,
    left: unpaid(rows),
    late: unpaid(rows.filter((row) => row.status === 'late')),
    today: unpaid(rows.filter((row) => row.status === 'today')),
    overpaid: money,
  };
}
