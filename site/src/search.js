/**
 * Search primitives shared by the browser app and the build script. Pure functions only (no
 * DOM access), so they can be unit tested in Node.
 */

const FULLWIDTH_START = 0xff01;
const FULLWIDTH_END = 0xff5e;
const FULLWIDTH_OFFSET = 0xfee0;
const IDEOGRAPHIC_SPACE = 0x3000;

/**
 * Create a length-preserving normalizer that lowercases text, folds full-width ASCII
 * (ＡＢＣ１２３) to half-width and maps Traditional Chinese characters to Simplified ones.
 * Every UTF-16 code unit maps to exactly one code unit, so an index into the normalized
 * string is also a valid index into the original string (used for highlighting).
 * @param {[string, string]} [t2s] parallel strings of Traditional and Simplified characters
 * @returns {(text: string) => string}
 */
export function createNormalizer(t2s = ['', '']) {
  const map = new Map();
  const [from, to] = t2s;
  for (let i = 0; i < from.length && i < to.length; i++) map.set(from[i], to[i]);

  const fold = (ch) => {
    const mapped = map.get(ch);
    if (mapped !== undefined) return mapped;
    const code = ch.charCodeAt(0);
    if (code === IDEOGRAPHIC_SPACE) return ' ';
    const half =
      code >= FULLWIDTH_START && code <= FULLWIDTH_END
        ? String.fromCharCode(code - FULLWIDTH_OFFSET)
        : ch;
    const lower = half.toLowerCase();
    return lower.length === 1 ? lower : half;
  };
  // Only uppercase ASCII and non-ASCII code units can change.
  return (text) => text.replace(/[A-Z\u0080-\uffff]/g, fold);
}

/**
 * Split a search query into terms. `"quoted phrases"` keep their spaces and a leading `-`
 * excludes a term: `kitchen "night light" -flash`.
 * @param {string} query raw user input
 * @param {(text: string) => string} normalize
 * @returns {{include: string[], exclude: string[]}}
 */
export function parseQuery(query, normalize) {
  const include = [];
  const exclude = [];
  const text = normalize(query.replace(/[“”„]/g, '"'));
  for (const match of text.matchAll(/(-?)(?:"([^"]*)"?|(\S+))/g)) {
    const term = (match[2] ?? match[3] ?? '').trim();
    if (!term || term === '-') continue;
    const list = match[1] ? exclude : include;
    if (!list.includes(term)) list.push(term);
  }
  return { include, exclude };
}

function countOccurrences(haystack, needle, limit) {
  let count = 0;
  for (let i = haystack.indexOf(needle); i !== -1 && count < limit;) {
    count += 1;
    i = haystack.indexOf(needle, i + needle.length);
  }
  return count;
}

/**
 * Score a normalized catalog entry against a parsed query. Every included term must match
 * somewhere and no excluded term may match; otherwise the score is -1.
 * Title matches weigh most, then tags, other metadata and finally the prompt body.
 * @param {{nTitle: string, nTags: string[], nExtra: string, nText: string}} entry
 * @param {{include: string[], exclude: string[]}} query
 */
export function scoreEntry(entry, { include, exclude }) {
  const matchesAnywhere = (term) =>
    entry.nTitle.includes(term) ||
    entry.nTags.some((tag) => tag.includes(term)) ||
    entry.nExtra.includes(term) ||
    entry.nText.includes(term);
  if (exclude.some(matchesAnywhere)) return -1;

  let score = 0;
  for (const term of include) {
    let termScore = 0;
    if (entry.nTitle.includes(term)) termScore += entry.nTitle.startsWith(term) ? 12 : 8;
    if (entry.nTags.includes(term)) termScore += 6;
    else if (entry.nTags.some((tag) => tag.includes(term))) termScore += 3;
    if (entry.nExtra.includes(term)) termScore += 2;
    const hits = countOccurrences(entry.nText, term, 5);
    if (hits > 0) termScore += 1 + hits;
    if (termScore === 0) return -1;
    score += termScore;
  }
  return score;
}

/**
 * Merge overlapping or touching [start, end) ranges.
 * @param {[number, number][]} ranges
 */
export function mergeRanges(ranges) {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [];
  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/**
 * Find all occurrences of `terms` in an already normalized text.
 * @param {string} normalizedText
 * @param {string[]} terms normalized search terms
 * @returns {[number, number][]} merged [start, end) ranges
 */
export function findRanges(normalizedText, terms) {
  const ranges = [];
  for (const term of terms) {
    if (!term) continue;
    for (let i = normalizedText.indexOf(term); i !== -1;) {
      ranges.push([i, i + term.length]);
      i = normalizedText.indexOf(term, i + term.length);
    }
  }
  return mergeRanges(ranges);
}

const isLowSurrogate = (text, index) => {
  const code = text.charCodeAt(index);
  return code >= 0xdc00 && code <= 0xdfff;
};

/**
 * Cut a window of at most `maxLength` characters out of `text`, positioned so the first
 * highlight is visible. Line breaks become spaces (same length, so ranges stay valid).
 * @param {string} text
 * @param {[number, number][]} ranges highlight ranges in `text`
 * @param {number} [maxLength]
 * @returns {{text: string, ranges: [number, number][], clippedStart: boolean, clippedEnd: boolean}}
 */
export function makeSnippet(text, ranges, maxLength = 160) {
  const flat = text.replace(/\s/g, ' ');
  let start = 0;
  if (flat.length > maxLength && ranges.length > 0) {
    const lead = Math.floor(maxLength / 4);
    start = Math.max(0, Math.min(ranges[0][0] - lead, flat.length - maxLength));
  }
  let end = Math.min(flat.length, start + maxLength);
  if (start > 0 && isLowSurrogate(flat, start)) start += 1;
  if (end < flat.length && isLowSurrogate(flat, end)) end -= 1;
  const clipped = ranges
    .filter(([s, e]) => e > start && s < end)
    .map(([s, e]) => [Math.max(s, start) - start, Math.min(e, end) - start]);
  return {
    text: flat.slice(start, end),
    ranges: clipped,
    clippedStart: start > 0,
    clippedEnd: end < flat.length,
  };
}
