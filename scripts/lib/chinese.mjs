import HKVariantsRev from 'opencc-js/dict/HKVariantsRev';
import STCharacters from 'opencc-js/dict/STCharacters';
import TSCharacters from 'opencc-js/dict/TSCharacters';
import TWVariantsRev from 'opencc-js/dict/TWVariantsRev';

/** Parse an OpenCC dictionary string ("from to1 to2|from to|...") into [from, candidates] pairs. */
function parseDictionary(dictionary) {
  return dictionary.split('|').map((entry) => {
    const [from, ...to] = entry.split(' ');
    return [from, to];
  });
}

const isSingleUnit = (value) => typeof value === 'string' && value.length === 1;

/**
 * Character-level Traditional -> Simplified Chinese map built from OpenCC data (Apache-2.0).
 * Only BMP one-to-one pairs are kept, so normalizing a string never changes its length and
 * search highlights computed on normalized text line up with the original text.
 * Taiwan / Hong Kong variant forms are composed onto the standard map (e.g. 為 -> 爲 -> 为).
 * @returns {{t2s: Map<string, string>, simplifiedOnly: Set<string>}}
 */
export function loadChineseMaps() {
  const t2s = new Map();
  for (const [from, [to]] of parseDictionary(TSCharacters)) {
    if (isSingleUnit(from) && isSingleUnit(to) && from !== to) t2s.set(from, to);
  }
  for (const [variant, [standard]] of [
    ...parseDictionary(TWVariantsRev),
    ...parseDictionary(HKVariantsRev),
  ]) {
    const simplified = t2s.get(standard);
    if (isSingleUnit(variant) && simplified && simplified !== variant && !t2s.has(variant)) {
      t2s.set(variant, simplified);
    }
  }

  // Characters that only ever appear in Simplified text (their Traditional forms all differ).
  const simplifiedOnly = new Set();
  for (const [from, candidates] of parseDictionary(STCharacters)) {
    if (isSingleUnit(from) && !candidates.includes(from)) simplifiedOnly.add(from);
  }
  return { t2s, simplifiedOnly };
}

/**
 * Keep only the pairs whose Simplified form occurs in the (already normalized) corpus.
 * This is lossless for search: a query character whose Simplified form is absent from the
 * corpus cannot match anything either way. It keeps the map shipped to the browser tiny.
 * @param {Map<string, string>} t2s
 * @param {Set<string>} corpusChars characters of the normalized corpus
 * @returns {[string, string]} parallel strings: Traditional characters, Simplified characters
 */
export function subsetForCorpus(t2s, corpusChars) {
  let from = '';
  let to = '';
  for (const [traditional, simplified] of [...t2s].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (corpusChars.has(simplified)) {
      from += traditional;
      to += simplified;
    }
  }
  return [from, to];
}
