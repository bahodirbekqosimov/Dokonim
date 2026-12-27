// The 10 languages of the app. The Uzbek text itself is the key of a translation.
import { toCyrillic, toNewLatin } from './uzbek.js';

export const LANGUAGES = [
  { code: 'uz', name: 'Özbekça (lotin)', flag: '🇺🇿', page: 'uz' },
  { code: 'uzc', name: 'Ўзбекча (кирилл)', flag: '🇺🇿', page: 'uz-Cyrl' },
  { code: 'ru', name: 'Русский', flag: '🇷🇺', page: 'ru' },
  { code: 'en', name: 'English', flag: '🇬🇧', page: 'en' },
  { code: 'kaa', name: 'Qaraqalpaqsha', flag: '', page: 'kaa' },
  { code: 'kk', name: 'Қазақша', flag: '🇰🇿', page: 'kk' },
  { code: 'ky', name: 'Кыргызча', flag: '🇰🇬', page: 'ky' },
  { code: 'tg', name: 'Тоҷикӣ', flag: '🇹🇯', page: 'tg' },
  { code: 'tr', name: 'Türkçe', flag: '🇹🇷', page: 'tr' },
  { code: 'ar', name: 'العربية', flag: '🇸🇦', page: 'ar' },
];

/** Marks a text that is translated later, so scripts/texts.mjs can find it. */
export const mark = (text) => text;

/** Changes the letters of a text, but not the names of places like {shop}. */
function convert(text, change) {
  return text.split(/(\{\w+\})/).map((part) => (part.startsWith('{') ? part : change(part))).join('');
}

/** Puts values into places like {name}. */
function fill(text, values) {
  return text.replace(/\{(\w+)\}/g, (place, name) => values[name] ?? place);
}

/**
 * Creates the function t(text, values) for one language.
 * `dictionary` is {Uzbek text: translation}. An unknown text stays Uzbek.
 */
export function createTranslator(language, dictionary = {}) {
  return (text, values) => {
    const result = language === 'uzc' ? convert(text, toCyrillic)
      : dictionary[text] ?? convert(text, toNewLatin);
    return values ? fill(result, values) : result;
  };
}

/** The dictionary of a language. Uzbek needs none: both alphabets are made from the same text. */
export async function loadDictionary(language) {
  if (language === 'uz' || language === 'uzc') return {};
  // The comment is for the Android app: it keeps all languages in its one file.
  const file = await import(/* webpackMode: "eager" */ `../languages/${language}.json`);
  return file.default;
}
