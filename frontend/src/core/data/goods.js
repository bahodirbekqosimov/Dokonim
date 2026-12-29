// Lists of goods: what can be sold, what is running out.
import { roundQuantity, whole } from '../rules/money.js';
import { readNumber } from '../texts/format.js';
import { searchKey } from '../texts/search.js';
import { activeRows } from './tables.js';

/** Goods of a branch sorted by name. Sizes stand right after their main product. */
export function listItems(tables, branchId) {
  return activeRows(tables, 'items').filter((item) => item.branch_id === branchId)
    .sort((one, two) => one.name.localeCompare(two.name));
}

/** Sizes of a product, for example "42" and "43" of shoes. */
export function sizesOf(items, itemId) {
  return items.filter((item) => item.parent_id === itemId);
}

/** Full name of a product: a size also has the name of its main product. */
export function fullName(item, tables) {
  const parent = tables.items.get(item.parent_id);
  return parent ? `${parent.name} ${item.name}` : item.name;
}

/** What can be put into a basket: sizes, and products without sizes. */
export function sellableItems(tables, branchId) {
  const items = listItems(tables, branchId);
  const withSizes = new Set(items.map((item) => item.parent_id).filter(Boolean));
  return items.filter((item) => !withSizes.has(item.id))
    .map((item) => ({ item, name: fullName(item, tables) }));
}

/** Goods at or below their minimum, with how much to order. */
export function lowItems(tables, branchId) {
  return sellableItems(tables, branchId)
    .filter(({ item }) => item.tracks_stock && item.min_stock > 0 && item.stock <= item.min_stock)
    .map(({ item, name }) => ({
      item, name, order: roundQuantity(Math.max(item.min_stock, 2 * item.min_stock - item.stock)),
    }));
}

/**
 * What the product form would sell below its cost: [{name, price, cost}] for the product itself, its sizes
 * and its bigger units. `costOf(sizeId)` gives the cost of an old size, because the form does not change it.
 */
export function belowCost({ name, price, cost, sizes, units }, costOf) {
  const rows = [
    ...(sizes.length === 0 ? [{ name, price, cost }] : []),
    ...sizes.map((size) => ({ name: `${name} ${size.name}`, price: size.price,
      cost: size.id ? costOf(size.id) : cost })),
    // A unit without its own price costs as much as its pieces, so only a written price is compared.
    ...units.map((unit) => ({ name: `${name}, ${unit.name}`, price: unit.price, cost: cost * readNumber(unit.size) })),
  ];
  return rows.map((row) => ({ ...row, cost: whole(Number(row.cost) || 0) }))
    .filter((row) => row.price !== '' && row.price < row.cost);
}

/** Names of categories that are in use, in alphabetical order. */
export function categoriesOf(items) {
  return [...new Set(items.map((item) => item.category).filter(Boolean))]
    .sort((one, two) => one.localeCompare(two));
}

/** How often each product was sold lately: Map(itemId -> times). Popular goods come first. */
export function saleCounts(tables) {
  const counts = new Map();
  for (const sale of activeRows(tables, 'sales')) {
    for (const line of sale.lines) {
      if (line.item_id) counts.set(line.item_id, (counts.get(line.item_id) ?? 0) + 1);
    }
  }
  return counts;
}

/** Main products that are sold most often. Sales of a size belong to its main product. */
export function mostSold(items, counts, limit) {
  const sold = new Map();
  for (const item of items) {
    const mainId = item.parent_id ?? item.id;
    sold.set(mainId, (sold.get(mainId) ?? 0) + (counts.get(item.id) ?? 0));
  }
  return items.filter((item) => !item.parent_id)
    .sort((one, two) => sold.get(two.id) - sold.get(one.id)).slice(0, limit);
}

/** Every main product with the names of its sizes, for the search: Map(itemId -> "Krossovka 42 43"). */
export function namesWithSizes(items) {
  const names = new Map(items.filter((item) => !item.parent_id).map((item) => [item.id, item.name]));
  for (const item of items) {
    if (names.has(item.parent_id)) names.set(item.parent_id, `${names.get(item.parent_id)} ${item.name}`);
  }
  return names;
}

/** Product with this barcode. */
export function findByBarcode(sellable, code) {
  return sellable.find(({ item }) => item.barcode && searchKey(item.barcode) === searchKey(code));
}
