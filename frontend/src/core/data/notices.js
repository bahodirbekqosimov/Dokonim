// What the phone tells by itself: debts whose day has come and goods that are running out.
// The texts are made beforehand, so the phone can show them also when the app is closed.
import { addDays } from '../dates.js';
import { payBy } from '../rules/debt.js';
import { money, number, quantity } from '../texts/format.js';
import { lowItems } from './goods.js';
import { wasRemindedToday } from './reminders.js';
import { activeRows, shopSettings } from './tables.js';

const MORNING = '09:00:00+05:00'; // nine o'clock in Tashkent
const MOST_LINES = 5; // more names do not fit into a notification, the rest is only counted

/** Open debts by the day when they should be paid: Map(day -> Map(customer -> sum)). */
function sumsByDay(tables, debts, reminderDays) {
  const byDay = new Map();
  const add = (day, customer, sum) => {
    if (!byDay.has(day)) byDay.set(day, new Map());
    const people = byDay.get(day);
    people.set(customer, (people.get(customer) ?? 0) + sum);
  };
  for (const [customerId, { branches }] of debts) {
    const customer = tables.customers.get(customerId);
    if (!customer) continue;
    for (const { ordinary, plans } of branches.values()) {
      for (const part of ordinary.open) add(payBy(part, reminderDays), customer, part.left);
      for (const { state } of plans) {
        for (const row of state.rows) {
          if (row.status !== 'paid') add(row.due, customer, row.amount - row.paid);
        }
      }
    }
  }
  return byDay;
}

/** The first lines of a list. `restText(count)` tells how many did not fit. */
function shorten(lines, restText) {
  if (lines.length <= MOST_LINES) return lines;
  return [...lines.slice(0, MOST_LINES), restText(lines.length - MOST_LINES)];
}

/** Title and text about the people whose day has come. `late` is how many others are already late. */
function debtText(people, late, t) {
  const sorted = [...people].sort(([, one], [, two]) => two - one);
  const total = sorted.reduce((sum, [, left]) => sum + left, 0);
  const isOne = sorted.length === 1;
  const lines = sorted.map(([customer, left]) => `${customer.name}: ${number(left)}`);
  return {
    title: isOne ? t('Bugun qarz muddati keldi: {name}', { name: sorted[0][0].name })
      : t('Bugun {count} kishining qarz muddati keldi', { count: sorted.length }),
    text: [
      isOne ? money(total, t) : `${t('Jami')}: ${money(total, t)}`,
      ...(isOne ? [] : shorten(lines, (count) => t('va yana {count} kishi', { count }))),
      late > 0 ? t("Muddati o'tganlar: {count} kishi", { count: late }) : '',
    ].filter(Boolean).join('\n'),
  };
}

/**
 * Morning notifications for the next days: [{at, title, text}], `at` is the moment in milliseconds.
 * A day when nobody has to pay has none. Who was already reminded today is left out.
 */
export function debtNotices({ tables, debts, day, days = 30 }, t) {
  const byDay = sumsByDay(tables, debts, shopSettings(tables).reminder_days);
  const late = new Set();
  for (const [one, people] of byDay) {
    if (one < day) for (const customer of people.keys()) late.add(customer);
  }
  const notices = [];
  for (let count = 0; count < days; count += 1) {
    const morning = addDays(day, count);
    const all = byDay.get(morning) ?? new Map();
    const people = [...all].filter(([customer]) => count > 0 || !wasRemindedToday(customer, day));
    if (people.length > 0) {
      const names = new Set(people.map(([customer]) => customer));
      const others = [...late].filter((customer) => !names.has(customer)).length;
      notices.push({ at: Date.parse(`${morning}T${MORNING}`), ...debtText(people, others, t) });
    }
    for (const customer of all.keys()) late.add(customer);
  }
  return notices;
}

/**
 * A notification about goods that have just become few: {ids, notice}.
 * `known` are the goods the phone has already told about, `ids` are all that are few now.
 */
export function lowGoodsNotice({ tables, known }, t) {
  const branches = activeRows(tables, 'branches');
  const low = branches.flatMap((branch) => lowItems(tables, branch.id).map(({ item, name }) => ({
    id: item.id, name: branches.length > 1 ? `${name} (${branch.name})` : name,
    left: `${quantity(item.stock)} ${t(item.unit)}`,
  })));
  const ids = low.map(({ id }) => id);
  const fresh = low.filter(({ id }) => !known.includes(id));
  if (fresh.length === 0) return { ids, notice: null };
  const isOne = fresh.length === 1;
  const lines = fresh.map(({ name, left }) => `${name}: ${left}`);
  return {
    ids,
    notice: {
      title: isOne ? t('Mol tugayapti: {name}', { name: fresh[0].name })
        : t('{count} xil mol tugayapti', { count: fresh.length }),
      text: [
        ...(isOne ? [`${t('Qoldiq')}: ${fresh[0].left}`] : shorten(lines, (count) => t('va yana {count} xil', { count }))),
        low.length > fresh.length ? t('Jami kam qolgan: {count} xil', { count: low.length }) : '',
      ].filter(Boolean).join('\n'),
    },
  };
}
