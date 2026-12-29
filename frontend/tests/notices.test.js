// Notifications of the Android app: who is named, on which morning, and when goods are told about.
import { describe, expect, test } from 'vitest';
import { loadDebts } from '../src/core/data/ledger.js';
import { debtNotices, lowGoodsNotice } from '../src/core/data/notices.js';
import { emptyTables } from '../src/core/data/tables.js';

const DAY = '2026-12-29';
const t = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
const clean = (text) => text.replace(/\u00a0/g, ' ');

/** Tables from short lists: shop({customers: [...], sales: [...]}). */
function shop(rows) {
  const tables = emptyTables();
  const all = { branches: [{ id: 'one', name: 'Markaz' }], ...rows };
  for (const [name, list] of Object.entries(all)) for (const row of list) tables[name].set(row.id, row);
  return tables;
}

/** A credit sale of a customer. */
const lend = (id, customer, credit, day, due = null) =>
  ({ id, customer_id: customer, branch_id: 'one', credit, due_date: due, happened_at: `${day}T10:00:00Z`, lines: [] });

/** Morning notifications in a short form: [["2026-12-29T04:00:00.000Z", title, text]]. */
function mornings(tables, days = 30) {
  return debtNotices({ tables, debts: loadDebts(tables, DAY), day: DAY, days }, t)
    .map(({ at, title, text }) => [new Date(at).toISOString(), title, clean(text)]);
}

const PEOPLE = [{ id: 'ali', name: 'Ali' }, { id: 'vali', name: 'Vali' }, { id: 'olim', name: 'Olim' }];

describe('debts in the morning', () => {
  test('comes at nine on the day of the debt, with the sums and the number of late people', () => {
    const tables = shop({ customers: PEOPLE, sales: [
      lend('a', 'ali', 50000, '2026-12-20', DAY), lend('b', 'vali', 20000, '2026-12-21', DAY),
      lend('c', 'olim', 7000, '2026-12-01', '2026-12-25'), lend('d', 'ali', 9000, '2026-12-22', '2026-12-31')] });
    expect(mornings(tables)).toEqual([
      ['2026-12-29T04:00:00.000Z', 'Bugun 2 kishining qarz muddati keldi',
        "Jami: 70 000 so'm\nAli: 50 000\nVali: 20 000\nMuddati o'tganlar: 1 kishi"],
      ['2026-12-31T04:00:00.000Z', 'Bugun qarz muddati keldi: Ali', "9 000 so'm\nMuddati o'tganlar: 2 kishi"],
    ]);
  });
  test('a debt without a date comes after the days from the settings, a paid one never', () => {
    const tables = shop({ customers: PEOPLE, settings: [{ id: 's', reminder_days: 7 }],
      sales: [lend('a', 'ali', 50000, '2026-12-25'), lend('b', 'vali', 20000, '2026-12-25')],
      payments: [{ id: 'p', customer_id: 'vali', branch_id: 'one', amount: 20000, happened_at: '2026-12-26T10:00:00Z' }] });
    expect(mornings(tables)).toEqual([['2027-01-01T04:00:00.000Z', 'Bugun qarz muddati keldi: Ali', "50 000 so'm"]]);
  });
  test('every month of an instalment plan has its own morning', () => {
    const tables = shop({ customers: PEOPLE, sales: [lend('a', 'ali', 300000, '2026-12-05')],
      plans: [{ id: 'p', sale_id: 'a', customer_id: 'ali', branch_id: 'one',
        schedule: [['2027-01-05', 150000], ['2027-02-05', 150000]] }] });
    expect(mornings(tables, 60).map(([at, , text]) => [at.slice(0, 10), text]))
      .toEqual([['2027-01-05', "150 000 so'm"], ['2027-02-05', "150 000 so'm"]]);
  });
  test('who was reminded today is left out, and a long list is cut', () => {
    const many = Array.from({ length: 8 }, (_, index) => ({ id: `c${index}`, name: `Mijoz ${index}`,
      reminded_at: index === 0 ? `${DAY}T03:00:00Z` : null }));
    const tables = shop({ customers: many, sales: many.map(({ id }, index) => lend(id, id, 1000 * (index + 1), '2026-12-20', DAY)) });
    const [[, title, text]] = mornings(tables);
    expect(title).toBe('Bugun 7 kishining qarz muddati keldi');
    expect(text.split('\n')).toEqual(["Jami: 35 000 so'm", 'Mijoz 7: 8 000', 'Mijoz 6: 7 000', 'Mijoz 5: 6 000',
      'Mijoz 4: 5 000', 'Mijoz 3: 4 000', 'va yana 2 kishi']);
  });
});

describe('goods that are running out', () => {
  const item = (id, name, stock, minimum) =>
    ({ id, name, stock, min_stock: minimum, unit: 'kg', branch_id: 'one', parent_id: null, tracks_stock: true });

  test('tells once about every product, and again only after it was filled up', () => {
    const tables = shop({ items: [item('a', 'Shakar', 3, 5), item('b', 'Un', 20, 10), item('c', 'Tuz', 0, 0)] });
    const first = lowGoodsNotice({ tables, known: [] }, t);
    expect(first).toEqual({ ids: ['a'], notice: { title: 'Mol tugayapti: Shakar', text: 'Qoldiq: 3 kg' } });
    expect(lowGoodsNotice({ tables, known: first.ids }, t).notice).toBe(null);

    tables.items.set('b', item('b', 'Un', 9.5, 10));
    expect(lowGoodsNotice({ tables, known: ['a'] }, t)).toEqual({ ids: ['a', 'b'],
      notice: { title: 'Mol tugayapti: Un', text: 'Qoldiq: 9,5 kg\nJami kam qolgan: 2 xil' } });

    tables.items.set('a', item('a', 'Shakar', 50, 5));
    expect(lowGoodsNotice({ tables, known: ['a', 'b'] }, t)).toEqual({ ids: ['b'], notice: null });
  });
  test('many products are in one notification, with the branch if there are several', () => {
    const tables = shop({ branches: [{ id: 'one', name: 'Markaz' }, { id: 'two', name: 'Bozor' }],
      items: [item('a', 'Shakar', 3, 5), { ...item('b', 'Un', 1, 10), branch_id: 'two' }] });
    expect(lowGoodsNotice({ tables, known: [] }, t).notice)
      .toEqual({ title: '2 xil mol tugayapti', text: 'Shakar (Markaz): 3 kg\nUn (Bozor): 1 kg' });
  });
});
