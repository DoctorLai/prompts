import { createCatalog } from './catalog.js';
import { createDetail } from './detail.js';
import { isShortname, loadCommentCounts, threadIdentifier } from './disqus.js';
import { fill, h, icon, isTypingTarget } from './dom.js';
import { createFavorites } from './favorites.js';
import { createGallery } from './gallery.js';
import {
  LOCALES,
  createSwitchableTranslator,
  loadTranslator,
  localeInfo,
  negotiateLocale,
  translateElements,
} from './i18n.js';
import { formatHash, galleryState, parseHash } from './route.js';
import { createStorage } from './storage.js';
import { applyTheme, nextTheme, normalizeTheme } from './theme.js';

const buildId = document.documentElement.dataset.build ?? '';
const $ = (id) => document.getElementById(id);

const THEME_LABELS = { auto: 'theme.auto', light: 'theme.light', dark: 'theme.dark' };
const THEME_ICONS = { auto: 'auto', light: 'sun', dark: 'moon' };
const THEME_COLORS = { light: '#f5f6f8', dark: '#0e1013' };

/** Run `callback` once the browser is idle (soon, where requestIdleCallback is missing). */
const whenIdle = (callback) =>
  typeof requestIdleCallback === 'function'
    ? requestIdleCallback(callback, { timeout: 3000 })
    : setTimeout(callback, 1000);

async function loadIndex() {
  const response = await fetch(`data/index.json?v=${encodeURIComponent(buildId)}`);
  if (!response.ok) throw new Error(`HTTP ${response.status} while loading data/index.json`);
  return response.json();
}

/** The saved interface language, or the best match for the browser's languages. */
function initialLocale(storage) {
  const saved = storage.get('locale');
  if (LOCALES.some((locale) => locale.code === saved)) return saved;
  return negotiateLocale(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

function setThemeColor(theme) {
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.dataset.original ??= meta.content;
    meta.content = THEME_COLORS[theme] ?? meta.dataset.original;
  }
}

function renderHelpTips(t) {
  const code = (text) => h('code', { dir: 'ltr', text });
  fill(
    $('help-tips'),
    h('li', {}, ...t.parts('help.tipAll', { example: code('kitchen night') })),
    h(
      'li',
      {},
      ...t.parts('help.tipPhrase', { phrase: code('"iPhone 手机"'), exclude: code('-office') }),
    ),
    h(
      'li',
      {},
      ...t.parts('help.tipChinese', { example: h('span', {}, code('寫實'), ' = ', code('写实')) }),
    ),
  );
  // "Previous" is on the right in right-to-left layouts.
  const rtl = document.documentElement.dir === 'rtl';
  $('help-key-previous').textContent = rtl ? '→' : '←';
  $('help-key-next').textContent = rtl ? '←' : '→';
}

/** Footer: collection size, "Version: <date> (<commit>)", the repository and Buy Me a Coffee. */
function renderFooter(t, index) {
  const { repository, buyMeACoffee } = index.site;
  const imageCount = index.prompts.reduce((sum, prompt) => sum + prompt.images.length, 0);
  const build = index.build ?? {};
  const commit =
    build.commit && repository
      ? h('a', {
          href: `${repository}/commit/${build.sha ?? build.commit}`,
          rel: 'noopener',
          target: '_blank',
          text: build.commit,
        })
      : build.commit;
  const version = h(
    'span',
    { dir: 'ltr' },
    build.version ?? '',
    commit ? [' (', commit, ')'] : null,
  );
  fill(
    $('footer'),
    h('span', {
      text: `${t('toolbar.count', { count: index.prompts.length })} · ${t('images.count', { count: imageCount })}`,
    }),
    h('span', { class: 'version' }, ...t.parts('footer.version', { version })),
    repository
      ? h('a', { href: repository, rel: 'noopener', target: '_blank', text: t('source') })
      : null,
    buyMeACoffee
      ? h(
          'a',
          { class: 'footer-coffee', href: buyMeACoffee, rel: 'noopener', target: '_blank' },
          icon('coffee'),
          t('action.coffee'),
        )
      : null,
    // The links in index.html, which translateElements translates.
    ...$('footer').querySelectorAll('[data-i18n]'),
  );
}

function showLoadError(t, error) {
  const status = $('status');
  const hint =
    location.protocol === 'file:' ? t('status.fileProtocol') : String(error?.message ?? error);
  status.classList.add('is-error');
  status.hidden = false;
  fill(status, h('strong', { text: t('status.error') }), ' ', hint);
}

async function main() {
  // The URL hash holds the app state, so the skip link moves the focus without changing it.
  document.querySelector('.skip-link').addEventListener('click', (event) => {
    event.preventDefault();
    $('results').focus();
  });

  const storage = createStorage();
  let theme = normalizeTheme(storage.get('theme'));
  applyTheme(theme);
  setThemeColor(theme);

  const indexPromise = loadIndex();
  // Handled below, after the interface language is ready.
  indexPromise.catch(() => {});
  const translator = createSwitchableTranslator(
    await loadTranslator(initialLocale(storage), { version: buildId }),
  );
  const { t } = translator;

  const themeButton = $('theme-button');
  const renderThemeButton = () => {
    const label = t('theme.label', { theme: t(THEME_LABELS[theme]) });
    fill(themeButton, icon(THEME_ICONS[theme]));
    themeButton.setAttribute('aria-label', label);
    themeButton.title = label;
  };
  themeButton.addEventListener('click', () => {
    theme = nextTheme(theme);
    storage.set('theme', theme);
    applyTheme(theme);
    setThemeColor(theme);
    renderThemeButton();
  });

  const localeSelect = $('locale');
  fill(
    localeSelect,
    ...LOCALES.map(({ code, name, dir }) =>
      h('option', { value: code, lang: code, dir: dir ?? 'ltr', text: name }),
    ),
  );

  let index = null;
  let loadError = null;
  let onLanguageChange = () => {};
  const applyLanguage = () => {
    const { code, name, dir } = localeInfo(t.locale);
    document.documentElement.lang = code;
    document.documentElement.dir = dir;
    localeSelect.value = code;
    $('locale-name').textContent = name;
    translateElements(document, t);
    renderThemeButton();
    renderHelpTips(t);
    if (index) renderFooter(t, index);
    else if (loadError) showLoadError(t, loadError);
    else $('status').textContent = t('status.loading');
  };
  applyLanguage();
  let languageRequest = 0;
  localeSelect.addEventListener('change', async () => {
    const code = localeSelect.value;
    const request = ++languageRequest;
    storage.set('locale', code);
    const next = await loadTranslator(code, { version: buildId });
    // Ignore a slow response when another language was picked in the meantime.
    if (request !== languageRequest) return;
    translator.set(next);
    applyLanguage();
    onLanguageChange();
  });

  try {
    index = await indexPromise;
  } catch (error) {
    loadError = error;
    showLoadError(t, error);
    return;
  }
  const repoLink = $('repo-link');
  repoLink.hidden = !index.site.repository;
  if (index.site.repository) repoLink.href = index.site.repository;
  for (const link of [$('coffee-link'), $('detail-coffee')]) {
    link.hidden = !index.site.buyMeACoffee;
    if (index.site.buyMeACoffee) link.href = index.site.buyMeACoffee;
  }
  renderFooter(t, index);
  $('status').hidden = true;

  const catalog = createCatalog(index);
  const favorites = createFavorites(storage);
  const help = $('help');
  let state = parseHash(location.hash);
  let renderedHash = null;

  /**
   * Change the URL (the single source of truth for UI state) and re-render.
   * @param {object} next
   * @param {{replace?: boolean, historyState?: object}} [options]
   */
  function navigate(next, { replace = false, historyState } = {}) {
    const hash = formatHash(next);
    // Choosing what is already shown (such as the selected "All" chip) adds no history entry.
    if (!replace && hash === formatHash(parseHash(location.hash))) return;
    if (replace) history.replaceState(historyState ?? history.state, '', hash);
    else history.pushState(historyState ?? null, '', hash);
    render();
  }

  // Mark the entry so closing the dialog can simply go back to the gallery entry.
  const openPrompt = (id) =>
    navigate({ ...galleryState(state), prompt: id }, { historyState: { fromGallery: true } });

  function toggleFavorite(id) {
    const heartFocused = document.activeElement?.classList.contains('card-favorite');
    favorites.toggle(id);
    render({ gallery: true });
    if (heartFocused) gallery.focusFavorite(id);
  }

  const commentCounts = new Map();
  const gallery = createGallery({
    catalog,
    index,
    t,
    favorites,
    navigate,
    openPrompt,
    toggleFavorite,
    commentCounts,
  });
  document.querySelector('.brand').addEventListener('click', (event) => {
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (!event.defaultPrevented && event.button === 0 && !modified) gallery.discardSearch();
  });
  const detail = createDetail({
    catalog,
    index,
    t,
    favorites,
    navigate,
    toggleFavorite,
    close: () => {
      if (history.state?.fromGallery) history.back();
      else navigate(galleryState(state), { replace: true });
    },
    onHide: (id) => gallery.focusCard(id),
  });

  /**
   * Render the view for the current URL.
   * @param {{gallery?: boolean, detail?: boolean}} [force] re-render even if the URL is unchanged
   */
  function render(force = {}) {
    if (location.hash === renderedHash && !force.gallery && !force.detail) return;
    renderedHash = location.hash;
    state = parseHash(location.hash);
    const view = gallery.render(state, { force: Boolean(force.gallery) });
    detail.render(state, view, { force: Boolean(force.detail) });
    const title = detail.isOpen() ? detail.title() : '';
    document.title = title ? `${title} · ${index.site.title}` : index.site.title;
  }

  function openRandom() {
    const id = gallery.pickRandom(detail.currentId());
    if (!id) return;
    // While a prompt is open, replace it like J / K do instead of stacking history entries.
    if (detail.isOpen()) navigate({ ...state, prompt: id, image: null }, { replace: true });
    else openPrompt(id);
  }

  onLanguageChange = () => render({ gallery: true, detail: true });
  const openHelp = () => {
    if (!help.open) help.showModal();
  };
  $('help-button').addEventListener('click', openHelp);
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target) || help.open) return;
    if (event.key === '?') {
      event.preventDefault();
      openHelp();
    } else if (event.key.toLowerCase() === 'r') {
      event.preventDefault();
      openRandom();
    } else if (detail.isOpen()) {
      detail.handleKey(event);
    } else if (event.key === '/') {
      event.preventDefault();
      gallery.focusSearch();
    }
  });
  // Keep favorites in sync with other open tabs (a null key means the storage was cleared).
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== favorites.storageKey) return;
    favorites.reload();
    render({ gallery: true });
  });
  window.addEventListener('popstate', () => render());
  window.addEventListener('hashchange', () => render());
  render();

  // Comment counts for the cards, from Disqus, once the gallery is on screen.
  if (isShortname(index.site.disqus)) {
    whenIdle(() =>
      loadCommentCounts({
        shortname: index.site.disqus,
        identifiers: index.prompts.map((prompt) => threadIdentifier(prompt.id)),
        onCounts: (counts) => {
          for (const [identifier, count] of counts) commentCounts.set(identifier, count);
          gallery.updateCommentCounts();
        },
      }),
    );
  }
}

main();
