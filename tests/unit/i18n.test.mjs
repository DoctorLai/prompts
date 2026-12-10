import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  LOCALES,
  createSwitchableTranslator,
  createTranslator,
  loadTranslator,
  localeInfo,
  negotiateLocale,
} from '../../site/src/i18n.js';

describe('negotiateLocale', () => {
  it('matches exact tags case-insensitively', () => {
    assert.equal(negotiateLocale(['pt-br']), 'pt-BR');
    assert.equal(negotiateLocale(['FR']), 'fr');
  });

  it('maps Chinese to Simplified or Traditional by script and region', () => {
    const cases = {
      zh: 'zh-CN',
      'zh-SG': 'zh-CN',
      'zh-Hans-HK': 'zh-CN',
      'zh-TW': 'zh-TW',
      'zh-HK': 'zh-TW',
      zh_MO: 'zh-TW',
      'zh-Hant': 'zh-TW',
    };
    for (const [tag, code] of Object.entries(cases))
      assert.equal(negotiateLocale([tag]), code, tag);
  });

  it('falls back to the base language, legacy codes and later preferences', () => {
    assert.equal(negotiateLocale(['en-GB']), 'en');
    assert.equal(negotiateLocale(['pt-PT']), 'pt-BR');
    assert.equal(negotiateLocale(['iw-IL']), 'he');
    assert.equal(negotiateLocale(['in']), 'id');
    assert.equal(negotiateLocale(['nb-NO', 'de-AT']), 'de');
    assert.equal(negotiateLocale(['xx', '', undefined]), DEFAULT_LOCALE);
    assert.equal(negotiateLocale(undefined), DEFAULT_LOCALE);
  });
});

describe('localeInfo', () => {
  it('describes the writing direction', () => {
    const rtl = LOCALES.filter(({ code }) => localeInfo(code).dir === 'rtl').map((l) => l.code);
    assert.deepEqual(rtl, ['ar', 'fa', 'he']);
    assert.deepEqual(localeInfo('nope'), { code: 'en', name: 'English', dir: 'ltr' });
  });
});

describe('createTranslator', () => {
  const t = createTranslator(
    'ru',
    {
      count: {
        one: '{count} промпт',
        few: '{count} промпта',
        many: '{count} промптов',
        other: '{count} промпта',
      },
      greeting: 'Привет, {name}!',
    },
    { onlyInEnglish: 'English {value}' },
  );

  it('picks the plural form for the count', () => {
    const counts = [1, 3, 11, 21, 1.5].map((count) => t('count', { count }));
    assert.deepEqual(counts, ['1 промпт', '3 промпта', '11 промптов', '21 промпт', '1,5 промпта']);
  });

  it('falls back to English, then to the key, and keeps unknown placeholders', () => {
    assert.equal(t('onlyInEnglish', { value: 2 }), 'English 2');
    assert.equal(t('missing.key'), 'missing.key');
    assert.equal(t('greeting'), 'Привет, {name}!');
  });

  it('localizes numbers and dates', () => {
    assert.equal(createTranslator('de', {}).number(1234.5), '1.234,5');
    assert.equal(createTranslator('en', {}).date('2026-12-08T00:00:00Z'), 'Dec 8, 2026');
    assert.equal(createTranslator('en', {}).date('2026-12-08T23:59:59Z'), 'Dec 8, 2026');
    assert.equal(createTranslator('en', {}).date('not a date'), '');
  });

  it('returns rich-text parts with the raw values', () => {
    const node = { nodeType: 1 };
    assert.deepEqual(t.parts('greeting', { name: node }), ['Привет, ', node, '!']);
    assert.deepEqual(t.parts('count', { count: 1000 }), ['1\u00a0000', ' промптов']);
  });
});

describe('createSwitchableTranslator', () => {
  it('keeps one function while the language changes', () => {
    const { t, set } = createSwitchableTranslator(createTranslator('en', { hi: 'Hello' }));
    assert.equal(t('hi'), 'Hello');
    set(createTranslator('de', { hi: 'Hallo' }));
    assert.deepEqual([t('hi'), t.locale, t.number(1000)], ['Hallo', 'de', '1.000']);
  });
});

describe('loadTranslator', () => {
  const files = {
    'lang/en.json?v=7': { hello: 'Hello', onlyEnglish: 'English' },
    'lang/de.json?v=7': { hello: 'Hallo' },
  };
  const fakeFetch = async (url) =>
    url in files ? { ok: true, json: async () => files[url] } : { ok: false, status: 404 };

  it('loads the locale with English as the fallback', async () => {
    const t = await loadTranslator('de', { fetch: fakeFetch, version: '7' });
    assert.deepEqual([t.locale, t('hello'), t('onlyEnglish')], ['de', 'Hallo', 'English']);
  });

  it('uses English when the locale cannot be loaded', async () => {
    const t = await loadTranslator('fr', { fetch: fakeFetch, version: '7' });
    assert.deepEqual([t.locale, t('hello')], ['en', 'Hello']);
  });

  it('never fails, even when English cannot be loaded either', async () => {
    const withoutEnglish = async (url) =>
      url.startsWith('lang/de.json') ? fakeFetch(url) : { ok: false, status: 503 };
    const german = await loadTranslator('de', { fetch: withoutEnglish, version: '7' });
    assert.deepEqual(
      [german.locale, german('hello'), german('onlyEnglish')],
      ['de', 'Hallo', 'onlyEnglish'],
    );
    const offline = async () => {
      throw new TypeError('Failed to fetch');
    };
    const t = await loadTranslator('de', { fetch: offline });
    assert.deepEqual([t.locale, t('hello')], ['en', 'hello']);
  });
});
