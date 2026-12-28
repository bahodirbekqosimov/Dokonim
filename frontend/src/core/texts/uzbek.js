// Uzbek alphabets. Texts in the code are written in the old Latin letters (o', g', sh, ch).
// The screen shows them as they are, in the new Latin alphabet (ö, ğ, ş, ç) or in Cyrillic.
const APOSTROPHE = "['\u2019\u02BB\u02BC\u2018`]";
const WORD = /[A-Za-z]+(?:['\u2019\u02BB\u02BC\u2018][A-Za-z]*)*/g;
const VOWELS = 'aeiou';

const CYRILLIC = {
  a: 'а', b: 'б', c: 'с', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л',
  m: 'м', n: 'н', o: 'о', p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', w: 'в', x: 'х',
  y: 'й', z: 'з',
};
const SOFT_VOWELS = { a: 'я', e: 'е', o: 'ё', u: 'ю' };

/** One word in the new Latin alphabet: "to'lov" -> "tölov". */
function newLatinWord(word) {
  return word
    .replace(new RegExp(`([OoGg])${APOSTROPHE}`, 'g'),
      (_, letter) => ({ O: 'Ö', o: 'ö', G: 'Ğ', g: 'ğ' })[letter])
    .replace(/SH|Sh/g, 'Ş').replace(/sh/g, 'ş').replace(/CH|Ch/g, 'Ç').replace(/ch/g, 'ç');
}

/** Cyrillic letter for the Latin letters at this place: [letter, how many Latin letters it takes]. */
function cyrillicLetter(word, index) {
  const letter = word[index];
  const next = word[index + 1] ?? '';
  const isApostrophe = (text) => new RegExp(`^${APOSTROPHE}$`).test(text);
  if (letter === 'o' && isApostrophe(next)) return ['ў', 2];
  if (letter === 'g' && isApostrophe(next)) return ['ғ', 2];
  if (letter === 's' && next === 'h') return ['ш', 2];
  if (letter === 'c' && next === 'h') return ['ч', 2];
  // "yo'q" is y + o', not yo.
  const isYo = next === 'o' && isApostrophe(word[index + 2] ?? '');
  if (letter === 'y' && SOFT_VOWELS[next] && !isYo) return [SOFT_VOWELS[next], 2];
  if (letter === 'e' && (index === 0 || VOWELS.includes(word[index - 1]))) return ['э', 1];
  if (isApostrophe(letter)) return ['ъ', 1];
  return [CYRILLIC[letter] ?? letter, 1];
}

/** One word in Cyrillic. Capital letters stay capital. */
function cyrillicWord(word) {
  const small = word.toLowerCase();
  let result = '';
  for (let index = 0; index < small.length;) {
    const [letter, length] = cyrillicLetter(small, index);
    result += word[index] === small[index] ? letter : letter.toUpperCase();
    index += length;
  }
  const isAllCapital = word.length > 1 && word === word.toUpperCase();
  return isAllCapital ? result.toUpperCase() : result;
}

/** A text in the new Latin alphabet. */
export function toNewLatin(text) {
  return text.replace(WORD, newLatinWord);
}

/** A text in the Cyrillic alphabet. */
export function toCyrillic(text) {
  return text.replace(WORD, cyrillicWord);
}
