// Basket and fast typing.
import { describe, expect, test } from 'vitest';
import { addLine, basketTotal, lineForSum, lossLines, productLine, stepLine } from '../src/core/basket.js';
import { unitsOf } from '../src/core/catalog/units.js';
import { mostSold, namesWithSizes } from '../src/core/data/goods.js';
import { smsText, toCyrillicFree } from '../src/core/texts/receipt.js';
import { findByName, searchKey, uniqueNames } from '../src/core/texts/search.js';
import { createTranslator, LANGUAGES, loadDictionary } from '../src/core/texts/translate.js';
import { toCyrillic, toNewLatin } from '../src/core/texts/uzbek.js';
import { readPurchase } from '../src/core/typing.js';

/** A product for the tests. */
const product = (id, name, unit, price, units = []) => ({ name, item: { id, name, unit, price, units } });

const GOODS = [
  product('sugar', 'Shakar', 'kg', 14000, [{ name: 'qop', size: 50, price: 650000 }]),
  product('bread', 'Non', 'dona', 3000), product('nail', 'Mix 100 mm', 'kg', 18000),
  product('bolt', 'Bolt 8', 'dona', 1500), product('water', 'Suv, 1,5 litr', 'dona', 4000),
];
let count = 0;
const newId = () => `line${count += 1}`;

/** Lines of a typed text in a short form: "Shakar 2 kg 28000". */
function read(text) {
  return readPurchase(text, GOODS, newId).parts.map(({ line, text: part }) =>
    (line ? `${line.name} ${line.qty} ${line.unit} ${basketTotal([line])}`.replace('  ', ' ') : `? ${part}`));
}

describe('fast typing', () => {
  test.each([
    ['shakar 2, non 2', ['Shakar 2 kg 28000', 'Non 2 dona 6000']],
    ['shakar 0,5 + 3 non', ['Shakar 0.5 kg 7000', 'Non 3 dona 9000']],
    ['shakar 5000', ['Shakar 0.357 kg 5000']],
    ['shakar 5000s, non 9000', ['Shakar 0.357 kg 5000', 'Non 3 dona 9000']],
    ['shakar 5 ming', ['Shakar 0.357 kg 5000']],
    ['shakar 2 qop', ['Shakar 2 qop 1300000']],
    ['mix 100', ['Mix 100 mm 1 kg 18000']],
    ['bolt 8 x20', ['Bolt 8 20 dona 30000']],
    ['boshqa 12 000', ['Boshqa mol 1 12000']],
    ['boshqa kley 12000', ['kley 1 12000']],
    ['non, 2', ['Non 2 dona 6000']],
    ['шакар 2', ['Shakar 2 kg 28000']],
    ['olma 3', ['? olma 3']],
  ])('%s', (text, expected) => {
    expect(read(text)).toEqual(expected);
  });

  test('one word is only a search', () => {
    expect(readPurchase('shakar', GOODS, newId).isPurchase).toBe(false);
  });
});

describe('basket', () => {
  const [sugar, bread] = GOODS;
  const [kilogram, bag] = unitsOf(sugar.item);

  test('the same product is added to its line', () => {
    let lines = addLine([], productLine(sugar, kilogram, 1, 'a'));
    lines = addLine(lines, lineForSum(sugar, kilogram, 5000, 'b'));
    lines = addLine(lines, productLine(sugar, bag, 1, 'c'));
    expect(lines).toHaveLength(2);
    expect(basketTotal(lines)).toBe(14000 + 5000 + 650000);
  });
  test('minus removes the last piece', () => {
    const lines = addLine([], productLine(bread, unitsOf(bread.item)[0], 1, 'a'));
    expect(stepLine(lines, 'a', 1)[0].qty).toBe(2);
    expect(stepLine(lines, 'a', -1)).toEqual([]);
  });
  test('loss is found only when the cost is known', () => {
    const lines = [productLine(sugar, bag, 1, 'a'), productLine(bread, unitsOf(bread.item)[0], 1, 'b')];
    expect(lossLines(lines, new Map([['sugar', { cost: 13500 }], ['bread', {}]])))
      .toEqual([{ name: 'Shakar', total: 650000, cost_total: 675000 }]);
  });
});

describe('texts', () => {
  test('alphabets', () => {
    expect(toNewLatin("Qo'shimcha to'lov, g'isht, choy")).toBe('Qöşimça tölov, ğişt, çoy');
    expect(toCyrillic("Yo'q, Yangi mol, eski, qo'shiq, SMS")).toBe('Йўқ, Янги мол, эски, қўшиқ, СМС');
  });
  test('values stay in their places in every alphabet', () => {
    const text = "«{shop}» do'konidan {days} kun";
    const values = { shop: 'Baraka', days: 3 };
    expect(createTranslator('uz')(text, values)).toBe('«Baraka» dökonidan 3 kun');
    expect(createTranslator('uzo')(text, values)).toBe("«Baraka» do'konidan 3 kun");
    expect(createTranslator('uzc')(text, values)).toBe('«Baraka» дўконидан 3 кун');
    expect(createTranslator('ru', { [text]: '{days} дня, «{shop}»' })(text, values)).toBe('3 дня, «Baraka»');
  });
  test('every language of the list can be opened, and only Uzbek needs no dictionary', async () => {
    const withoutDictionary = [];
    for (const { code } of LANGUAGES) {
      if (Object.keys(await loadDictionary(code)).length === 0) withoutDictionary.push(code);
    }
    expect(withoutDictionary).toEqual(['uz', 'uzo', 'uzc']);
  });
  test('an SMS gets plain signs but keeps its letters, a printer gets plain letters too', () => {
    expect(smsText('«Барака» do’koni · 2 × 3\u00a0000 → qarz… − 5')).toBe('"Барака" do\'koni - 2 x 3 000 -> qarz... - 5');
    expect(toCyrillicFree('«Барака» dökoni · 2 × 3')).toBe('"Baraka" do\'koni - 2 x 3');
  });
  test('takes away signs and emoji but keeps the letters of every alphabet', () => {
    expect(searchKey('☎️ Ali 📱 aka!')).toBe(searchKey('ali aka'));
    expect(searchKey('أحمد علي')).toBe('أحمد علي');
    expect(uniqueNames(["Yog' va sut", 'Yoğ va sut', 'Non'])).toEqual(["Yog' va sut", 'Non']);
  });

  test('the most sold goods come first, and a size counts for its main product', () => {
    const items = [{ id: 'bread', name: 'Non' }, { id: 'shoes', name: 'Krossovka' }, { id: 'salt', name: 'Tuz' },
      { id: 's42', name: '42', parent_id: 'shoes' }, { id: 's43', name: '43', parent_id: 'shoes' }];
    const counts = new Map([['bread', 3], ['s42', 2], ['s43', 2]]);
    expect(mostSold(items, counts, 2).map((item) => item.id)).toEqual(['shoes', 'bread']);
    expect(namesWithSizes(items).get('shoes')).toBe('Krossovka 42 43');
  });

  test('a name is found in any alphabet', () => {
    expect(new Set(['Шакар', 'shakar', 'Şakar'].map(searchKey)).size).toBe(1);
    expect(findByName(GOODS, 'shkar')).toEqual([]);
    expect(findByName(GOODS, 'сув')[0].item.id).toBe('water');
  });
});
