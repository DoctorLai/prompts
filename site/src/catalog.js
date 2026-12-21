import { createNormalizer, parseQuery, scoreEntry } from './search.js';

export const LANGUAGE_NAMES = {
  en: 'English',
  'zh-Hans': '简体中文',
  'zh-Hant': '繁體中文',
  ja: '日本語',
  ko: '한국어',
};

export const LANGUAGE_SHORT = { en: 'EN', 'zh-Hans': '简', 'zh-Hant': '繁', ja: '日', ko: '한' };

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const byId = (a, b) => collator.compare(a.prompt.id, b.prompt.id);
const newestFirst = (a, b) => b.time - a.time || byId(a, b);
const SORTERS = {
  newest: newestFirst,
  oldest: (a, b) => a.time - b.time || byId(a, b),
  title: (a, b) => collator.compare(a.prompt.title, b.prompt.title) || byId(a, b),
  relevance: (a, b) => b.score - a.score || newestFirst(a, b),
};

const countInto = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

/**
 * A category and the categories enclosing it, outermost first. Category ids are folder paths,
 * so "girl/photo/night" lies in "girl/photo", which lies in "girl".
 * @param {string} id
 * @returns {string[]} e.g. ["girl", "girl/photo", "girl/photo/night"]
 */
export function categoryPath(id) {
  const parts = id.split('/');
  return parts.map((_, i) => parts.slice(0, i + 1).join('/'));
}

/** How many enclosing folders two categories share: girl/photo and girl/art share 1. */
function sharedDepth(a, b) {
  const [x, y] = [a.split('/'), b.split('/')];
  let depth = 0;
  while (depth < x.length && x[depth] === y[depth]) depth += 1;
  return depth;
}

/**
 * The prompt that an old id refers to after the prompt moved to another folder. Moving keeps a
 * prompt's name, so this is the only prompt with the same name (the last part of the id).
 * @template {{id: string, slug: string}} Prompt
 * @param {Prompt[]} prompts
 * @param {string} id e.g. "girl/12" for the prompt that is now "girl/photo/home/12"
 * @returns {Prompt | undefined} undefined when no prompt, or more than one, has that name
 */
export function findMoved(prompts, id) {
  const name = id.slice(id.lastIndexOf('/') + 1);
  const matches = prompts.filter((prompt) => prompt.slug === name);
  return matches.length === 1 ? matches[0] : undefined;
}

/**
 * Wrap data/index.json with search, filtering, faceting and sorting.
 * @param {object} index parsed data/index.json
 */
export function createCatalog(index) {
  const normalize = createNormalizer(index.search?.t2s);
  const entries = index.prompts.map((prompt) => ({
    prompt,
    categories: categoryPath(prompt.category),
    nTitle: normalize(prompt.title),
    nTags: prompt.tags.map(normalize),
    nText: normalize(prompt.text),
    nExtra: normalize(
      [
        prompt.id,
        prompt.model ?? '',
        prompt.notes ?? '',
        ...prompt.images.map((image) => image.label),
      ].join('\n'),
    ),
    time: Date.parse(prompt.added) || 0,
    score: 0,
  }));
  const entriesById = new Map(entries.map((entry) => [entry.prompt.id, entry]));

  /**
   * Run a search. Each facet's counts ignore that facet's own selection (so you can see what
   * switching would give), except tags, which combine with AND and count within the results.
   * A category includes its sub-folders, so a prompt counts towards every category enclosing
   * it. The favorites toggle works like a facet too: `facets.favorites` counts the favorites
   * among the results the other filters give.
   * @param {import('./route.js').State} state
   * @param {{favorites?: {has: (id: string) => boolean}}} [options]
   */
  function search(state, { favorites = new Set() } = {}) {
    const query = parseQuery(state.q, normalize);
    const hasQuery = query.include.length > 0 || query.exclude.length > 0;
    const matched = [];
    for (const entry of entries) {
      const score = hasQuery ? scoreEntry(entry, query) : 0;
      if (score >= 0) matched.push({ ...entry, score });
    }

    const inCategory = (e) => !state.category || e.categories.includes(state.category);
    const inLanguage = (e) => !state.lang || e.prompt.language === state.lang;
    const hasTags = (e) => state.tags.every((tag) => e.prompt.tags.includes(tag));
    const isFavorite = (e) => favorites.has(e.prompt.id);

    const categories = new Map();
    const languages = new Map();
    const tags = new Map();
    let favoriteCount = 0;
    const results = [];
    for (const entry of matched) {
      const category = inCategory(entry);
      const language = inLanguage(entry);
      const tagged = hasTags(entry);
      const favorite = isFavorite(entry);
      const kept = !state.favorites || favorite;
      if (language && tagged && kept) {
        for (const id of entry.categories) countInto(categories, id);
      }
      if (category && tagged && kept) countInto(languages, entry.prompt.language);
      if (category && language && tagged && favorite) favoriteCount += 1;
      if (category && language && tagged && kept) {
        results.push(entry);
        for (const tag of entry.prompt.tags) countInto(tags, tag);
      }
    }

    const sort = state.sort === 'relevance' && !hasQuery ? 'newest' : state.sort;
    results.sort(SORTERS[sort] ?? SORTERS.newest);
    return {
      results,
      facets: { categories, languages, tags, favorites: favoriteCount },
      terms: query.include,
    };
  }

  /**
   * The prompts most similar to `id`: by shared tags (relative to all their tags), then the
   * closest category (the most enclosing folders in common), then the newest. Prompts without a
   * shared tag are left out.
   * @param {string} id
   * @param {number} [limit]
   */
  function related(id, limit = 6) {
    const entry = entriesById.get(id);
    if (!entry) return [];
    const tags = new Set(entry.prompt.tags);
    const matches = [];
    for (const other of entries) {
      if (other === entry) continue;
      const shared = other.prompt.tags.filter((tag) => tags.has(tag)).length;
      if (shared === 0) continue;
      matches.push({
        entry: other,
        similarity: shared / new Set([...tags, ...other.prompt.tags]).size,
        closeness: sharedDepth(other.prompt.category, entry.prompt.category),
      });
    }
    matches.sort(
      (a, b) =>
        b.similarity - a.similarity || b.closeness - a.closeness || newestFirst(a.entry, b.entry),
    );
    return matches.slice(0, limit).map((match) => match.entry);
  }

  return { entries, byId: entriesById, normalize, search, related };
}
