// Search that finds a name written in any alphabet: "Шакар", "shakar" and "şakar" are the same.
import { BETWEEN_WORDS } from './letters.js';

const LATIN = {
  ә: 'a', ө: 'o', ү: 'u', ұ: 'u', і: 'i', ң: 'n', һ: 'x', ӣ: 'i', ӯ: 'u', ҷ: 'j', а: 'a', б: 'b',
  в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh',
  щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'k', ғ: 'g', ҳ: 'x',
};
const TURKIC = { ö: 'o', ğ: 'g', ş: 'sh', ç: 'ch', ü: 'u', ı: 'i' };

/** A name as simple Latin letters, so different spellings become equal. */
export function searchKey(text) {
  return String(text ?? '').toLowerCase()
    .replace(/[öğşçüı]/g, (letter) => TURKIC[letter])
    .replace(/[а-яёўқғҳәөүұіңһӣӯҷ]/g, (letter) => LATIN[letter] ?? letter)
    .replace(/['\u2019\u02BB\u02BC\u2018`]/g, '')
    .replace(/q/g, 'k').replace(/ts/g, 's')
    // People mix up h and x, but not in "sh" and "ch".
    .replace(/(^|[^sc])h/g, '$1x')
    // "pyat" and "pat" sound the same.
    .replace(/([bcdfgjklmnprstvxz])y(?=[aeiou])/g, '$1')
    .replace(BETWEEN_WORDS, ' ')
    .trim();
}

/** True if the name contains the searched word. A number must stand alone: 8 does not find 18. */
function hasWord(key, word) {
  if (/^\d+$/.test(word)) return new RegExp(`(^|[^0-9])${word}([^0-9]|$)`).test(key);
  // The last letter may be wrong or missing in long words.
  return key.includes(word) || (word.length >= 4 && key.includes(word.slice(0, -1)));
}

/** Rows that match the text, best first. `nameOf(row)` gives the name to look in. */
export function findByName(rows, text, nameOf = (row) => row.name) {
  const key = searchKey(text);
  if (!key) return [];
  const words = key.split(' ');
  const found = [];
  for (const row of rows) {
    const name = searchKey(nameOf(row));
    if (!words.every((word) => hasWord(name, word))) continue;
    const startsWord = name.split(' ').some((part) => part.startsWith(words[0]));
    found.push({ row, place: name.startsWith(key) ? 0 : startsWord ? 1 : 2 });
  }
  return found.sort((one, two) => one.place - two.place).map(({ row }) => row);
}

/** Customers by name, note or part of the phone number. */
export function findPeople(people, text) {
  const digits = text.replace(/\D/g, '');
  const byPhone = digits.length >= 2
    ? people.filter((person) => person.phone?.includes(digits)) : [];
  const byName = findByName(people, text, (person) => `${person.name} ${person.note ?? ''}`);
  return [...new Set([...byName, ...byPhone])];
}

/** Leaves only the first of the names that sound the same: "Yog' va sut" and "Yoğ va sut" are one. */
export function uniqueNames(names) {
  const found = new Map();
  for (const name of names) {
    const key = searchKey(name);
    if (!found.has(key)) found.set(key, name);
  }
  return [...found.values()];
}
