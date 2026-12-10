/**
 * Interface translations. Each locale has a site/lang/<code>.json file with the same keys as
 * en.json. A message is either a string or an object of plural forms (Intl.PluralRules
 * categories, "other" required) selected by the `count` value. "{name}" inserts a value.
 */

export const DEFAULT_LOCALE = 'en';

/** Supported interface languages, with their names in their own language. */
export const LOCALES = [
  { code: 'en', name: 'English' },
  { code: 'zh-CN', name: '简体中文' },
  { code: 'zh-TW', name: '繁體中文' },
  { code: 'es', name: 'Español' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'ar', name: 'العربية', dir: 'rtl' },
  { code: 'pt-BR', name: 'Português (Brasil)' },
  { code: 'bn', name: 'বাংলা' },
  { code: 'ru', name: 'Русский' },
  { code: 'ja', name: '日本語' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'ko', name: '한국어' },
  { code: 'it', name: 'Italiano' },
  { code: 'tr', name: 'Türkçe' },
  { code: 'vi', name: 'Tiếng Việt' },
  { code: 'id', name: 'Bahasa Indonesia' },
  { code: 'th', name: 'ไทย' },
  { code: 'pl', name: 'Polski' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'uk', name: 'Українська' },
  { code: 'fa', name: 'فارسی', dir: 'rtl' },
  { code: 'ms', name: 'Bahasa Melayu' },
  { code: 'sv', name: 'Svenska' },
  { code: 'he', name: 'עברית', dir: 'rtl' },
];

const LANGUAGE_ALIASES = { iw: 'he', in: 'id' };
const TRADITIONAL_CHINESE_REGIONS = ['tw', 'hk', 'mo'];

/** @returns {{code: string, name: string, dir: 'ltr' | 'rtl'}} */
export function localeInfo(code) {
  const locale = LOCALES.find((l) => l.code === code) ?? LOCALES[0];
  return { code: locale.code, name: locale.name, dir: locale.dir ?? 'ltr' };
}

/**
 * Pick the best supported locale for the user's preferred languages (navigator.languages).
 * Chinese is matched by script: zh-Hant, zh-TW, zh-HK and zh-MO use Traditional, other zh tags
 * (including zh-Hans-HK) Simplified.
 * @param {readonly string[]} requested BCP 47 tags in order of preference
 * @param {string[]} [available]
 */
export function negotiateLocale(requested, available = LOCALES.map((l) => l.code)) {
  const byLowerCase = new Map(available.map((code) => [code.toLowerCase(), code]));
  for (const raw of requested ?? []) {
    if (typeof raw !== 'string' || !raw) continue;
    const tag = raw.replace(/_/g, '-').toLowerCase();
    if (byLowerCase.has(tag)) return byLowerCase.get(tag);
    const [base, ...subtags] = tag.split('-');
    if (base === 'zh') {
      // An explicit script wins over the region.
      const traditional =
        subtags.includes('hant') ||
        (!subtags.includes('hans') && subtags.some((s) => TRADITIONAL_CHINESE_REGIONS.includes(s)));
      const chinese = traditional ? 'zh-tw' : 'zh-cn';
      if (byLowerCase.has(chinese)) return byLowerCase.get(chinese);
    }
    const language = LANGUAGE_ALIASES[base] ?? base;
    const match = available.find((code) => code.toLowerCase().split('-')[0] === language);
    if (match) return match;
  }
  return DEFAULT_LOCALE;
}

const PLACEHOLDER = /\{(\w+)\}/g;

/**
 * Create the translation function for one locale.
 * @param {string} locale
 * @param {Record<string, string | Record<string, string>>} messages
 * @param {Record<string, string | Record<string, string>>} [fallback] used for missing keys
 */
export function createTranslator(locale, messages, fallback = {}) {
  const plurals = new Intl.PluralRules(locale);
  const numbers = new Intl.NumberFormat(locale);
  const dates = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const formatValue = (value) => (typeof value === 'number' ? numbers.format(value) : value);

  const template = (key, values) => {
    const message = messages[key] ?? fallback[key];
    if (message === undefined) return key;
    if (typeof message === 'string') return message;
    const count = typeof values.count === 'number' ? values.count : 0;
    return message[plurals.select(count)] ?? message.other;
  };

  /**
   * Translate `key`, replacing {placeholders} with `values` (numbers are localized).
   * @param {string} key
   * @param {Record<string, unknown>} [values]
   */
  const t = (key, values = {}) =>
    template(key, values).replace(PLACEHOLDER, (match, name) =>
      name in values ? String(formatValue(values[name])) : match,
    );

  /**
   * Like t(), but returns the text pieces and the raw values separately, so values can be
   * DOM nodes (e.g. <code> examples inside a sentence).
   * @returns {unknown[]}
   */
  t.parts = (key, values = {}) => {
    const text = template(key, values);
    const parts = [];
    let last = 0;
    for (const match of text.matchAll(PLACEHOLDER)) {
      if (match.index > last) parts.push(text.slice(last, match.index));
      parts.push(match[1] in values ? formatValue(values[match[1]]) : match[0]);
      last = match.index + match[0].length;
    }
    if (last < text.length) parts.push(text.slice(last));
    return parts;
  };

  /** @param {number} value */
  t.number = (value) => numbers.format(value);

  /**
   * Format the UTC calendar date; returns '' when the ISO date cannot be parsed.
   * @param {string} iso
   */
  t.date = (iso) => {
    const time = Date.parse(iso);
    return Number.isNaN(time) ? '' : dates.format(time);
  };

  t.locale = locale;
  return t;
}

/**
 * Wrap a translator so the language can change later while every module keeps calling the
 * same function.
 * @param {ReturnType<typeof createTranslator>} initial
 */
export function createSwitchableTranslator(initial) {
  let current = initial;
  const t = (key, values) => current(key, values);
  t.parts = (key, values) => current.parts(key, values);
  t.number = (value) => current.number(value);
  t.date = (iso) => current.date(iso);
  Object.defineProperty(t, 'locale', { get: () => current.locale });
  return {
    t,
    /** @param {ReturnType<typeof createTranslator>} next */
    set(next) {
      current = next;
    },
  };
}

/**
 * Load the messages for `locale`, with English as the fallback for anything missing. Never
 * fails: when the locale file cannot be loaded it uses English, and when English is missing too
 * the keys are shown (translateElements then keeps the English texts of the markup).
 * @param {string} locale
 * @param {{fetch?: typeof fetch, version?: string, base?: string}} [options]
 * @returns {Promise<ReturnType<typeof createTranslator>>}
 */
export async function loadTranslator(
  locale,
  { fetch = globalThis.fetch, version = '', base = 'lang/' } = {},
) {
  const load = async (code) => {
    try {
      const response = await fetch(`${base}${code}.json?v=${encodeURIComponent(version)}`);
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    }
  };
  const [messages, english] = await Promise.all([
    locale === DEFAULT_LOCALE ? null : load(locale),
    load(DEFAULT_LOCALE),
  ]);
  return messages
    ? createTranslator(locale, messages, english ?? {})
    : createTranslator(DEFAULT_LOCALE, english ?? {});
}

const TRANSLATED_ATTRIBUTES = ['aria-label', 'placeholder', 'title'];

/**
 * Translate static markup: data-i18n="key" sets the text, data-i18n-<attribute>="key" sets
 * that attribute (aria-label, placeholder or title). data-shortcut="K" adds " (K)" to titles.
 * Without a translation (t returns the key), the English text in the markup is kept.
 * @param {ParentNode} root
 * @param {(key: string) => string} t
 */
export function translateElements(root, t) {
  for (const element of root.querySelectorAll('[data-i18n]')) {
    const key = element.dataset.i18n;
    const text = t(key);
    if (text !== key) element.textContent = text;
  }
  for (const attribute of TRANSLATED_ATTRIBUTES) {
    for (const element of root.querySelectorAll(`[data-i18n-${attribute}]`)) {
      const key = element.getAttribute(`data-i18n-${attribute}`);
      const text = t(key);
      if (text === key) continue;
      const shortcut = attribute === 'title' ? element.dataset.shortcut : '';
      element.setAttribute(attribute, shortcut ? `${text} (${shortcut})` : text);
    }
  }
}
