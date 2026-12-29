// The administrator's panel: states of shops, and a blocked shop together with the real server.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { existingShops, isQuiet, lacksBackup, shopsToCall, sortShops, stateOf } from '../src/admin/states.js';
import { actionText, endText, errorText, MIN_PASSWORD, reasonText, untilText } from '../src/admin/texts.js';
import { ApiError } from '../src/core/api.js';
import { activeRows } from '../src/core/data/tables.js';
import { hasServer, openShop, send } from './panel.js';

const DAY = '2026-12-28';

/** A shop as the server sends it. */
function shop(name, state, days, more = {}) {
  const until = { free: null, active: '2027-01-31', ending: '2026-12-30' }[state];
  return { id: name, name, created_at: '2026-10-01T10:00:00Z', last_change_at: `${DAY}T05:00:00Z`,
    last_backup_at: '2026-12-27T21:00:00Z', is_blocked: false, has_paid: true,
    subscription: { state, days, paid_until: until === undefined ? '2026-12-24' : until }, ...more };
}

test('the panel wants the same length of a password as the server', () => {
  const rights = JSON.parse(readFileSync(new URL('../../contract/rights.json', import.meta.url)));
  expect(MIN_PASSWORD).toBe(rights.admin_password_length);
});

describe('states of a shop', () => {
  test('a shop that has never paid is a trial, and blocking is stronger than everything', () => {
    expect(stateOf(shop('A', 'active', 34))).toBe('paid');
    expect(stateOf(shop('A', 'active', 34, { has_paid: false }))).toBe('trial');
    expect(stateOf(shop('A', 'read_only', 9))).toBe('stopped');
    expect(stateOf(shop('A', 'active', 34, { is_blocked: true }))).toBe('blocked');
  });

  test('the list for today starts with shops that stop soon', () => {
    const quiet = shop('Quiet', 'active', 34, { last_change_at: '2026-12-20T05:00:00Z' });
    const shops = [shop('Stopped', 'read_only', 20), quiet, shop('Ending', 'ending', 2),
      shop('Paid', 'active', 34), shop('Grace 1', 'grace', 1), shop('Grace 4', 'grace', 4),
      shop('Blocked', 'read_only', 20, { is_blocked: true })];
    expect(shopsToCall(shops, DAY).map(({ name }) => name))
      .toEqual(['Grace 4', 'Grace 1', 'Ending', 'Stopped', 'Quiet']);
    expect(sortShops(shops).map(({ name }) => name).slice(0, 4))
      .toEqual(['Grace 4', 'Grace 1', 'Ending', 'Stopped']);
  });

  test('an owner who forgot the PIN is the first one to call', () => {
    const asked = { pin_asked_at: `${DAY}T06:00:00Z` };
    const shops = [shop('Grace 4', 'grace', 4), shop('Forgot', 'active', 34, asked),
      shop('Blocked', 'active', 34, { ...asked, is_blocked: true })];
    expect(shopsToCall(shops, DAY).map(({ name }) => name)).toEqual(['Forgot', 'Grace 4']);
    expect(reasonText(shops[1], DAY)).toContain("PIN'ini unutgan");
  });

  test('a new shop is neither quiet nor without a backup', () => {
    const fresh = shop('New', 'active', 14, { created_at: `${DAY}T04:00:00Z`, last_change_at: null, last_backup_at: null });
    expect([isQuiet(fresh, DAY), lacksBackup(fresh, DAY)]).toEqual([false, false]);
    expect(lacksBackup(shop('Old', 'free', 0, { last_backup_at: null }), DAY)).toBe(true);
    expect(lacksBackup(shop('Old', 'free', 0, { last_backup_at: '2026-12-20T21:00:00Z' }), DAY)).toBe(true);
  });
});

test('a deleted shop has its own state and never needs a call or a backup', () => {
  const gone = shop('Gone', 'grace', 4, { is_blocked: true, deleted_at: `${DAY}T06:00:00Z`, last_backup_at: null,
    last_change_at: '2026-11-01T05:00:00Z', pin_asked_at: `${DAY}T05:00:00Z` });
  expect(stateOf(gone)).toBe('deleted');
  expect([lacksBackup(gone, DAY), isQuiet(gone, DAY), shopsToCall([gone], DAY)]).toEqual([false, false, []]);
  expect(existingShops([gone, shop('A', 'active', 34)]).map(({ name }) => name)).toEqual(['A']);
});

test('texts of the panel', () => {
  const late = shop('A', 'grace', 4);
  expect(reasonText(late, DAY)).toBe('4 kun keçikdi, 2 kundan keyin yozolmay qoladi');
  expect([untilText(late.subscription), endText(late.subscription)]).toEqual(["4 kun ötdi", '24-dekabr kuni tugagan']);
  expect(actionText({ action: 'payment.add', details: { months: 3, amount: 150000, method: 'card' } }).replace(/\u00a0/g, ' '))
    .toBe('3 oylik tölov yozdi: 150 000 söm, karta');
  expect(actionText({ action: 'shop.edit', details: { paid_until: null } })).toBe('özgartirdi: obuna muddati (muddatsiz)');
  expect(errorText(new ApiError(404, 'server'))).toContain('eski');
});

test.runIf(hasServer)('a request for a new PIN from the login page reaches the panel', async () => {
  const { token, number, opened, phone } = await openShop();
  await phone.app.session.forgotPin(number);
  expect((await send(`/shops/${opened.id}`, null, token)).pin_asked_at).toBeTruthy();
  const { pin } = await send(`/shops/${opened.id}/owner-pin`, {}, token);
  await phone.app.session.login(number, pin);
  expect((await send(`/shops/${opened.id}`, null, token)).pin_asked_at).toBe(null);
});

test.runIf(hasServer)('records of a blocked shop wait on the phone and are sent later', async () => {
  const { token, number, opened, phone } = await openShop();
  await phone.app.session.login(number, opened.pin);
  await phone.app.syncNow();
  await send(`/shops/${opened.id}/block`, { is_blocked: true }, token);
  await phone.app.act('customer.save', { id: phone.app.newId(), name: 'Ali' });
  await phone.app.syncNow();
  expect(phone.state().sync.error).toBe('shop_disabled');
  expect(phone.state().queue).toHaveLength(1);

  await send(`/shops/${opened.id}/block`, { is_blocked: false }, token);
  await phone.app.syncNow();
  expect(phone.state().sync.error).toBe(null);
  expect(phone.state().queue).toHaveLength(0);
  expect(activeRows(phone.state().tables, 'customers').map(({ name }) => name)).toEqual(['Ali']);
});

test.runIf(hasServer)('a deleted shop logs its phone out, and works again when it is brought back', async () => {
  const { token, number, opened, phone } = await openShop();
  await phone.app.session.login(number, opened.pin);
  await phone.app.act('customer.save', { id: phone.app.newId(), name: 'Ali' });
  await phone.app.syncNow();
  await send(`/shops/${opened.id}`, null, token, 'DELETE');
  expect((await send(`/shops/${opened.id}`, null, token)).deleted_at).toBeTruthy();
  await phone.app.act('customer.save', { id: phone.app.newId(), name: 'Vali' });
  await phone.app.syncNow();
  expect(phone.state().queue).toHaveLength(1); // nothing is lost: the record waits on the phone
  await expect(phone.app.session.login(number, opened.pin)).rejects.toMatchObject({ code: 'wrong_phone_or_pin' });

  await send(`/shops/${opened.id}/return`, {}, token);
  await phone.app.session.login(number, opened.pin);
  await phone.app.syncNow();
  expect(phone.state().queue).toHaveLength(0);
  expect(activeRows(phone.state().tables, 'customers').map(({ name }) => name).sort()).toEqual(['Ali', 'Vali']);
});
