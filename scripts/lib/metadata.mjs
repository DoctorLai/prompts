/** Fields accepted in a prompt sidecar (`<id>.json`). Keep in sync with schema/prompt.schema.json. */
export const PROMPT_FIELDS = [
  '$schema',
  'title',
  'tags',
  'notes',
  'model',
  'source',
  'date',
  'cover',
  'language',
];

/** Fields accepted in a category sidecar (`_category.json`). Keep in sync with the schema. */
export const CATEGORY_FIELDS = ['$schema', 'title', 'description'];

export const LANGUAGES = ['en', 'zh-Hans', 'zh-Hant', 'ja', 'ko'];

/** Aspect ratios recognized when they appear in prompt text (e.g. "9:16 竖版"). */
export const ASPECT_RATIOS = [
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '4:5',
  '5:4',
  '9:16',
  '16:9',
  '9:21',
  '21:9',
];

const MAX_TITLE_LENGTH = 120;
const MAX_TAG_LENGTH = 40;

/** Lowercase a tag and join words with hyphens: " Night  Scene " -> "night-scene". */
export function normalizeTag(tag) {
  return tag
    .trim()
    .toLowerCase()
    .replace(/[\s_,/]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');
}

/** "night-kitchen" -> "Night kitchen". */
export function humanize(slug) {
  const words = slug.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Default title for prompts without one: humanized slug, or "<Category> #<n>" for numeric slugs. */
export function defaultTitle(slug, categoryTitle) {
  return /\p{L}/u.test(slug) ? humanize(slug) : `${categoryTitle} #${slug}`;
}

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function checkKeys(data, allowed, file, diagnostics) {
  for (const key of Object.keys(data)) {
    if (!allowed.includes(key)) {
      const list = allowed.filter((k) => k !== '$schema').join(', ');
      diagnostics.error(`Unknown metadata field "${key}" (allowed: ${list})`, file);
    }
  }
}

function readString(data, key, file, diagnostics) {
  if (data[key] === undefined) return undefined;
  if (typeof data[key] !== 'string' || !data[key].trim()) {
    diagnostics.error(`"${key}" must be a non-empty string`, file);
    return undefined;
  }
  return data[key].trim();
}

/**
 * Validate a prompt sidecar. Invalid fields are reported and dropped.
 * @param {unknown} data parsed JSON
 * @param {string} file path used in diagnostics
 * @param {import('./diagnostics.mjs').Diagnostics} diagnostics
 */
export function validatePromptMeta(data, file, diagnostics) {
  const meta = {};
  if (!isPlainObject(data)) {
    diagnostics.error('Metadata must be a JSON object', file);
    return meta;
  }
  checkKeys(data, PROMPT_FIELDS, file, diagnostics);

  const title = readString(data, 'title', file, diagnostics);
  if (title !== undefined) {
    if (title.length > MAX_TITLE_LENGTH) {
      diagnostics.error(`"title" is longer than ${MAX_TITLE_LENGTH} characters`, file);
    } else {
      meta.title = title.replace(/\s+/g, ' ');
    }
  }

  for (const key of ['notes', 'model', 'cover']) {
    const value = readString(data, key, file, diagnostics);
    if (value !== undefined) meta[key] = value;
  }

  const source = readString(data, 'source', file, diagnostics);
  if (source !== undefined) {
    if (/^https?:\/\//i.test(source) && URL.canParse(source)) meta.source = source;
    else diagnostics.error('"source" must be an http(s) URL', file);
  }

  const date = readString(data, 'date', file, diagnostics);
  if (date !== undefined) {
    const time = Date.parse(date);
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      !Number.isNaN(time) &&
      new Date(time).toISOString().slice(0, 10) === date
    ) {
      meta.date = date;
    } else diagnostics.error('"date" must be a valid YYYY-MM-DD date', file);
  }

  const language = readString(data, 'language', file, diagnostics);
  if (language !== undefined) {
    if (LANGUAGES.includes(language)) meta.language = language;
    else diagnostics.error(`"language" must be one of: ${LANGUAGES.join(', ')}`, file);
  }

  if (data.tags !== undefined) {
    if (!Array.isArray(data.tags) || data.tags.some((tag) => typeof tag !== 'string')) {
      diagnostics.error('"tags" must be an array of strings', file);
    } else {
      const tags = [];
      for (const raw of data.tags) {
        const tag = normalizeTag(raw);
        if (!tag) diagnostics.error('Tags must not be empty', file);
        else if (tag.length > MAX_TAG_LENGTH) {
          diagnostics.error(`Tag "${tag}" is longer than ${MAX_TAG_LENGTH} characters`, file);
        } else if (!tags.includes(tag)) tags.push(tag);
      }
      meta.tags = tags;
    }
  }
  return meta;
}

/**
 * Validate a category sidecar (`_category.json`).
 * @param {unknown} data parsed JSON
 * @param {string} file path used in diagnostics
 * @param {import('./diagnostics.mjs').Diagnostics} diagnostics
 */
export function validateCategoryMeta(data, file, diagnostics) {
  const meta = {};
  if (!isPlainObject(data)) {
    diagnostics.error('Category metadata must be a JSON object', file);
    return meta;
  }
  checkKeys(data, CATEGORY_FIELDS, file, diagnostics);
  for (const key of ['title', 'description']) {
    const value = readString(data, key, file, diagnostics);
    if (value !== undefined) meta[key] = value;
  }
  return meta;
}

const inRange = (cp, from, to) => cp >= from && cp <= to;
const isHan = (cp) =>
  inRange(cp, 0x4e00, 0x9fff) ||
  inRange(cp, 0x3400, 0x4dbf) ||
  inRange(cp, 0xf900, 0xfaff) ||
  inRange(cp, 0x20000, 0x323af);

/**
 * Guess the language of a prompt: English, Simplified / Traditional Chinese, Japanese or Korean.
 * Chinese script is decided by counting characters that exist only in one of the two scripts.
 * @param {string} text
 * @param {Map<string, string>} t2s Traditional -> Simplified character map
 * @param {Set<string>} simplifiedOnly characters used only in Simplified Chinese
 */
export function detectLanguage(text, t2s, simplifiedOnly) {
  let han = 0;
  let kana = 0;
  let hangul = 0;
  let latin = 0;
  let traditional = 0;
  let simplified = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (isHan(cp)) {
      han += 1;
      if (t2s.has(ch)) traditional += 1;
      else if (simplifiedOnly.has(ch)) simplified += 1;
    } else if (inRange(cp, 0x3040, 0x30ff)) kana += 1;
    else if (inRange(cp, 0xac00, 0xd7af)) hangul += 1;
    else if (inRange(cp, 0x41, 0x5a) || inRange(cp, 0x61, 0x7a)) latin += 1;
  }
  // One CJK character carries roughly as much meaning as a short word (~3 Latin letters).
  const cjkWeight = (han + kana + hangul) * 3;
  if (cjkWeight < latin) return 'en';
  if (hangul > han + kana) return 'ko';
  if (kana > 0 && kana * 10 >= han + kana) return 'ja';
  return traditional > simplified ? 'zh-Hant' : 'zh-Hans';
}

/** Return the first well-known aspect ratio mentioned in the text ("16:9", "4：5"...), or null. */
export function extractAspectRatio(text) {
  for (const match of text.matchAll(/(?<!\d|\d\.)(\d{1,2})\s*[:：]\s*(\d{1,2})(?!\d|\.\d)/g)) {
    const ratio = `${Number(match[1])}:${Number(match[2])}`;
    if (ASPECT_RATIOS.includes(ratio)) return ratio;
  }
  return null;
}
