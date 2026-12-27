// The basket of goods before a sale. A basket is a list of lines; every function returns a new list.
import { isPartUnit, stepOf } from './catalog/units.js';
import { lineTotal, roundQuantity, whole } from './rules/money.js';

/** Sum of one line. A line sold by sum keeps exactly the written sum. */
export function sumOf(line) {
  return lineTotal(line.qty, line.price, line.total ?? null) ?? lineTotal(line.qty, line.price);
}

/** Sum of the basket. */
export function basketTotal(lines) {
  return lines.reduce((sum, line) => sum + sumOf(line), 0);
}

/** A new line for a product. `unit` is {name, size, price}. */
export function productLine({ item, name }, unit, quantity, id) {
  return { id, item_id: item.id, name, unit: unit.name, unit_size: unit.size, price: unit.price,
    qty: roundQuantity(quantity) };
}

/** A line that has only a name and a sum, for goods that are not in the list. */
export function sumLine(name, sum, id) {
  return { id, item_id: null, name, unit: '', unit_size: 1, price: sum, qty: 1 };
}

/** Quantity that can be bought for a sum. Things like bread are sold only as whole pieces. */
export function quantityForSum(sum, price, unit) {
  if (!price) return 0;
  return isPartUnit(unit) ? roundQuantity(sum / price) : Math.max(1, Math.round(sum / price));
}

/** Line for "sugar for 5000". The written sum is kept if the goods can be divided. */
export function lineForSum(product, unit, sum, id) {
  const quantity = quantityForSum(sum, unit.price, unit.name);
  const line = productLine(product, unit, quantity, id);
  const fits = isPartUnit(unit.name) && lineTotal(quantity, unit.price, sum) !== null;
  return fits ? { ...line, total: sum } : line;
}

/** Adds a line. The same product with the same unit and price only gets a bigger quantity. */
export function addLine(lines, line) {
  const isSame = (old) => line.item_id && old.item_id === line.item_id
    && old.unit === line.unit && old.price === line.price;
  const place = lines.findIndex(isSame);
  if (place < 0) return [...lines, line];
  const old = lines[place];
  const { total: _oldTotal, ...merged } = { ...old, qty: roundQuantity(old.qty + line.qty) };
  // Two sums written by hand stay exact when they are added up.
  const keepsSum = old.total !== undefined || line.total !== undefined;
  const result = keepsSum ? { ...merged, total: sumOf(old) + sumOf(line) } : merged;
  return lines.map((other, index) => (index === place ? result : other));
}

/** Changes the quantity by one step. A line with nothing left is removed. */
export function stepLine(lines, id, direction) {
  return lines
    .map((line) => {
      if (line.id !== id) return line;
      const { total: _total, ...rest } = line;
      return { ...rest, qty: roundQuantity(line.qty + direction * stepOf(line.unit)) };
    })
    .filter((line) => line.qty > 0);
}

/** Replaces one line, or removes it if the new one is null. */
export function replaceLine(lines, id, newLine) {
  return lines.flatMap((line) => {
    if (line.id !== id) return [line];
    return newLine ? [newLine] : [];
  });
}

/** Lines sold below their cost: [{name, total, cost_total}]. Needs the cost on this phone. */
export function lossLines(lines, items) {
  return lines.flatMap((line) => {
    const cost = items.get(line.item_id)?.cost ?? null;
    if (cost === null) return [];
    const costTotal = whole(line.qty * line.unit_size * cost);
    const total = sumOf(line);
    return total < costTotal ? [{ name: line.name, total, cost_total: costTotal }] : [];
  });
}
