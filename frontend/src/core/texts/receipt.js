// Plain texts for receipt printers and SMS.

// Signs that a cheap printer does not know. In an SMS one such sign makes the whole message
// more than twice shorter (70 letters, not 160), so the shop would pay for more messages.
const SIGNS = {
  '№': 'N', '−': '-', '–': '-', '—': '-', '×': 'x', '·': '-', '«': '"', '»': '"', '“': '"', '”': '"', '→': '->', '…': '...',
  '’': "'", '‘': "'", 'ʻ': "'", 'ʼ': "'", '\u00a0': ' ',
};

// Letters that a printer does not know. Cheap ones have only plain Latin letters.
const LETTERS = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k',
  л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts',
  ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: "o'", қ: 'q',
  ғ: "g'", ҳ: 'h', ö: "o'", ğ: "g'", ş: 'sh', ç: 'ch', ü: 'u', ı: 'i', ...SIGNS,
};

/** Replaces letters the printer does not know. */
export function toCyrillicFree(text) {
  return [...text].map((letter) => {
    const small = letter.toLowerCase();
    const plain = LETTERS[small];
    if (plain === undefined) return /[\x20-\x7e\n]/.test(letter) ? letter : '';
    return letter === small ? plain : plain.charAt(0).toUpperCase() + plain.slice(1);
  }).join('');
}

/** The text of an SMS: the same words and letters, only the signs are plain. */
export function smsText(text) {
  return [...text].map((sign) => SIGNS[sign] ?? sign).join('');
}
