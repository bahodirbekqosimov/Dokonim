// What is a letter in any alphabet. The engine of the Android app does not know \p{L},
// so the signs that are not letters are listed: spaces, punctuation, arithmetic, arrows and emoji.
const SIGNS = '\\s\\u0000-\\u002f\\u003a-\\u0040\\u005b-\\u0060\\u007b-\\u00bf\\u00d7\\u00f7'
  + '\\u2000-\\u2bff\\u3000-\\u303f\\ufe00-\\ufe0f\\ud800-\\udfff';

/** One letter, as a part of a bigger pattern. */
export const LETTER = `[^${SIGNS}\\d]`;

/** Everything that stands between two words. */
export const BETWEEN_WORDS = new RegExp(`[${SIGNS}]+`, 'g');
