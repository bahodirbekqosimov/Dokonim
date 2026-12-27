// Fast typing of a purchase in one line: "shakar 2, non 2", "shakar 5000s", "boshqa 12000".
import { lineForSum, productLine, sumLine } from './basket.js';
import { isPartUnit, unitsOf } from './catalog/units.js';
import { latePattern } from './texts/pattern.js';
import { findByName, searchKey } from './texts/search.js';

const THOUSAND = /^(k|ming|минг|тыс)$/i;
const SUM_WORD = /^(s|so['‘ʻ]?m|som|sum|сум|сўм)$/i;
const numberPattern = latePattern("^[x×*]?(\\d+(?:[.,]\\d+)?)(\\p{L}['‘ʻ\\p{L}]*)?$", 'u');
const OTHER = ['boshqa', 'boshka', 'other', 'drugoe', 'diger', 'baska'];

/** Reads "2", "x20", "5000s" or "5ming". Returns {value, isSum, isCount} or null. */
function readAmount(word) {
  const parts = numberPattern().exec(word);
  if (!parts) return null;
  const [, digits, ending = ''] = parts;
  const value = Number(digits.replace(',', '.'));
  if (THOUSAND.test(ending)) return { value: value * 1000, isSum: true };
  if (SUM_WORD.test(ending)) return { value, isSum: true };
  if (ending) return null; // "50x" or "8mm" is a part of a name
  return { value, isSum: false, isCount: /^[x×*]/.test(word) };
}

/** Splits a part into words and joins "12 000" and "5 ming" into one word. */
function wordsOf(text) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  for (let index = words.length - 1; index > 0; index -= 1) {
    const isGroup = /^\d{3}$/.test(words[index]) && /^\d{1,3}$/.test(words[index - 1]);
    const isEnding = (THOUSAND.test(words[index]) || SUM_WORD.test(words[index]))
      && /^\d+([.,]\d+)?$/.test(words[index - 1]);
    if (isGroup || isEnding) words.splice(index - 1, 2, words[index - 1] + words[index]);
  }
  return words;
}

/** The unit written after the quantity ("2 qop"), or the base unit. */
function chooseUnit(units, word) {
  const key = searchKey(word);
  return units.find((unit) => searchKey(unit.name) === key) ?? null;
}

/** One part of the text as a basket line: {text, line} or {text, name} if nothing is found. */
function readPart(text, products, newId) {
  const words = wordsOf(text);
  if (OTHER.includes(searchKey(words[0]))) {
    const amount = readAmount(words.at(-1));
    const name = words.slice(1, amount ? -1 : undefined).join(' ');
    return { text, name, isTyped: true, line: amount ? sumLine(name || 'Boshqa mol', amount.value, newId()) : null };
  }

  let unitWord = null;
  if (words.length > 2 && !readAmount(words.at(-1)) && readAmount(words.at(-2))) unitWord = words.pop();
  let amount = words.length > 1 ? readAmount(words.at(-1)) : null;
  let nameWords = amount ? words.slice(0, -1) : words;
  if (!amount && words.length > 1 && readAmount(words[0])) {
    amount = readAmount(words[0]);
    nameWords = words.slice(1);
  }
  // The number may belong to the name: "mix 100", "bolt 8".
  const whole = amount && !amount.isSum && !amount.isCount && !unitWord
    ? findByName(products, words.join(' '))[0] : null;
  const product = whole ?? findByName(products, nameWords.join(' '))[0];
  if (whole) amount = null;
  const isTyped = Boolean(amount || unitWord);
  if (!product) return { text, name: nameWords.join(' '), isTyped, line: null };

  const units = unitsOf(product.item);
  const unit = (unitWord && chooseUnit(units, unitWord)) ?? units[0];
  const value = amount?.value ?? 1;
  // "shakar 5000" means money: nobody buys 5000 kg of sugar.
  const looksLikeSum = !amount?.isCount && ((isPartUnit(unit.name) && value >= 100)
    || (value >= 1000 && unit.price > 0 && value >= unit.price));
  const line = amount?.isSum || looksLikeSum
    ? lineForSum(product, unit, value, newId()) : productLine(product, unit, value, newId());
  return { text, name: product.name, isTyped, line };
}

/**
 * Reads the whole text. Products are {item, name}. Returns {isPurchase, parts}: a plain word is
 * only a search, but a number or a comma makes it a purchase.
 */
export function readPurchase(text, products, newId) {
  const texts = text.replace(/(\d),(\d)/g, '$1.$2').split(/[,+;\n]/).map((part) => part.trim())
    .filter(Boolean);
  const parts = [];
  for (const part of texts) {
    const amount = /^\S+$/.test(part) ? readAmount(part) : null;
    const before = parts.at(-1);
    if (amount && before && !before.isTyped) {
      parts[parts.length - 1] = readPart(`${before.text} ${part}`, products, newId); // "non, 2"
    } else if (amount && amount.value >= 100 && !amount.isCount) {
      parts.push({ text: part, name: '', isTyped: true, line: sumLine('Boshqa mol', amount.value, newId()) });
    } else {
      parts.push(readPart(part, products, newId));
    }
  }
  return { isPurchase: parts.length > 1 || parts.some((part) => part.isTyped), parts };
}
