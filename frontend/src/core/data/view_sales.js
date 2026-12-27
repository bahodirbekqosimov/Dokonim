// How waiting sales, instalment plans and returns look on the phone.
import { lineTotal, roundQuantity, whole } from '../rules/money.js';
import { makeSchedule } from '../rules/plan.js';

/** Adds to the stock of a product (or takes, with a minus). */
export function moveStock(view, itemId, quantity) {
  const item = view.get('items', itemId);
  if (item?.tracks_stock) {
    view.change('items', itemId, { stock: roundQuantity(item.stock + quantity) });
  }
}

/** Sale lines with their sums. The cost is written only if this person may see it. */
function filledLines(view, lines) {
  return lines.map((line) => {
    const cost = view.info.seesCost ? view.get('items', line.item_id)?.cost ?? null : null;
    const unitSize = line.unit_size ?? 1;
    const quantity = line.qty ?? 1;
    return {
      ...line, qty: quantity, unit: line.unit ?? '', unit_size: unitSize,
      item_id: line.item_id ?? null, total: line.total ?? lineTotal(quantity, line.price),
      cost_total: cost === null ? null : whole(quantity * unitSize * cost),
    };
  });
}

/** Takes sold goods from the stock, or brings them back with sign = 1. */
function moveLines(view, lines, sign) {
  for (const line of lines) {
    if (line.item_id) moveStock(view, line.item_id, sign * line.qty * line.unit_size);
  }
}

/** Fields of a sale calculated from the sent data. */
function saleFields(view, data) {
  const lines = filledLines(view, data.lines);
  const total = lines.reduce((sum, line) => sum + line.total, 0);
  const paidCash = data.paid_cash ?? 0;
  const paidCard = data.paid_card ?? 0;
  const credit = total - paidCash - paidCard;
  return {
    branch_id: data.branch_id, customer_id: data.customer_id ?? null, lines, total, credit,
    paid_cash: paidCash, paid_card: paidCard, note: data.note ?? '',
    due_date: credit > 0 ? data.due_date ?? null : null,
    at_loss: lines.some((line) => line.cost_total !== null && line.total < line.cost_total),
  };
}

/** A new sale. Its number comes from the server later. */
function addSale(view, action) {
  const fields = saleFields(view, action.data);
  view.add('sales', action, { ...fields, number: null, over_limit: false,
    happened_at: action.data.happened_at ?? action.made_at });
  moveLines(view, fields.lines, -1);
  view.change('customers', fields.customer_id, { is_archived: false });
}

/** Replaces the content of a sale. */
function editSale(view, action) {
  const old = view.get('sales', action.data.id);
  if (!old) return;
  moveLines(view, old.lines, 1);
  const fields = saleFields(view, action.data);
  moveLines(view, fields.lines, -1);
  view.change('sales', old.id, { ...fields, changed_at: action.made_at });
}

/** Cancels a sale together with its instalment plan. */
function cancelSale(view, action) {
  const sale = view.get('sales', action.data.id);
  if (!sale || sale.is_deleted) return;
  moveLines(view, sale.lines, 1);
  view.remove('sales', sale.id, action);
  for (const plan of view.active('plans')) {
    if (plan.sale_id === sale.id) view.remove('plans', plan.id, action);
  }
}

/** A credit sale and its monthly schedule. */
function addPlan(view, action) {
  const { sale, months, first_due: firstDue, title } = action.data;
  addSale(view, { ...action, data: sale });
  const { credit, lines } = view.get('sales', sale.id);
  view.add('plans', action, {
    number: null, branch_id: sale.branch_id, customer_id: sale.customer_id, sale_id: sale.id,
    title: title || lines.map((line) => line.name).join(', '),
    schedule: makeSchedule(credit, months, firstDue),
  });
}

/** How much of a sale line already came back: {quantity, total}. */
export function returnedBefore(returns, lineId) {
  let quantity = 0;
  let total = 0;
  for (const row of returns) {
    for (const part of row.lines) {
      if (part.sale_line_id === lineId) {
        quantity = roundQuantity(quantity + part.qty);
        total += part.total;
      }
    }
  }
  return { quantity, total };
}

/** Sum of a returned part. All parts of a line together give exactly the sold sum. */
export function returnTotal(line, before, quantity) {
  return whole((line.total * (before.quantity + quantity)) / line.qty) - before.total;
}

/** Goods that came back: less debt, money back or a mix. */
function addReturn(view, action) {
  const { sale_id: saleId, lines, cash_back: cash = 0, card_back: card = 0, note = '' } = action.data;
  const sale = view.get('sales', saleId);
  if (!sale) return;
  const earlier = view.active('returns').filter((row) => row.sale_id === saleId);
  const parts = lines.map((part) => {
    const sold = sale.lines.find((line) => line.id === part.sale_line_id);
    const before = returnedBefore(earlier, sold.id);
    if (sold.item_id && part.to_stock) moveStock(view, sold.item_id, part.qty * sold.unit_size);
    return { ...part, total: returnTotal(sold, before, part.qty), cost_total: null };
  });
  const total = parts.reduce((sum, part) => sum + part.total, 0);
  view.add('returns', action, {
    sale_id: saleId, branch_id: sale.branch_id, customer_id: sale.customer_id, lines: parts, total,
    off_debt: total - cash - card, cash_back: cash, card_back: card, note,
    happened_at: action.data.happened_at ?? action.made_at,
  });
}

/** Cancels a return: the goods leave the stock again. */
function cancelReturn(view, action) {
  const row = view.get('returns', action.data.id);
  if (!row || row.is_deleted) return;
  const sale = view.get('sales', row.sale_id);
  for (const part of row.lines) {
    const sold = sale?.lines.find((line) => line.id === part.sale_line_id);
    if (sold?.item_id && part.to_stock) moveStock(view, sold.item_id, -part.qty * sold.unit_size);
  }
  view.remove('returns', row.id, action);
}

export const SALE_ACTIONS = {
  'sale.add': addSale,
  'sale.edit': editSale,
  'sale.cancel': cancelSale,
  'plan.add': addPlan,
  'return.add': addReturn,
  'return.cancel': cancelReturn,
};
