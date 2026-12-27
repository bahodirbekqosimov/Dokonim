// Invented records to try the app: goods, customers, debts, payments and a supplier.
import tradeTypes from './catalog/trade_types.json';
import { addDays, addMonths, nowIso, today } from './dates.js';

const HOUR = 3600 * 1000;

/** The moment some days ago. */
const ago = (days, hours = 0) => new Date(Date.now() - days * 24 * HOUR - hours * HOUR).toISOString();

const PEOPLE = [
  ['Anvar Karimov', 'Usta', 500000], ['Dilnoza Rahimova', '', 0], ["Rustam aka", "Qo'shni", 0],
  ['Mohira opa', '', 0], ['Shavkat Tursunov', 'Uy qurayapti', 0],
];

/** Adds the sample through the usual queue, so it also reaches the server. */
export async function addSample(app, branch, t) {
  const { act, newId } = app;
  const place = { branch_id: branch.id };
  const type = tradeTypes.find(({ key }) => branch.trade_types.includes(key))
    ?? tradeTypes.find(({ key }) => key === 'oziq');
  const source = type.goods.length > 3 ? type : tradeTypes.find(({ key }) => key === 'oziq');

  const goods = [];
  for (const { name, price, unit, category } of source.goods.slice(0, 16)) {
    const item = { id: newId(), name: t(name), unit, price };
    await act('item.save', { ...item, ...place, category: t(category), tracks_stock: true, min_stock: 5,
      opening_stock: goods.length === 3 ? 3 : 60, opening_cost: Math.round(price * 0.8) });
    goods.push(item);
  }
  const people = [];
  for (const [index, [name, note, limit]] of PEOPLE.entries()) {
    const id = newId();
    await act('customer.save', { id, happened_at: nowIso(), name, note: t(note), debt_limit: limit,
      phone: `99890000000${index + 1}` });
    people.push(id);
  }

  /** One sale: goods are [place in the list, quantity]. */
  const sell = (days, person, lines, more = {}) => act('sale.add', {
    id: newId(), ...place, happened_at: ago(days, days === 0 ? 1 : 3), customer_id: person, allow_loss: true,
    lines: lines.map(([index, qty]) => ({ id: newId(), item_id: goods[index].id, name: goods[index].name,
      unit: goods[index].unit, price: goods[index].price, qty })), ...more });
  const total = (lines) => lines.reduce((sum, [index, qty]) => sum + goods[index].price * qty, 0);

  await sell(24, people[0], [[0, 2], [1, 3], [4, 2]]);
  await sell(18, people[1], [[2, 1], [5, 2]], { due_date: addDays(today(), -4) });
  await sell(9, people[2], [[0, 5], [6, 1]], { due_date: today() });
  await sell(6, people[3], [[1, 4]], { due_date: addDays(today(), 1) });
  await act('payment.add', { id: newId(), ...place, happened_at: ago(5), customer_id: people[0], amount: 20000 });
  for (const days of [3, 2, 1, 0]) {
    const lines = [[days, 2], [days + 4, 1]];
    await sell(days, null, lines, days % 2 ? { paid_card: total(lines) } : { paid_cash: total(lines) });
  }
  await act('plan.add', { id: newId(), months: 6, first_due: addMonths(today(), 0), title: t('Muzlatgich'),
    sale: { id: newId(), ...place, happened_at: ago(30), customer_id: people[4], paid_cash: 600000,
      lines: [{ id: newId(), name: t('Muzlatgich'), qty: 1, price: 3600000 }] } });
  const supplier = newId();
  await act('supplier.save', { id: supplier, happened_at: nowIso(), name: 'Jasur aka', phone: '998910000001',
    note: t('Ulgurji baza') });
  await act('stock_in.add', { id: newId(), ...place, happened_at: ago(4), supplier_id: supplier, paid: 100000,
    lines: [{ id: newId(), item_id: goods[1].id, unit: goods[1].unit, qty: 30, price: Math.round(goods[1].price * 0.8) }] });
}
