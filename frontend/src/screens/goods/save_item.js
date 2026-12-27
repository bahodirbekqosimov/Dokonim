// Turns the product form into records: the product, its sizes, cost and stock corrections.
import { roundQuantity } from '../../core/rules/money.js';
import { readNumber } from '../../core/texts/format.js';

/** Writes a product or a size. New ones get their first stock, old ones a correction. */
async function saveOne({ act, newId }, { id, old, fields, stock, cost, time }) {
  const start = old ? {} : { opening_stock: fields.tracks_stock ? stock : 0, opening_cost: cost };
  await act('item.save', { id, happened_at: time, ...fields, ...start });
  if (!old) return;
  const difference = roundQuantity(stock - old.stock);
  if (fields.tracks_stock && difference !== 0) {
    await act('stock.correct', { id: newId(), happened_at: time, item_id: id, change: difference });
  }
  const isCostChanged = cost !== null && cost !== Math.round(old.cost ?? 0);
  if (isCostChanged) await act('item.cost', { id, happened_at: time, cost });
}

/** Saves everything the owner changed in the form. */
export async function saveItem(shop, { id, item, oldSizes, values, time }) {
  const { act, newId, branch, tables } = shop;
  const itemId = id ?? newId();
  const hasSizes = values.sizes.length > 0;
  const common = {
    branch_id: branch.id, category: values.category.trim(), unit: values.unit,
    tracks_stock: values.isCounted, min_stock: readNumber(values.minimum),
    units: values.units.map((unit) => ({ name: unit.name, size: readNumber(unit.size), price: unit.price === '' ? null : unit.price })),
  };
  const cost = values.cost === '' ? null : values.cost;
  const lowest = Math.min(...values.sizes.map((size) => size.price));
  await saveOne(shop, {
    id: itemId, old: item, time, cost, stock: hasSizes ? item?.stock ?? 0 : readNumber(values.stock),
    fields: { ...common, name: values.name.trim(), price: values.price === '' ? lowest : values.price,
      barcode: values.barcode.trim(), price_usd: readNumber(values.priceUsd) || null },
  });
  for (const size of values.sizes) {
    const old = tables.items.get(size.id);
    await saveOne(shop, {
      id: size.id ?? newId(), old, time, stock: readNumber(size.stock), cost: old ? null : cost,
      fields: { ...common, parent_id: itemId, name: size.name.trim(), price: size.price },
    });
  }
  const kept = new Set(values.sizes.map((size) => size.id));
  for (const size of oldSizes) {
    if (!kept.has(size.id)) await act('item.delete', { id: size.id });
  }
}
