// Every page marks its own button of the menu, on the website and in the Android app.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { sectionOf } from '../src/core/sections.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the page of a customer belongs to "Mijozlar", however it was opened', () => {
  expect(['customer', 'reminders', 'customers', 'home'].map(sectionOf))
    .toEqual(['customers', 'customers', 'customers', 'home']);
});

test.each([['website', '../src'], ['Android app', '../../mobile/src']])('%s: all pages have a button', (_name, folder) => {
  const pages = [...read(`${folder}/screens/index.js`).match(/const PAGES = \{([^}]*)\}/)[1].matchAll(/(\w+):/g)]
    .map(([, name]) => name);
  const frame = read(`${folder}/ui/Frame.jsx`);
  const buttons = [...frame.matchAll(/name: '(\w+)'/g)].map(([, name]) => name);
  const inside = [...(frame.match(/INSIDE_MORE = \[([^\]]*)\]/)?.[1] ?? '').matchAll(/'(\w+)'/g)].map(([, name]) => name);
  expect(pages.length).toBeGreaterThan(15);
  expect(pages.filter((page) => ![...buttons, ...inside].includes(sectionOf(page)))).toEqual([]);
});
