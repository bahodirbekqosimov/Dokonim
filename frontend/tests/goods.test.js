// The product form warns about prices below the cost.
import { expect, test } from 'vitest';
import { belowCost } from '../src/core/data/goods.js';

/** Values of the form. Everything that is not given is empty. */
const form = (values) => ({ name: 'Shakar', price: '', cost: '', sizes: [], units: [], ...values });
const costOf = (id) => ({ s42: 90000.4, s43: null })[id];

test.each([
  ['a normal price', { price: 14000, cost: 12000 }, []],
  ['the same price', { price: 12000, cost: 12000 }, []],
  ['no cost written', { price: 14000 }, []],
  ['below the cost', { price: 8000, cost: 10000 }, [['Shakar', 8000, 10000]]],
  ['a bag cheaper than its kilograms', { price: 14000, cost: 12000,
    units: [{ name: 'qop', size: '50', price: 550000 }, { name: 'tonna', size: '1000', price: '' }] },
  [['Shakar, qop', 550000, 600000]]],
  ['sizes have their own cost, a new one takes it from the form', { price: '', cost: 50000, sizes: [
    { id: 's42', name: '42', price: 80000 }, { id: 's43', name: '43', price: 80000 }, { name: '44', price: 45000 }] },
  [['Shakar 42', 80000, 90000], ['Shakar 44', 45000, 50000]]],
  ['a part of a sum more is not a loss', { sizes: [{ id: 's42', name: '42', price: 90000 }] }, []],
])('%s', (_name, values, expected) => {
  expect(belowCost(form(values), costOf).map((row) => [row.name, row.price, row.cost])).toEqual(expected);
});
