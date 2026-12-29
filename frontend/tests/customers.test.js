// The history of money never disappears together with a customer.
// The last test runs only when a local server is ready, see panel.js.
import { expect, test } from 'vitest';
import { hasRecords, listCustomers } from '../src/core/data/customers.js';
import { loadDebts } from '../src/core/data/ledger.js';
import { activeRows, emptyTables, withRows } from '../src/core/data/tables.js';
import { buildView } from '../src/core/data/view.js';
import { hasServer, openShop } from './panel.js';

const DAY = '2026-12-29';
const NOW = `${DAY}T07:00:00Z`;

/** Tables with three customers: one only added, one with a cancelled payment, one deleted. */
const tables = () => withRows(emptyTables(), {
  customers: [{ id: 'new', name: 'Yangi' }, { id: 'old', name: 'Eski' }, { id: 'gone', name: 'Ali', is_deleted: true }],
  payments: [{ id: 'p', customer_id: 'old', amount: 500, is_deleted: true, happened_at: NOW }],
});

test('only a customer without any record can be deleted, a cancelled record counts too', () => {
  expect(hasRecords(tables(), 'new')).toBe(false);
  expect(hasRecords(tables(), 'old')).toBe(true);
});

test('a record written without internet brings a deleted customer back for good', () => {
  const shown = (view) => listCustomers(view, loadDebts(view, DAY), { day: DAY, reminderDays: 14 })
    .map((row) => [row.customer.name, row.debt]);
  const sale = { action: 'sale.add', made_at: NOW, data: { id: 's', branch_id: 'b', customer_id: 'gone',
    lines: [{ id: 'l', name: 'Un', price: 3000 }] } };
  const payment = { action: 'payment.add', made_at: NOW, data: { id: 'p2', branch_id: 'b', customer_id: 'gone', amount: 3000 } };
  const names = shown(tables()).map(([name]) => name);
  expect(names).not.toContain('Ali');
  expect(shown(buildView(tables(), [sale], { userId: 'u' }))).toContainEqual(['Ali', 3000]);
  expect(shown(buildView(tables(), [sale, payment], { userId: 'u' }))).toContainEqual(['Ali', 0]);
});

test.runIf(hasServer)('the server keeps a customer with records although an old app asks to delete them', async () => {
  const { number, opened, phone } = await openShop();
  const { app } = phone;
  await app.session.login(number, opened.pin);
  await app.syncNow();
  const [branch] = activeRows(phone.state().tables, 'branches');
  const [ali, vali, sale] = [app.newId(), app.newId(), app.newId()];
  await app.act('customer.save', { id: ali, name: 'Ali' });
  await app.act('customer.save', { id: vali, name: 'Vali' });
  await app.act('sale.add', { id: sale, branch_id: branch.id, customer_id: ali,
    lines: [{ id: app.newId(), name: 'Un', price: 3000 }] });
  await app.act('sale.cancel', { id: sale });
  await app.act('customer.delete', { id: ali });
  await app.act('customer.delete', { id: vali });
  await app.syncNow();
  expect(activeRows(phone.state().tables, 'customers').map(({ name }) => name)).toEqual(['Ali']);
  expect(phone.state().rejected).toBe(1);
  expect((await app.api.get('/sync/rejects'))[0].error).toBe('customer_has_records');
});
