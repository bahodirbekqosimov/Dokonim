// Finds all texts of the website and of the Android app and checks that every language has them.
// Run: node scripts/texts.mjs          shows what is missing
//      node scripts/texts.mjs --list   prints all texts as JSON
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const LANGUAGES = ['ru', 'en', 'tr', 'kk', 'ky', 'tg', 'kaa', 'ar'];
const ONLY_UZBEK = 'src/admin'; // the administrator's panel is not translated
const STRING = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"`;
const CALL = new RegExp(`\\b(?:t|mark)\\(\\s*(${STRING})`, 'g');

/** All code files of a folder. */
function codeFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (path === ONLY_UZBEK) return [];
    if (entry.isDirectory()) return codeFiles(path);
    return /\.jsx?$/.test(entry.name) ? [path] : [];
  });
}

/** Texts inside t('...') and mark('...'), and the names of trades, categories, goods and units. */
export function allTexts() {
  const texts = new Set();
  for (const path of [...codeFiles('src'), ...codeFiles('../mobile/src')]) {
    for (const [, literal] of readFileSync(path, 'utf8').matchAll(CALL)) {
      texts.add(new Function(`return ${literal}`)());
    }
  }
  for (const type of JSON.parse(readFileSync('src/core/catalog/trade_types.json', 'utf8'))) {
    for (const text of [type.name, ...type.units, ...type.categories, ...type.goods.map((one) => one.name)]) {
      texts.add(text);
    }
  }
  return [...texts].sort();
}

const texts = allTexts();
if (process.argv.includes('--list')) {
  console.log(JSON.stringify(texts));
} else {
  let missing = 0;
  for (const language of LANGUAGES) {
    const dictionary = JSON.parse(readFileSync(`src/core/languages/${language}.json`, 'utf8'));
    const absent = texts.filter((text) => !dictionary[text]);
    const broken = texts.filter((text) => dictionary[text]
      && [...text.matchAll(/\{\w+\}/g)].some(([place]) => !dictionary[text].includes(place)));
    missing += absent.length + broken.length;
    console.log(`${language}: ${texts.length} texts, missing ${absent.length}, without a value ${broken.length}`);
    for (const text of [...absent, ...broken].slice(0, 5)) console.log(`  ${text}`);
  }
  process.exitCode = missing > 0 ? 1 : 0;
}
