// @vitest-environment happy-dom
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'vitest';
import { LOCALES, createTranslator, translateElements } from '../../site/src/i18n.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const loadMessages = (code) => JSON.parse(read(`site/lang/${code}.json`));
// Scripts and links are dropped so the test DOM does not try to load them.
const parseIndexHtml = () =>
  new DOMParser().parseFromString(
    read('site/index.html').replace(/<script[\s\S]*?<\/script>|<link[^>]*>/g, ''),
    'text/html',
  );

const en = loadMessages('en');
const PLACEHOLDER = /\{(\w+)\}/g;
const placeholders = (text) =>
  [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))].sort();
const englishText = (message) => (typeof message === 'string' ? message : message.other);

it('has a translation file for every supported language and nothing else', () => {
  const files = readdirSync(path.join(root, 'site/lang'))
    .map((file) => file.replace(/\.json$/, ''))
    .sort();
  assert.deepEqual(files, LOCALES.map(({ code }) => code).sort());
});

describe.each(LOCALES.filter(({ code }) => code !== 'en'))('$code translation', ({ code }) => {
  const messages = loadMessages(code);
  const plural = new Intl.PluralRules(code);
  const categories = plural.resolvedOptions().pluralCategories;
  /** Plural forms used for exactly one number may spell it out ("one prompt") without {count}. */
  const singleNumber = (form) =>
    Array.from({ length: 1001 }, (_, n) => plural.select(n)).filter((f) => f === form).length === 1;

  it('has exactly the English keys', () => {
    const missing = Object.keys(en).filter((key) => !(key in messages));
    const extra = Object.keys(messages).filter((key) => !(key in en));
    assert.deepEqual({ missing, extra }, { missing: [], extra: [] });
  });

  it('keeps the placeholders and uses the plural forms of the language', () => {
    const problems = [];
    for (const [key, english] of Object.entries(en)) {
      const message = messages[key];
      const expected = placeholders(englishText(english));
      if (typeof message === 'string') {
        if (!message.trim()) problems.push(`${key}: empty`);
        if (`${placeholders(message)}` !== `${expected}`) problems.push(`${key}: placeholders`);
        continue;
      }
      if (typeof english === 'string' || !message || typeof message.other !== 'string') {
        problems.push(
          `${key}: must be ${typeof english === 'string' ? 'a string' : 'plural forms with "other"'}`,
        );
        continue;
      }
      for (const [form, text] of Object.entries(message)) {
        if (!categories.includes(form))
          problems.push(`${key}: "${form}" is not a ${code} plural form`);
        if (typeof text !== 'string' || !text.trim()) {
          problems.push(`${key}.${form}: empty`);
          continue;
        }
        const required = expected.filter((name) => name !== 'count' || !singleNumber(form));
        const found = placeholders(text);
        const ok =
          required.every((name) => found.includes(name)) &&
          found.every((name) => expected.includes(name));
        if (!ok) problems.push(`${key}.${form}: placeholders`);
      }
    }
    assert.deepEqual(problems, []);
  });
});

describe('English messages', () => {
  const sources = readdirSync(path.join(root, 'site/src'))
    .filter((file) => file.endsWith('.js'))
    .map((file) => read(`site/src/${file}`))
    .join('\n');
  const markupKeys = [...read('site/index.html').matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)].map(
    (m) => m[1],
  );
  const namespaces = new Set(Object.keys(en).map((key) => key.split('.')[0]));
  const codeKeys = [...sources.matchAll(/'([a-z][a-zA-Z]*(?:\.[a-zA-Z]+)+)'/g)]
    .map((m) => m[1])
    .filter((key) => namespaces.has(key.split('.')[0]));

  it('are all used by the code or the markup', () => {
    const unused = Object.keys(en).filter(
      (key) => !markupKeys.includes(key) && !sources.includes(`'${key}'`),
    );
    assert.deepEqual(unused, []);
  });

  it('exist for every key used by the code and the markup', () => {
    assert.ok(codeKeys.length > 20);
    assert.deepEqual(
      [...markupKeys, ...codeKeys].filter((key) => !(key in en)),
      [],
    );
  });
});

describe('index.html', () => {
  it('contains the English texts, so the page reads well before translations load', () => {
    const document = parseIndexHtml();
    const problems = [];
    for (const element of document.querySelectorAll('[data-i18n]')) {
      const key = element.dataset.i18n;
      const text = element.textContent.replace(/\s+/g, ' ').trim();
      // Translating replaces the whole content of the element.
      if (element.children.length) problems.push(`${key}: has child elements`);
      if (text !== en[key]) problems.push(`${key}: "${text}"`);
    }
    for (const attribute of ['aria-label', 'placeholder', 'title']) {
      for (const element of document.querySelectorAll(`[data-i18n-${attribute}]`)) {
        const key = element.getAttribute(`data-i18n-${attribute}`);
        const shortcut =
          attribute === 'title' && element.dataset.shortcut ? ` (${element.dataset.shortcut})` : '';
        const value = element.getAttribute(attribute);
        if (value !== `${en[key]}${shortcut}`) problems.push(`${key} ${attribute}: "${value}"`);
      }
    }
    assert.deepEqual(problems, []);
  });

  it('is translated by translateElements, including keyboard shortcuts in titles', () => {
    const document = parseIndexHtml();
    const de = loadMessages('de');
    translateElements(document, createTranslator('de', de, en));
    const $ = (selector) => document.querySelector(selector);
    assert.equal($('#search').getAttribute('placeholder'), de['search.placeholder']);
    assert.equal($('#help-button').getAttribute('aria-label'), de['help.title']);
    assert.equal($('#help-button').getAttribute('title'), `${de['help.title']} (?)`);
    assert.equal($('#clear-filters').textContent, de['toolbar.clear']);
    assert.equal($('#random-button').getAttribute('title'), `${de['help.random']} (R)`);
  });

  it('keeps the English texts when there are no translations', () => {
    const document = parseIndexHtml();
    translateElements(document, createTranslator('en', {}));
    const $ = (selector) => document.querySelector(selector);
    assert.equal($('#search').getAttribute('placeholder'), en['search.placeholder']);
    assert.equal($('#help-button').getAttribute('title'), `${en['help.title']} (?)`);
    assert.equal($('#clear-filters').textContent.trim(), en['toolbar.clear']);
  });
});
