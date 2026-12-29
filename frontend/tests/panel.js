// The administrator for the tests: requests of the panel to the real local server, and opening a new shop.
import { expect } from 'vitest';
import { createPhone } from './phone.js';

const { API_URL, ADMIN_LOGIN, ADMIN_PASSWORD } = process.env;

/** False without a local server. Then the tests that need it are left out. */
export const hasServer = Boolean(API_URL && ADMIN_LOGIN);

/** A request of the administrator. Without a body it only reads. */
export async function send(path, body, token, method = body ? 'POST' : 'GET') {
  const answer = await fetch(`${API_URL}/api/admin${path}`, { method, body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } });
  expect(answer.ok).toBe(true);
  return answer.status === 204 ? null : answer.json();
}

/** Opens a new shop from the panel, with a phone that is not logged in yet: {token, number, opened: {id, pin}, phone}. */
export async function openShop() {
  const { access_token: token } = await send('/login', { login: ADMIN_LOGIN, password: ADMIN_PASSWORD });
  const number = `91${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
  const opened = await send('/shops', { name: 'Panel', owner_name: 'Egasi', phone: number, trade_types: [], trial_days: 14 }, token);
  return { token, number, opened, phone: await createPhone(API_URL) };
}
