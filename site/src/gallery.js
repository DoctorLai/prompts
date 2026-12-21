import { LANGUAGE_NAMES, LANGUAGE_SHORT, categoryPath } from './catalog.js';
import { threadIdentifier } from './disqus.js';
import { fill, h, highlight, icon } from './dom.js';
import { defaultState, formatHash, galleryState } from './route.js';
import { findRanges, makeSnippet } from './search.js';

const SEARCH_DEBOUNCE_MS = 150;
const EAGER_IMAGES = 8;
const CARD_TAGS = 3;
const SNIPPET_LENGTH = 140;
const TAG_PREVIEW = 12;

/**
 * The gallery: search box, facet chips, toolbar (count, favorites, random, sort) and cards.
 * @param {object} deps
 * @param {ReturnType<import('./catalog.js').createCatalog>} deps.catalog
 * @param {object} deps.index parsed data/index.json
 * @param {ReturnType<import('./i18n.js').createTranslator>} deps.t
 * @param {ReturnType<import('./favorites.js').createFavorites>} deps.favorites
 * @param {(state: object, options?: {replace?: boolean}) => void} deps.navigate
 * @param {(id: string) => void} deps.openPrompt
 * @param {(id: string) => void} deps.toggleFavorite
 * @param {Map<string, number>} [deps.commentCounts] comment counts by Disqus thread identifier
 */
export function createGallery({
  catalog,
  index,
  t,
  favorites,
  navigate,
  openPrompt,
  toggleFavorite,
  commentCounts = new Map(),
}) {
  const $ = (id) => document.getElementById(id);
  const ui = {
    form: $('search-form'),
    search: $('search'),
    filters: $('filters'),
    categoryFacet: $('facet-category'),
    categoryLevels: $('category-levels'),
    languageFacet: $('facet-language'),
    tagFacet: $('facet-tags'),
    toolbar: $('toolbar'),
    count: $('result-count'),
    clear: $('clear-filters'),
    favorites: $('favorites-toggle'),
    favoritesCount: $('favorites-count'),
    random: $('random-button'),
    sort: $('sort'),
    results: $('results'),
    empty: $('empty'),
    emptyMessage: $('empty-message'),
    emptyClear: $('empty-clear'),
  };
  const total = index.prompts.length;
  let state = defaultState();
  let renderedKey = null;
  let renderedRoute = null;
  let last = { results: [], terms: [] };
  let tagsExpanded = false;
  let debounce = null;

  const update = (patch, options) => {
    clearTimeout(debounce);
    debounce = null;
    navigate({ ...state, q: ui.search.value, ...patch }, options);
  };
  const commitSearch = () => {
    clearTimeout(debounce);
    debounce = null;
    if (ui.search.value !== state.q) update({ q: ui.search.value }, { replace: true });
  };
  const discardSearch = () => {
    clearTimeout(debounce);
    debounce = null;
    ui.search.value = state.q;
  };
  const clearAll = () => {
    // The clear buttons hide themselves: continue from the results instead.
    const refocus = [ui.clear, ui.emptyClear].includes(document.activeElement);
    ui.search.value = '';
    update({ q: '', category: '', tags: [], lang: '', favorites: false });
    if (refocus) ui.results.focus({ preventScroll: true });
  };

  ui.search.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(commitSearch, SEARCH_DEBOUNCE_MS);
  });
  ui.form.addEventListener('submit', (event) => {
    event.preventDefault();
    commitSearch();
  });
  ui.search.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (ui.search.value) {
      ui.search.value = '';
      commitSearch();
    } else {
      ui.search.blur();
    }
  });
  ui.sort.addEventListener('change', () => update({ sort: ui.sort.value }));
  ui.clear.addEventListener('click', clearAll);
  ui.emptyClear.addEventListener('click', clearAll);
  ui.favorites.addEventListener('click', () => update({ favorites: !state.favorites }));
  ui.random.addEventListener('click', () => {
    commitSearch();
    const id = pickRandom();
    if (id) openPrompt(id);
  });
  ui.results.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const heart = target?.closest('button.card-favorite');
    if (heart) {
      toggleFavorite(heart.dataset.id);
      return;
    }
    const link = target?.closest('a.card-link');
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (!link || event.button !== 0 || modified) return;
    event.preventDefault();
    // Apply a pending (debounced) search now, so it cannot replace the prompt URL later.
    commitSearch();
    openPrompt(link.dataset.id);
  });

  /**
   * Pick a random prompt from the current results (or from all prompts when nothing matches),
   * avoiding `excludeId` when there is a choice.
   * @returns {string} a prompt id, or '' when there are no prompts
   */
  function pickRandom(excludeId = '') {
    const results = last.results.length ? last.results : catalog.entries;
    const others = results.filter((entry) => entry.prompt.id !== excludeId);
    const pool = others.length ? others : results;
    return pool.length ? pool[Math.floor(Math.random() * pool.length)].prompt.id : '';
  }

  function chip({ label, count, pressed, onClick, lang, facet, value }) {
    return h(
      'button',
      {
        type: 'button',
        class: 'chip',
        'aria-pressed': String(pressed),
        disabled: count === 0 && !pressed,
        dataset: { facet, value },
        onClick,
      },
      h('span', { class: 'chip-label', lang, dir: 'auto', text: label }),
      count === undefined ? null : h('span', { class: 'chip-count', text: t.number(count) }),
    );
  }

  /** Focus the chip for a facet value again, or else the first enabled chip of the facet. */
  function focusChip(facet, value) {
    const chips = [...ui.filters.querySelectorAll('.chip[data-facet]')].filter(
      (button) => button.dataset.facet === facet && !button.disabled,
    );
    const target = chips.find((button) => button.dataset.value === value) ?? chips[0];
    target?.focus({ preventScroll: true });
  }

  function renderFacets(facets) {
    const sum = (map) => [...map.values()].reduce((a, b) => a + b, 0);

    renderCategories(facets);

    ui.languageFacet.hidden = index.languages.length < 2;
    fill(
      ui.languageFacet.querySelector('.chips'),
      chip({
        label: t('facet.all'),
        count: sum(facets.languages),
        pressed: !state.lang,
        onClick: () => update({ lang: '' }),
        facet: 'lang',
        value: '',
      }),
      ...index.languages.map(({ id }) =>
        chip({
          label: LANGUAGE_NAMES[id] ?? id,
          lang: id,
          count: facets.languages.get(id) ?? 0,
          pressed: state.lang === id,
          onClick: () => update({ lang: state.lang === id ? '' : id }),
          facet: 'lang',
          value: id,
        }),
      ),
    );

    const tagChips = ui.tagFacet.querySelector('.chips');
    ui.tagFacet.hidden = index.tags.length === 0;
    // Show the most common tags (plus any selected ones) until the list is expanded.
    const shown = tagsExpanded
      ? index.tags
      : index.tags.filter(({ id }, i) => i < TAG_PREVIEW || state.tags.includes(id));
    const hiddenCount = index.tags.length - shown.length;
    fill(
      tagChips,
      ...shown.map(({ id }) => {
        const pressed = state.tags.includes(id);
        return chip({
          label: `#${id}`,
          count: facets.tags.get(id) ?? 0,
          pressed,
          onClick: () =>
            update({
              tags: pressed ? state.tags.filter((tag) => tag !== id) : [...state.tags, id],
            }),
          facet: 'tags',
          value: id,
        });
      }),
      hiddenCount > 0 || tagsExpanded
        ? h('button', {
            type: 'button',
            class: 'chip chip-more',
            'aria-expanded': String(tagsExpanded),
            text: tagsExpanded ? t('facet.fewer') : t('facet.more', { count: hiddenCount }),
            onClick: () => {
              tagsExpanded = !tagsExpanded;
              renderFacets(facets);
              tagChips.querySelector('.chip-more')?.focus();
            },
          })
        : null,
    );
  }

  /**
   * Category chips, one row per folder level: the top-level categories, then the sub-folders of
   * each selected category. The selected category and the ones enclosing it are pressed;
   * pressing the selected one again goes up one level. A level with a single category offers no
   * choice, so its sub-folders are shown right away.
   */
  function renderCategories(facets) {
    const { categories } = index;
    ui.categoryFacet.hidden = categories.length < 2;
    const byId = new Map(categories.map((category) => [category.id, category]));
    const childrenOf = (parentId) =>
      categories.filter((category) => (category.parent ?? '') === parentId);
    const selected = state.category
      ? categoryPath(state.category).filter((id) => byId.has(id))
      : [];
    const open = [...selected];
    for (let level = childrenOf(open.at(-1) ?? ''); level.length === 1;) {
      open.push(level[0].id);
      level = childrenOf(level[0].id);
    }
    const countOf = (id) => facets.categories.get(id) ?? 0;
    const chipsIn = (parentId) =>
      childrenOf(parentId).map((category) =>
        chip({
          label: category.title,
          count: countOf(category.id),
          pressed: selected.includes(category.id),
          onClick: () =>
            update({
              category: state.category === category.id ? (category.parent ?? '') : category.id,
            }),
          facet: 'category',
          value: category.id,
        }),
      );
    // The first row is labelled by the facet, the rows below it by their parent category.
    const row = (label, chips) =>
      h(
        'div',
        {
          class: 'chips',
          role: 'group',
          'aria-labelledby': label ? null : 'facet-category-label',
          'aria-label': label,
        },
        ...chips,
      );

    const all = chip({
      label: t('facet.all'),
      // Every prompt lies in exactly one top-level category.
      count: categories
        .filter((category) => !category.parent)
        .reduce((total, category) => total + countOf(category.id), 0),
      pressed: !state.category,
      onClick: () => update({ category: '' }),
      facet: 'category',
      value: '',
    });
    const rows = [row(null, [all, ...chipsIn('')])];
    for (const id of open) {
      const chips = chipsIn(id);
      if (chips.length > 0) rows.push(row(byId.get(id).title, chips));
    }
    fill(ui.categoryLevels, ...rows);
  }

  function renderCard(entry, terms, position) {
    const { prompt } = entry;
    const cover = prompt.images[0];
    const favorite = favorites.has(prompt.id);
    const snippet = makeSnippet(
      prompt.text,
      terms.length ? findRanges(entry.nText, terms) : [],
      SNIPPET_LENGTH,
    );
    const media = cover
      ? h('img', {
          src: cover.thumb.src,
          width: cover.thumb.width,
          height: cover.thumb.height,
          alt: '',
          loading: position < EAGER_IMAGES ? 'eager' : 'lazy',
          decoding: 'async',
        })
      : h('span', { class: 'card-placeholder', text: t('card.noImage') });
    const count =
      prompt.images.length > 1
        ? h(
            'span',
            { class: 'card-count', title: t('images.count', { count: prompt.images.length }) },
            icon('images'),
            t.number(prompt.images.length),
          )
        : null;
    const label = t(favorite ? 'favorite.remove' : 'favorite.add');
    return h(
      'li',
      { class: 'card' },
      h(
        'a',
        {
          class: 'card-link',
          href: formatHash({ ...state, prompt: prompt.id }),
          dataset: { id: prompt.id },
        },
        h('span', { class: 'card-media' }, media, count),
        h(
          'span',
          { class: 'card-body' },
          h(
            'span',
            { class: 'card-title', dir: 'auto' },
            highlight(prompt.title, findRanges(entry.nTitle, terms)),
          ),
          h(
            'span',
            { class: 'card-snippet', lang: prompt.language, dir: 'auto' },
            snippet.clippedStart ? '…' : null,
            highlight(snippet.text, snippet.ranges),
            snippet.clippedEnd ? '…' : null,
          ),
          h(
            'span',
            { class: 'card-meta' },
            h('span', {
              class: 'badge',
              title: LANGUAGE_NAMES[prompt.language] ?? prompt.language,
              text: LANGUAGE_SHORT[prompt.language] ?? prompt.language,
            }),
            ...prompt.tags
              .slice(0, CARD_TAGS)
              .map((tag) => h('span', { class: 'tag', dir: 'auto', text: `#${tag}` })),
            commentBadge(prompt.id),
          ),
        ),
      ),
      // A sibling of the link, not inside it: interactive elements cannot be nested.
      h(
        'button',
        {
          type: 'button',
          class: 'card-favorite',
          'aria-pressed': String(favorite),
          'aria-label': `${label}: ${prompt.title}`,
          title: label,
          dataset: { id: prompt.id },
        },
        icon('heart'),
      ),
    );
  }

  function renderToolbar(results, facets) {
    const filtered = Boolean(
      state.q || state.category || state.lang || state.tags.length || state.favorites,
    );
    ui.count.textContent = filtered
      ? t('toolbar.filtered', { shown: results.length, count: total })
      : t('toolbar.count', { count: total });
    ui.clear.hidden = !filtered;
    ui.favorites.setAttribute('aria-pressed', String(state.favorites));
    ui.favoritesCount.textContent = t.number(facets.favorites);
    ui.emptyMessage.textContent =
      state.favorites && favorites.ids().size === 0 ? t('empty.favorites') : t('empty.message');
  }

  /**
   * Render the gallery for `next`. Skipped when nothing gallery-related changed, unless
   * `force` is set (after a language or favorites change).
   * @returns {{results: object[], terms: string[]}}
   */
  function render(next, { force = false } = {}) {
    const route = formatHash(next);
    const navigated = renderedRoute !== null && route !== renderedRoute;
    renderedRoute = route;
    state = galleryState(next);
    if (navigated) discardSearch();
    if (debounce === null && document.activeElement !== ui.search && ui.search.value !== state.q) {
      ui.search.value = state.q;
    }
    const key = formatHash(state);
    if (key === renderedKey && !force) return last;
    renderedKey = key;
    ui.sort.value = state.sort;

    const { results, facets, terms } = catalog.search(state, { favorites: favorites.ids() });
    // Rendering replaces the chips, so give the keyboard focus back to the chip that had it.
    const focusedChip = ui.filters.contains(document.activeElement)
      ? document.activeElement.closest('.chip[data-facet]')
      : null;
    renderFacets(facets);
    if (focusedChip) focusChip(focusedChip.dataset.facet, focusedChip.dataset.value);
    renderToolbar(results, facets);
    ui.filters.hidden = false;
    ui.toolbar.hidden = false;
    ui.empty.hidden = results.length > 0;
    fill(ui.results, ...results.map((entry, i) => renderCard(entry, terms, i)));
    last = { results, terms };
    return last;
  }

  /** The comment count of a card, or null while it has no comments (or none are known). */
  function commentBadge(promptId) {
    const count = commentCounts.get(threadIdentifier(promptId)) ?? 0;
    if (count <= 0) return null;
    const label = t('comments.count', { count });
    return h(
      'span',
      { class: 'card-comments', title: label },
      icon('comment'),
      h('span', { 'aria-hidden': 'true', text: t.number(count) }),
      h('span', { class: 'visually-hidden', text: label }),
    );
  }

  /** Show comment counts that arrived after the cards were rendered, without re-rendering. */
  function updateCommentCounts() {
    for (const link of ui.results.querySelectorAll('a.card-link')) {
      link.querySelector('.card-comments')?.remove();
      const badge = commentBadge(link.dataset.id);
      if (badge) link.querySelector('.card-meta').append(badge);
    }
  }

  /** Focus the card for `id` (used when closing the detail dialog). */
  function focusCard(id) {
    const link = [...ui.results.querySelectorAll('a.card-link')].find((a) => a.dataset.id === id);
    if (!link) return;
    link.focus({ preventScroll: true });
    link.scrollIntoView({ block: 'nearest' });
  }

  /** Focus the favorite button of a card again after the grid was re-rendered. */
  function focusFavorite(id) {
    [...ui.results.querySelectorAll('button.card-favorite')]
      .find((button) => button.dataset.id === id)
      ?.focus({ preventScroll: true });
  }

  return {
    render,
    discardSearch,
    focusCard,
    focusFavorite,
    pickRandom,
    updateCommentCounts,
    focusSearch: () => {
      ui.search.focus();
      ui.search.select();
    },
  };
}
