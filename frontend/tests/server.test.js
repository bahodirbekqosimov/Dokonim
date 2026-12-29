// Phones and the real server together: work without internet, then send, and compare all numbers.
// Runs only when a local server is ready: API_URL=http://127.0.0.1:8000 INVITE=code npm test
import { expect, test } from 'vitest';
import { addDays, today } from '../src/core/dates.js';
import { loadDebts, ratingOf } from '../src/core/data/ledger.js';
import { listReminders } from '../src/core/data/reminders.js';
import { dayReport } from '../src/core/data/report.js';
import { activeRows } from '../src/core/data/tables.js';
import { saleBody, saveSale } from '../src/core/selling.js';
import { createPhone } from './phone.js';

const { API_URL, INVITE } = process.env;
const DAY = 24 * 3600 * 1000;

/** A phone number that no other test uses. */
const newNumber = () => `90${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;

/** The moment some days ago. */
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();

/** Rows without the marks that only the phone uses. */
function plain(tables, name) {
  return activeRows(tables, name)
    .map(({ is_waiting: _mark, rev: _rev, ...row }) => row)
    .sort((one, two) => one.id.localeCompare(two.id));
}

test.runIf(API_URL)('a day without internet gives the same numbers as the server', async () => {
  const owner = await createPhone(API_URL);
  const { app } = owner;
  const number = newNumber();
  await app.session.signup({ invite: INVITE, shop_name: 'Test', owner_name: 'Owner', phone: number,
    pin: '4321' });
  await app.syncNow();
  const [branch] = activeRows(owner.state().tables, 'branches');
  const place = { branch_id: branch.id };

  owner.isOnline = false;
  const [ali, vali, sugar, bread, sale, bagSale, delivery] = Array.from({ length: 7 }, app.newId);
  const [saleLine, deliveryLine] = [app.newId(), app.newId()];
  await app.act('customer.save', { id: ali, name: 'Ali', phone: '901234567' });
  await app.act('customer.save', { id: vali, name: 'Vali' });
  await app.act('item.save', { id: sugar, ...place, name: 'Shakar', unit: 'kg', price: 14000,
    units: [{ name: 'qop', size: 50, price: 650000 }], opening_stock: 10, opening_cost: 12000 });
  await app.act('item.save', { id: bread, ...place, name: 'Non', price: 4000, tracks_stock: false });
  await app.act('sale.add', { id: sale, ...place, customer_id: ali, paid_cash: 10000,
    happened_at: ago(20), lines: [
      { id: saleLine, item_id: sugar, name: 'Shakar', unit: 'kg', qty: 2.5, price: 14000 },
      { id: app.newId(), item_id: bread, name: 'Non', qty: 3, price: 4000 }] });
  await app.act('sale.add', { id: bagSale, ...place, paid_card: 600000, happened_at: ago(3),
    lines: [{ id: app.newId(), item_id: sugar, name: 'Shakar', unit: 'qop', unit_size: 50, qty: 1,
      price: 600000 }] });
  await app.act('payment.add', { id: app.newId(), ...place, customer_id: ali, amount: 5000,
    happened_at: ago(2) });
  await app.act('return.add', { id: app.newId(), sale_id: sale, happened_at: ago(1),
    lines: [{ id: app.newId(), sale_line_id: saleLine, qty: 0.5, to_stock: true }] });
  await app.act('stock_in.add', { id: delivery, ...place, happened_at: ago(1),
    lines: [{ id: deliveryLine, item_id: sugar, unit: 'qop', unit_size: 50, qty: 2, price: 640000 }] });
  await app.act('stock.correct', { id: app.newId(), item_id: sugar, change: -0.25 });
  const [home, supplier] = [app.newId(), app.newId()];
  await app.act('cash_category.save', { id: home, name: 'Uy uchun', kind: 'out', is_personal: true });
  await app.act('cash.add', { id: app.newId(), ...place, kind: 'out', category_id: home, amount: 7000 });
  await app.act('cash.add', { id: app.newId(), ...place, kind: 'out', amount: 3000, method: 'card' });
  await app.act('cash.add', { id: app.newId(), ...place, kind: 'in', amount: 50000 });
  await app.act('supplier.save', { id: supplier, name: 'Baza' });
  await app.act('supplier_payment.add', { id: app.newId(), ...place, supplier_id: supplier, amount: 4000 });
  await app.act('plan.add', { id: app.newId(), months: 3, first_due: '2027-01-31', title: '',
    sale: { id: app.newId(), ...place, customer_id: vali, paid_cash: 100000, happened_at: ago(0),
      lines: [{ id: app.newId(), name: 'Televizor', qty: 1, price: 2500000 }] } });
  expect(owner.state().queue).toHaveLength(17);
  const offline = owner.state().tables;

  owner.isOnline = true;
  await app.syncNow();
  const { tables, queue, sync, rejected } = owner.state();
  expect([queue.length, sync.error, rejected]).toEqual([0, null, 0]);

  // What the phone showed before sending is what the server saved.
  const item = (from) => {
    const { stock, cost } = from.items.get(sugar);
    return { stock, cost };
  };
  expect(item(offline)).toEqual(item(tables));
  for (const id of [sale, bagSale]) {
    const { total, credit, at_loss: atLoss, lines } = offline.sales.get(id);
    expect(tables.sales.get(id)).toMatchObject({ total, credit, at_loss: atLoss });
    expect(lines.map((line) => line.cost_total))
      .toEqual(tables.sales.get(id).lines.map((line) => line.cost_total));
  }
  const [returned] = plain(offline, 'returns');
  expect(plain(tables, 'returns')[0])
    .toMatchObject({ total: returned.total, off_debt: returned.off_debt });
  expect(plain(offline, 'plans')[0].schedule).toEqual(plain(tables, 'plans')[0].schedule);

  // Debts and reminders counted on the phone are the same as on the server.
  const debts = loadDebts(tables, today());
  for (const customer of await app.api.get('/customers')) {
    const money = debts.get(customer.id);
    expect([money.debt, money.overpaid]).toEqual([customer.debt, customer.overpaid]);
    expect(ratingOf(debts, customer.id, today(), 14)).toBe(customer.rating);
  }
  const reminders = listReminders(tables, debts, today(), 14)
    .map((row) => [row.customer.id, row.status, row.days, row.amount]);
  const expected = (await app.api.get('/debts/reminders'))
    .map((row) => [row.customer_id, row.status, row.days, row.amount]);
  expect(reminders).toEqual(expected);

  // The report of a day counted on the phone has the same numbers as the server's report.
  const month = { first: addDays(today(), -25), last: today() };
  const { cash, expenses_by_category: kinds, no_cost_items: noCost, ...numbers } = dayReport(tables, month);
  const fromServer = await app.api.get('/reports', month);
  expect(fromServer).toMatchObject(numbers);
  expect(fromServer.cash).toEqual(cash);
  expect(fromServer.expenses_by_category).toEqual(kinds);
  expect(fromServer.no_cost_items).toEqual(noCost);

  // A second phone gets the same shop, and a seller's phone gets no cost.
  const second = await createPhone(API_URL);
  await second.app.session.login(number, '4321');
  await second.app.syncNow();
  for (const name of ['customers', 'items', 'sales', 'payments', 'returns', 'plans']) {
    expect(plain(second.state().tables, name)).toEqual(plain(tables, name));
  }
  const sellerNumber = newNumber();
  await app.api.post('/staff', { name: 'Seller', phone: sellerNumber, pin: '1111' });
  const seller = await createPhone(API_URL);
  await seller.app.session.login(sellerNumber, '1111');
  await seller.app.syncNow();
  expect(JSON.stringify([...seller.state().tables.items.values()])).not.toContain('cost');

  // The seller is warned by the server about a loss, and the cost itself is not shown.
  const cheap = () => saleBody({ id: app.newId(), time: ago(0), branchId: branch.id, cash: 9000,
    lines: [{ id: app.newId(), item_id: sugar, name: 'Shakar', unit: 'kg', unit_size: 1, qty: 1, price: 9000 }] });
  const warning = await saveSale(seller.app, cheap(), { seesCost: false });
  expect(warning).toEqual({ code: 'loss_warning', lines: [{ name: 'Shakar', total: 9000 }] });
  expect(await saveSale(seller.app, cheap(), { seesCost: false, allowLoss: true })).toBe(null);
  expect((await saveSale(app, cheap(), { seesCost: true })).lines[0].cost_total).toBeGreaterThan(9000);

  // Without internet the seller can still sell; the owner sees the mark later.
  seller.isOnline = false;
  await seller.app.syncNow();
  expect(await saveSale(seller.app, cheap(), { seesCost: false })).toBe(null);
  seller.isOnline = true;
  await seller.app.syncNow();
  await app.syncNow();
  const lossSales = activeRows(owner.state().tables, 'sales').filter((row) => row.at_loss);
  expect(lossSales.length).toBeGreaterThanOrEqual(2);

  // A cancelled payment stays on the phone with the person who did it, before and after sending.
  const [payment] = activeRows(owner.state().tables, 'payments');
  const cancelled = (phone) => {
    const { is_deleted: isDeleted, deleted_by: person } = phone.state().tables.payments.get(payment.id);
    return { isDeleted, person };
  };
  const byOwner = { isDeleted: true, person: owner.state().session.user.id };
  expect(cancelled(owner)).toEqual({ isDeleted: false, person: null });
  owner.isOnline = false;
  await app.act('payment.cancel', { id: payment.id });
  expect(cancelled(owner)).toEqual(byOwner);
  owner.isOnline = true;
  await app.syncNow();
  await seller.app.syncNow();
  expect([cancelled(owner), cancelled(seller)]).toEqual([byOwner, byOwner]);

  // The correction of the stock made at the beginning can be seen with both numbers.
  const [correction] = await app.api.get(`/items/${sugar}/corrections`);
  expect(correction.after - correction.before).toBe(-0.25);
}, 60000);

test.runIf(API_URL)('a renewed login, a restart and the PIN lock', async () => {
  const code = process.env.INVITE_2;
  const first = await createPhone(API_URL);
  await first.app.session.signup({ invite: code, shop_name: 'Second shop', owner_name: 'Owner',
    phone: newNumber(), pin: '4321' });
  // An old token is renewed without asking the person.
  first.app.store.change({ session: { ...first.state().session, access: 'old' } });
  first.isOnline = false;
  await first.app.act('customer.save', { id: first.app.newId(), name: 'Kept' });

  const again = await createPhone(API_URL, first.storage);
  await again.app.syncNow();
  expect(again.state().isLocked).toBe(true);
  expect(await again.app.session.unlock('0000')).toEqual({ ok: false, waitSeconds: 0 });
  expect(await again.app.session.unlock('4321')).toEqual({ ok: true });
  expect(again.state().queue).toHaveLength(0);
  expect((await again.app.api.get('/customers')).map((row) => row.name)).toEqual(['Kept']);

  // When the server gives rows a new field, the phone downloads everything again and loses nothing.
  again.isOnline = false;
  await again.app.act('customer.save', { id: again.app.newId(), name: 'Waiting' });
  const { position } = (await again.storage.load()).values;
  await again.storage.setValue('position', { ...position, key: position.key.replace(/:\d+$/, '') });
  const updated = await createPhone(API_URL, again.storage);
  await updated.app.session.unlock('4321');
  await updated.app.syncNow();
  const { tables, queue } = updated.state();
  expect(activeRows(tables, 'customers').map((row) => row.name).sort()).toEqual(['Kept', 'Waiting']);
  expect([queue.length, activeRows(tables, 'branches').length]).toEqual([0, 1]);
  expect((await again.storage.load()).values.position.key).toBe(position.key);
}, 60000);
