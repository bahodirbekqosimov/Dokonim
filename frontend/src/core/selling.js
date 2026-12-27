// Saving a sale. With internet the server is asked first, because only it can warn a seller who
// may not see the cost. Without internet the record waits on the phone.
import { lossLines } from './basket.js';

const ANSWER_TIME = 5000;

/** The body of a sale for the server, without fields that only the screen uses. */
export function saleBody({ id, time, branchId, customerId = null, lines, cash = 0, card = 0, due = null,
  note = '' }) {
  return {
    id, happened_at: time, branch_id: branchId, customer_id: customerId, paid_cash: cash,
    paid_card: card, due_date: due, note,
    lines: lines.map(({ id: lineId, item_id: itemId, name, unit, unit_size: size, qty, price, total }) => ({
      id: lineId, item_id: itemId, name, unit, unit_size: size, qty, price,
      ...(total === undefined ? {} : { total }),
    })),
  };
}

/**
 * Saves a sale. Returns null when it is saved, or {code: 'loss_warning', lines} if some goods are
 * sold below their cost and the person has not agreed yet (`allowLoss`).
 */
export async function saveSale(app, body, { seesCost, allowLoss = false }) {
  const { tables, sync } = app.store.get();
  const hasGoods = body.lines.some((line) => line.item_id);
  if (seesCost) {
    const loss = lossLines(body.lines, tables.items);
    if (loss.length > 0 && !allowLoss) return { code: 'loss_warning', lines: loss };
  } else if (hasGoods && !allowLoss && sync.error !== 'offline') {
    try {
      // The limit was checked on the phone already.
      await app.api.post('/sales', { ...body, allow_over_limit: true }, { timeout: ANSWER_TIME });
      app.syncNow();
      return null;
    } catch (error) {
      if (error.code === 'loss_warning') return { code: error.code, lines: error.details.lines };
      // No answer: the same record with the same id goes to the queue, so it is saved only once.
      if (error.status !== 0) throw error;
    }
  }
  await app.act('sale.add', { ...body, allow_loss: true, allow_over_limit: true });
  return null;
}
