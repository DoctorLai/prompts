/**
 * The whole UI state lives in the URL hash so every view can be bookmarked and shared:
 *   #/?q=kitchen&tags=night,candid&lang=zh-Hans&sort=newest   gallery
 *   #/?favorites=1                                            only the saved favorites
 *   #/prompt/girl/12?image=3&q=kitchen                        prompt detail (keeps filters)
 */

export const SORTS = ['relevance', 'newest', 'oldest', 'title'];

/** @typedef {{q: string, category: string, tags: string[], lang: string, favorites: boolean, sort: string, prompt: string, image: number | null}} State */

/** @returns {State} */
export function defaultState() {
  return {
    q: '',
    category: '',
    tags: [],
    lang: '',
    favorites: false,
    sort: 'relevance',
    prompt: '',
    image: null,
  };
}

const decode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/**
 * @param {string} hash location.hash (with or without the leading "#"). Disqus links use "#!"
 *   and may end with "#comment-<id>"; both are accepted.
 * @returns {State}
 */
export function parseHash(hash) {
  const raw = hash.replace(/^#!?/, '').split('#')[0];
  const queryStart = raw.indexOf('?');
  const pathPart = queryStart === -1 ? raw : raw.slice(0, queryStart);
  const params = new URLSearchParams(queryStart === -1 ? '' : raw.slice(queryStart + 1));
  const segments = pathPart.split('/').filter(Boolean).map(decode);

  const state = defaultState();
  if (segments[0] === 'prompt' && segments.length > 1) state.prompt = segments.slice(1).join('/');
  state.q = params.get('q') ?? '';
  state.category = params.get('category') ?? '';
  state.lang = params.get('lang') ?? '';
  state.tags = [
    ...new Set(
      (params.get('tags') ?? '')
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ];
  state.favorites = params.get('favorites') === '1';
  const sort = params.get('sort');
  if (SORTS.includes(sort)) state.sort = sort;
  const image = Number.parseInt(params.get('image') ?? '', 10);
  if (state.prompt && image > 0) state.image = image - 1;
  return state;
}

/**
 * @param {Partial<State>} partial
 * @returns {string} hash including the leading "#"
 */
export function formatHash(partial) {
  const state = { ...defaultState(), ...partial };
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.category) params.set('category', state.category);
  if (state.tags.length > 0) params.set('tags', state.tags.join(','));
  if (state.lang) params.set('lang', state.lang);
  if (state.favorites) params.set('favorites', '1');
  if (state.sort !== 'relevance') params.set('sort', state.sort);
  if (state.prompt && state.image !== null) params.set('image', String(state.image + 1));
  const path = state.prompt
    ? `/prompt/${state.prompt.split('/').map(encodeURIComponent).join('/')}`
    : '/';
  const query = params.toString();
  return `#${path}${query ? `?${query}` : ''}`;
}

/**
 * The path of a prompt's static page (for search engines and link previews), relative to the
 * site root, e.g. "p/girl/12/".
 * @param {string} id
 */
export const promptPagePath = (id) => `p/${id.split('/').map(encodeURIComponent).join('/')}/`;

/** The gallery part of a state (everything except the open prompt). */
export function galleryState(state) {
  return { ...state, prompt: '', image: null };
}
