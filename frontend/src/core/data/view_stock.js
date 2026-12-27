// How waiting goods, deliveries and stock corrections look on the phone.
import { averageCost, costWithout, whole } from '../rules/money.js';
import { moveStock } from './view_sales.js';

/** Creates or changes a product. An edit never touches stock and cost. */
function saveItem(view, action) {
  const { id, happened_at: _time, opening_stock: stock, opening_cost: cost, ...fields } = action.data;
  if (view.get('items', id)) {
    view.change('items', id, { ...fields, changed_at: action.made_at });
    return;
  }
  view.add('items', action, {
    parent_id: null, category: '', unit: 'dona', units: [], price: 0, price_usd: null,
    barcode: '', min_stock: 0, tracks_stock: true, ...fields,
    stock: Number(stock ?? 0), ...(view.info.seesCost ? { cost: cost ?? null } : {}),
  });
}

/** Hides a product together with its sizes. */
function removeItem(view, action) {
  view.remove('items', action.data.id, action);
  for (const size of view.active('items')) {
    if (size.parent_id === action.data.id) view.remove('items', size.id, action);
  }
}

/** The average cost changes before the stock does. */
function changeCost(view, line, total, sign) {
  const item = view.get('items', line.item_id);
  if (!item || !total || !view.info.seesCost) return;
  const quantity = line.qty * line.unit_size;
  const unitCost = total / quantity;
  if (sign > 0) {
    view.change('items', item.id,
      { cost: averageCost(item.stock, item.cost ?? null, quantity, unitCost) });
  } else if (item.cost !== null) {
    view.change('items', item.id,
      { cost: costWithout(item.stock, item.cost, quantity, unitCost) });
  }
}

/** Goods arrived, or were sent back to the supplier. */
function addStockIn(view, action) {
  const { data } = action;
  const kind = data.kind ?? 'in';
  const sign = kind === 'in' ? 1 : -1;
  const lines = data.lines.map((sent) => {
    const line = { ...sent, unit_size: sent.unit_size ?? 1, price: sent.price ?? null };
    const item = view.get('items', line.item_id);
    const total = line.price === null ? null : whole(line.qty * line.price);
    changeCost(view, line, total, sign);
    moveStock(view, line.item_id, sign * line.qty * line.unit_size);
    return { ...line, name: item?.name ?? '', unit: line.unit || (item?.unit ?? ''), total };
  });
  view.add('stock_ins', action, {
    number: null, kind, branch_id: data.branch_id, supplier_id: data.supplier_id ?? null, lines,
    note: data.note ?? '', paid: data.paid ?? 0, method: data.method ?? 'cash',
    happened_at: data.happened_at ?? action.made_at,
    total: lines.reduce((sum, line) => sum + (line.total ?? 0), 0),
    needs_price: lines.some((line) => line.price === null),
  });
}

/** Prices written later. The new average cost comes from the server. */
function setPrices(view, action) {
  const { data } = action;
  const row = view.get('stock_ins', data.id);
  if (!row) return;
  const prices = new Map(data.prices.map((price) => [price.line_id, price.price]));
  const lines = row.lines.map((line) => {
    const price = prices.get(line.id) ?? line.price ?? null;
    return { ...line, price, total: price === null ? null : whole(line.qty * price) };
  });
  view.change('stock_ins', row.id, {
    lines, supplier_id: data.supplier_id ?? row.supplier_id, paid: data.paid ?? row.paid,
    method: data.method ?? row.method,
    total: lines.reduce((sum, line) => sum + (line.total ?? 0), 0),
    needs_price: lines.some((line) => line.price === null),
  });
}

/** Cancels a delivery: the goods leave the stock again. */
function cancelStockIn(view, action) {
  const row = view.get('stock_ins', action.data.id);
  if (!row || row.is_deleted) return;
  const sign = row.kind === 'in' ? 1 : -1;
  for (const line of row.lines) moveStock(view, line.item_id, -sign * line.qty * line.unit_size);
  view.remove('stock_ins', row.id, action);
}

export const STOCK_ACTIONS = {
  'item.save': saveItem,
  'item.delete': removeItem,
  'item.cost': (view, action) => view.change('items', action.data.id, { cost: action.data.cost }),
  'stock.correct': (view, action) =>
    moveStock(view, action.data.item_id, action.data.change),
  'stock_in.add': addStockIn,
  'stock_in.prices': setPrices,
  'stock_in.cancel': cancelStockIn,
};
