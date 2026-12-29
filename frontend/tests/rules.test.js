// The shared examples in contract/*.json: the website and the server must count the same.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { canUndo } from '../src/core/data/rights.js';
import { sha256 } from '../src/core/hash.js';
import { rateCustomer, splitDebt } from '../src/core/rules/debt.js';
import { averageCost, lineTotal, suggestedPrice, whole } from '../src/core/rules/money.js';
import { makeSchedule, planState } from '../src/core/rules/plan.js';
import { daysUntilStop, endAfterPayment } from '../src/core/rules/subscription.js';

/** Reads one file with examples. */
function examples(name) {
  return JSON.parse(readFileSync(new URL(`../../contract/${name}.json`, import.meta.url)));
}

describe('debts', () => {
  const file = examples('debt');
  test.each(file.cases)('$name', (example) => {
    const state = splitDebt(example.events);
    expect(state.debt).toBe(example.debt);
    expect(state.overpaid).toBe(example.overpaid);
    expect(state.open.map(({ day, left }) => ({ day, left }))).toEqual(example.open);
    expect(rateCustomer([state], file.today, file.reminder_days)).toBe(example.rating);
  });
});

describe('instalment plans', () => {
  const file = examples('plan');
  test.each(file.schedules)('$name', (example) => {
    expect(makeSchedule(example.amount, example.months, example.first)).toEqual(example.rows);
  });
  test.each(file.states)('$name', (example) => {
    const state = planState(example.rows, example.paid, file.today);
    expect(state.rows.map((row) => row.status)).toEqual(example.statuses);
    expect([state.left, state.late, state.today])
      .toEqual([example.left, example.late, example.today]);
  });
});

describe('money', () => {
  const file = examples('money');
  test('sum of a line', () => {
    for (const line of file.lines) expect(lineTotal(Number(line.qty), line.price)).toBe(line.total);
    expect(lineTotal(0.333, 15000, 5000)).toBe(5000);
    expect(lineTotal(1, 15000, 5000)).toBe(null);
  });
  test('average cost', () => {
    for (const row of file.average_cost) {
      expect(averageCost(Number(row.stock), row.cost, Number(row.qty), row.price)).toBe(row.result);
    }
  });
  test('suggested price', () => {
    for (const row of file.suggested_price) {
      expect(suggestedPrice(row.price, row.old_cost, row.new_cost)).toBe(row.result);
    }
  });
  test('half is rounded up even when a decimal number is not exact', () => {
    expect(whole(1.005 * 1000 * 0.5)).toBe(503);
    expect(whole(-2.5)).toBe(-3);
  });
});

describe('subscription', () => {
  test.each(examples('subscription').ends)('$name', ({ until, day, months, end }) => {
    expect(endAfterPayment(until, day, months)).toBe(end);
  });

  test('an unpaid shop works for 5 more days', () => {
    expect([1, 4, 5, 6, 30].map(daysUntilStop)).toEqual([5, 2, 1, 0, 0]);
  });
});

describe('cancelling a record', () => {
  const { undo_minutes: limit } = examples('rights');
  const owner = { id: 'owner', role: 'owner' };
  const seller = { id: 'seller', role: 'seller' };
  /** A record of the seller written some minutes ago. */
  const record = (minutes, fields = {}) => ({ created_by: seller.id, is_deleted: false,
    created_at: new Date(Date.now() - minutes * 60 * 1000).toISOString(), ...fields });

  test('a seller sees the button only as long as the server accepts it', () => {
    expect(canUndo(record(limit - 1), seller)).toBe(true);
    expect(canUndo(record(limit + 1), seller)).toBe(false);
    expect(canUndo(record(1, { created_by: owner.id }), seller)).toBe(false);
  });
  test('the owner can cancel at any time, a seller too if the owner allowed it, but nobody twice', () => {
    expect([canUndo(record(limit * 100), owner), canUndo(record(limit * 100), seller, true)]).toEqual([true, true]);
    expect(canUndo(record(1, { is_deleted: true }), owner)).toBe(false);
  });
});

test('the PIN hash is real SHA-256', () => {
  for (const text of ['', 'abc', 'salt:1234', 'x'.repeat(200)]) {
    expect(sha256(text)).toBe(createHash('sha256').update(text).digest('hex'));
  }
});
