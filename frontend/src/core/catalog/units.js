// Units of goods: which ones are sold in parts, quick quantities and the step of the − and + buttons.
import { mark } from '../texts/translate.js';

export const UNITS = [
  mark('dona'), mark('kg'), mark('litr'), mark('metr'), mark('m²'), mark('pachka'), mark('quti'),
  mark('qop'), mark('tonna'), mark("o'ram"), mark('komplekt'), mark('juft'), mark('porsiya'),
  mark('xizmat'), mark('oy'), mark('kun'), mark('dars'), mark('seans'), mark("to'plam"),
];

const PART_UNITS = {
  kg: [0.25, 0.5, 1, 1.5, 2, 3], litr: [0.5, 1, 1.5, 2, 3, 5], metr: [1, 2, 5, 10, 20, 50],
  'm²': [1, 2, 5, 10, 20, 50], tonna: [0.5, 1, 2, 3, 5, 10],
};
const STEPS = { kg: 0.5, litr: 0.5, tonna: 0.5 };

/** True for units like kg, where 0.357 is a normal quantity. */
export const isPartUnit = (unit) => unit in PART_UNITS;

/** Quantities for the quick buttons. */
export const quickQuantities = (unit) => PART_UNITS[unit] ?? [1, 2, 3, 5, 10, 20];

/** How much one press of − or + changes. */
export const stepOf = (unit) => STEPS[unit] ?? 1;

/** All units of a product: the base one and the bigger ones with their size and price. */
export function unitsOf(item) {
  return [
    { name: item.unit, size: 1, price: item.price },
    ...item.units.map((unit) => ({
      name: unit.name, size: Number(unit.size),
      price: unit.price ?? Math.round(item.price * Number(unit.size)),
    })),
  ];
}
