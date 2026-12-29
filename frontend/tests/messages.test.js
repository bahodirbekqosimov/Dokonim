// Texts that somebody reads later: receipts, the statement and the estimate. Also the question before a sale is cancelled.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cancelNote, paymentReceipt, quoteText, saleReceipt, statementText } from '../src/core/texts/messages.js';
import { momentLabel } from '../src/core/texts/format.js';
import { createTranslator } from '../src/core/texts/translate.js';

const t = createTranslator('uzo'); // the same letters as in the code
const MORNING = '2026-12-29T06:56:00Z'; // 11:56 in Tashkent

/** A sale of sugar, paid as `paid` says. */
const sale = (paid, line = { item_id: 'sugar' }) => ({
  happened_at: MORNING, total: 28000, paid_cash: 0, paid_card: 0, credit: 0, ...paid,
  lines: [{ name: 'Shakar', qty: 2, unit: 'kg', total: 28000, ...line }],
});

describe('dates in messages', () => {
  beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-29T07:00:00Z') }); });
  afterEach(() => { vi.useRealTimers(); });

  test('a receipt has the whole date, although the screen says "today"', () => {
    expect(momentLabel(MORNING, t)).toBe('Bugun, 11:56');
    expect(saleReceipt({ sale: sale({ paid_cash: 28000 }), shop: 'Baraka', debt: null }, t))
      .toBe("Baraka · 29-dekabr 2026, 11:56\nShakar 2 kg: 28 000\nJami: 28 000 so'm\nTo'lov: Naqd\nRahmat!");
    expect(paymentReceipt({ amount: 5000, time: MORNING, shop: 'Baraka', debt: 0 }, t))
      .toContain('Baraka · 29-dekabr 2026, 11:56\n');
  });
  test('the statement and the estimate have the year', () => {
    const rows = [{ day: '2026-12-29', kind: 'sale', amount: 28000, balance: 28000, goods: ['Shakar'] }];
    const text = statementText({ customer: { name: 'Ali' }, rows, shop: 'Baraka', debt: 28000, day: '2026-12-29' }, t);
    expect(text).toContain('Ali\n29-dekabr 2026\n');
    expect(text).toContain('29-dekabr 2026 · Nasiya: Shakar: +28 000 → 28 000');
    expect(quoteText({ shop: 'Baraka', day: '2026-12-29', lines: [], total: 0 }, t)).toContain('29-dekabr 2026');
  });
});

describe('question before a sale is cancelled', () => {
  const tables = { items: new Map([['sugar', { tracks_stock: true }], ['bread', { tracks_stock: false }]]) };
  test.each([
    ['cash', sale({ paid_cash: 28000 }), 'Mol omborga qaytadi. Naqd pul kassadan ayiriladi.'],
    ['card', sale({ paid_card: 28000 }), "Mol omborga qaytadi. Karta to'lovi hisobdan ayiriladi."],
    ['credit', sale({ credit: 28000 }), 'Mol omborga qaytadi. Qarz kamayadi.'],
    ['cash and credit', sale({ paid_cash: 8000, credit: 20000 }), 'Mol omborga qaytadi. Naqd pul kassadan ayiriladi. Qarz kamayadi.'],
    ['goods that are not counted', sale({ paid_cash: 28000 }, { item_id: 'bread' }), 'Naqd pul kassadan ayiriladi.'],
    ['only a sum', sale({ credit: 28000 }, { item_id: null }), 'Qarz kamayadi.'],
  ])('%s', (_name, one, expected) => {
    expect(cancelNote(one, tables, t)).toBe(expected);
  });
});
