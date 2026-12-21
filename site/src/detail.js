import { LANGUAGE_NAMES, categoryPath, findMoved } from './catalog.js';
import { createDisqusThread, disqusLanguage, isShortname } from './disqus.js';
import { copyText, fill, h, highlight, icon, showToast } from './dom.js';
import { defaultState, formatHash, galleryState, promptPagePath } from './route.js';
import { findRanges } from './search.js';

const formatBytes = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

/**
 * The prompt detail dialog: image viewer, prompt text, metadata and navigation.
 * @param {object} deps
 * @param {ReturnType<import('./catalog.js').createCatalog>} deps.catalog
 * @param {object} deps.index parsed data/index.json
 * @param {ReturnType<import('./i18n.js').createTranslator>} deps.t
 * @param {ReturnType<import('./favorites.js').createFavorites>} deps.favorites
 * @param {(state: object, options?: {replace?: boolean}) => void} deps.navigate
 * @param {() => void} deps.close close the dialog (updates the URL)
 * @param {(id: string) => void} deps.onHide called after the dialog closed
 * @param {(id: string) => void} deps.toggleFavorite
 */
export function createDetail({
  catalog,
  index,
  t,
  favorites,
  navigate,
  close,
  onHide,
  toggleFavorite,
}) {
  const $ = (id) => document.getElementById(id);
  const dialog = $('detail');
  const ui = {
    prev: $('detail-prev'),
    next: $('detail-next'),
    position: $('detail-position'),
    favorite: $('detail-favorite'),
    body: dialog.querySelector('.detail-body'),
    info: $('detail-info'),
    stage: $('viewer-stage'),
    image: $('viewer-image'),
    imagePrev: $('viewer-prev'),
    imageNext: $('viewer-next'),
    counter: $('viewer-counter'),
    empty: $('viewer-empty'),
    strip: $('viewer-strip'),
    caption: $('viewer-caption'),
    original: $('viewer-original'),
    meta: $('info-meta'),
    title: $('detail-title'),
    tags: $('info-tags'),
    notes: $('info-notes'),
    chars: $('prompt-chars'),
    text: $('prompt-text'),
    share: $('share-button'),
    sourceLink: $('source-link'),
    attribution: $('attribution-link'),
    related: $('related'),
    relatedList: $('related-list'),
    comments: $('comments'),
    commentsStatus: $('comments-status'),
  };
  const canShare = typeof navigator.share === 'function';

  // Disqus comments of the open prompt, when site.config.json names a Disqus site.
  let commentsStatus = '';
  const renderCommentsStatus = () => {
    const text = { loading: t('comments.loading'), error: t('comments.error') }[commentsStatus];
    ui.commentsStatus.textContent = text ?? '';
    ui.commentsStatus.hidden = !text;
  };
  const comments = isShortname(index.site.disqus)
    ? createDisqusThread({
        shortname: index.site.disqus,
        siteUrl: index.site.url || `${location.origin}${location.pathname}`,
        element: ui.comments,
        onStatus: (status) => {
          commentsStatus = status;
          renderCommentsStatus();
        },
      })
    : null;
  ui.comments.hidden = !comments;

  let state = defaultState();
  let list = [];
  let entry = null;
  let renderedKey = '';
  let imageIndex = 0;
  const preloaded = new Set();

  const images = () => entry?.prompt.images ?? [];
  const position = () => list.findIndex((e) => e.prompt.id === entry?.prompt.id);
  const go = (patch) => navigate({ ...state, ...patch }, { replace: true });
  const goToImage = (i) => {
    if (i >= 0 && i < images().length && i !== imageIndex) go({ image: i || null });
  };
  /** Link to the gallery filtered by one facet value, keeping only the sort order. */
  const filterLink = (patch) => formatHash({ ...defaultState(), sort: state.sort, ...patch });

  /** The prompt's category as a path of links ("Girl › Photo"), each showing that category. */
  function categoryLinks(id) {
    const links = categoryPath(id).flatMap((categoryId, i) => [
      i > 0 ? h('span', { class: 'category-separator', 'aria-hidden': 'true', text: '›' }) : null,
      h('a', {
        href: filterLink({ category: categoryId }),
        dir: 'auto',
        text:
          index.categories.find((category) => category.id === categoryId)?.title ??
          categoryId.slice(categoryId.lastIndexOf('/') + 1),
      }),
    ]);
    return h('span', { class: 'category-path' }, ...links);
  }

  function step(delta) {
    const target = list[position() + delta];
    if (target) go({ prompt: target.prompt.id, image: null });
  }

  /** Arrow keys walk through every image of every prompt in order. */
  function flow(delta) {
    const next = imageIndex + delta;
    if (next >= 0 && next < images().length) {
      goToImage(next);
      return;
    }
    const target = list[position() + delta];
    if (!target) return;
    const last = target.prompt.images.length - 1;
    go({ prompt: target.prompt.id, image: delta < 0 && last > 0 ? last : null });
  }

  async function copyPrompt() {
    if (!entry) return;
    const copied = await copyText(entry.prompt.text, dialog);
    showToast(t(copied ? 'toast.promptCopied' : 'toast.copyFailed'));
  }

  /**
   * The address to share: the prompt's static page, which chat apps and social networks show
   * with a preview. "#open" makes the page forward visitors to this view (and image).
   */
  function shareUrl() {
    const image = imageIndex > 0 ? `?image=${imageIndex + 1}` : '';
    return new URL(`${promptPagePath(entry.prompt.id)}#open${image}`, location.href).href;
  }

  async function share() {
    if (!entry) return;
    const url = shareUrl();
    if (canShare) {
      try {
        await navigator.share({ title: entry.prompt.title, url });
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }
    const copied = await copyText(url, dialog);
    showToast(t(copied ? 'toast.linkCopied' : 'toast.copyFailed'));
  }

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  // Close on backdrop clicks only when the press also started there: a text selection dragged
  // out of the dialog also produces a click on the dialog element.
  let pressedOnBackdrop = false;
  dialog.addEventListener('pointerdown', (event) => {
    pressedOnBackdrop = event.target === dialog;
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      if (pressedOnBackdrop) close();
      return;
    }
    const target = event.target instanceof Element ? event.target.closest('[data-action]') : null;
    const actions = {
      close,
      prev: () => step(-1),
      next: () => step(1),
      'prev-image': () => goToImage(imageIndex - 1),
      'next-image': () => goToImage(imageIndex + 1),
      'show-image': () => goToImage(Number(target.dataset.image)),
      copy: copyPrompt,
      share,
      favorite: () => entry && toggleFavorite(entry.prompt.id),
    };
    actions[target?.dataset.action]?.();
  });
  const loaded = () => ui.stage.classList.remove('is-loading');
  ui.image.addEventListener('load', loaded);
  ui.image.addEventListener('error', loaded);

  function preload(src) {
    if (!src || preloaded.has(src)) return;
    preloaded.add(src);
    const image = new Image();
    image.decoding = 'async';
    image.src = src;
  }

  function renderFavorite() {
    if (!entry) return;
    const favorite = favorites.has(entry.prompt.id);
    const label = t(favorite ? 'favorite.remove' : 'favorite.add');
    ui.favorite.setAttribute('aria-pressed', String(favorite));
    ui.favorite.setAttribute('aria-label', label);
    ui.favorite.title = `${label} (F)`;
  }

  function renderPrompt(terms) {
    const { prompt } = entry;
    const count = prompt.images.length;

    fill(ui.title, highlight(prompt.title, findRanges(entry.nTitle, terms)));
    fill(
      ui.meta,
      categoryLinks(prompt.category),
      h('a', {
        href: filterLink({ lang: prompt.language }),
        lang: prompt.language,
        text: LANGUAGE_NAMES[prompt.language] ?? prompt.language,
      }),
      prompt.aspectRatio
        ? h('span', { title: t('info.aspectRatio'), dir: 'ltr', text: prompt.aspectRatio })
        : null,
      h('span', { text: t('images.count', { count }) }),
      prompt.model ? h('span', { dir: 'auto', text: prompt.model }) : null,
      h('time', { datetime: prompt.added, text: t('info.added', { date: t.date(prompt.added) }) }),
    );
    fill(
      ui.tags,
      ...prompt.tags.map((tag) =>
        h(
          'li',
          {},
          h('a', {
            class: 'tag-link',
            href: filterLink({ tags: [tag] }),
            dir: 'auto',
            text: `#${tag}`,
          }),
        ),
      ),
    );
    ui.tags.hidden = prompt.tags.length === 0;
    ui.notes.hidden = !prompt.notes;
    ui.notes.textContent = prompt.notes ?? '';
    ui.text.lang = prompt.language;
    fill(ui.text, highlight(prompt.text, findRanges(entry.nText, terms)));
    ui.chars.textContent = t('prompt.characters', { count: [...prompt.text].length });
    fill(
      ui.share,
      icon(canShare ? 'share' : 'link'),
      h('span', { text: t(canShare ? 'action.share' : 'action.copyLink') }),
    );

    const { repository, branch } = index.site;
    ui.sourceLink.hidden = !repository;
    if (repository) ui.sourceLink.href = `${repository}/blob/${branch}/${encodePath(prompt.path)}`;
    ui.attribution.hidden = !prompt.source;
    if (prompt.source) ui.attribution.href = prompt.source;

    const similar = catalog.related(prompt.id);
    ui.related.hidden = similar.length === 0;
    fill(
      ui.relatedList,
      ...similar.map(({ prompt: other }) => {
        const thumb = other.images[0]?.thumb;
        return h(
          'li',
          {},
          h(
            'a',
            {
              class: 'related-link',
              href: formatHash({ ...galleryState(state), prompt: other.id }),
            },
            thumb
              ? h('img', {
                  src: thumb.src,
                  width: thumb.width,
                  height: thumb.height,
                  alt: '',
                  loading: 'lazy',
                })
              : h('span', { class: 'related-placeholder' }),
            h('span', { class: 'related-title', dir: 'auto', text: other.title }),
          ),
        );
      }),
    );

    ui.strip.hidden = count < 2;
    fill(
      ui.strip,
      ...prompt.images.map((image, i) =>
        h(
          'button',
          {
            type: 'button',
            class: 'strip-item',
            dataset: { action: 'show-image', image: i },
            'aria-label': t('viewer.show', { index: i + 1, count }),
          },
          h('img', {
            src: image.thumb.src,
            width: image.thumb.width,
            height: image.thumb.height,
            alt: '',
            loading: 'lazy',
          }),
        ),
      ),
    );
    renderCommentsStatus();
  }

  function showImage(i) {
    const all = images();
    imageIndex = Math.min(Math.max(i, 0), Math.max(all.length - 1, 0));
    const image = all[imageIndex];
    ui.empty.hidden = Boolean(image);
    ui.image.hidden = !image;
    ui.caption.hidden = !image;
    ui.original.hidden = !image;
    ui.counter.textContent =
      all.length > 1 ? `${t.number(imageIndex + 1)} / ${t.number(all.length)}` : '';
    ui.imagePrev.hidden = all.length < 2;
    ui.imageNext.hidden = all.length < 2;
    ui.imagePrev.disabled = imageIndex === 0;
    ui.imageNext.disabled = imageIndex >= all.length - 1;
    ui.strip.querySelectorAll('.strip-item').forEach((item, n) => {
      if (n === imageIndex) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    });
    if (!image) return;

    if (ui.image.getAttribute('src') !== image.display.src) {
      ui.stage.classList.add('is-loading');
      ui.image.width = image.display.width;
      ui.image.height = image.display.height;
      ui.image.src = image.display.src;
    }
    ui.image.alt = t('viewer.alt', {
      title: entry.prompt.title,
      index: imageIndex + 1,
      count: all.length,
    });
    const label = /^\d+$/.test(image.label) ? '' : image.label;
    fill(
      ui.caption,
      label ? h('span', { class: 'badge', text: label }) : null,
      h('span', {
        dir: 'ltr',
        text: `${image.file} · ${image.width} × ${image.height} · ${formatBytes(image.bytes)}`,
      }),
    );
    ui.original.href = image.src;

    preload(all[imageIndex + 1]?.display.src);
    preload(all[imageIndex - 1]?.display.src);
    preload(list[position() + 1]?.prompt.images[0]?.display.src);
  }

  function renderPosition() {
    const at = position();
    ui.position.textContent = at >= 0 ? `${t.number(at + 1)} / ${t.number(list.length)}` : '';
    ui.prev.disabled = at <= 0;
    ui.next.disabled = at === -1 || at >= list.length - 1;
  }

  function hide() {
    if (!dialog.open) return;
    dialog.close();
    const id = entry?.prompt.id;
    entry = null;
    if (id) onHide(id);
  }

  /**
   * Show the prompt selected in `next` (or close the dialog when none is selected).
   * @param {import('./route.js').State} next
   * @param {{results: object[], terms: string[]}} view current gallery results and query terms
   * @param {{force?: boolean}} [options] re-render even if the prompt is unchanged
   */
  function render(next, { results, terms }, { force = false } = {}) {
    if (!next.prompt) {
      hide();
      return;
    }
    const found = catalog.byId.get(next.prompt);
    if (!found) {
      // A link to a prompt that has since moved to another folder: follow it.
      const moved = findMoved(index.prompts, next.prompt);
      if (moved) {
        navigate({ ...next, prompt: moved.id }, { replace: true });
        return;
      }
      showToast(t('toast.notFound', { id: next.prompt }));
      navigate(galleryState(next), { replace: true });
      return;
    }
    state = next;
    list = results.some((e) => e.prompt.id === found.prompt.id)
      ? results
      : catalog.search({ ...defaultState(), sort: next.sort }).results;
    const key = `${found.prompt.id}\u0000${terms.join('\u0000')}`;
    // Another prompt, or the dialog was closed (hide() forgets the entry).
    const changed = entry !== found;
    if (renderedKey !== key || changed || force) {
      entry = found;
      renderedKey = key;
      renderPrompt(terms);
    }
    renderFavorite();
    renderPosition();
    showImage(next.image ?? 0);
    if (!dialog.open) {
      dialog.showModal();
      // Focus the dialog itself rather than pre-selecting its first button.
      dialog.focus();
    }
    if (changed) {
      // Start at the top: the text column scrolls on wide screens, the whole body on narrow
      // ones. Only once the dialog is shown, as a hidden dialog keeps its old position.
      ui.info.scrollTop = 0;
      ui.body.scrollTop = 0;
      // A followed "More like this" link was just replaced: keep the focus in the dialog.
      if (!dialog.contains(document.activeElement)) dialog.focus();
    }
    comments?.show({
      id: entry.prompt.id,
      title: entry.prompt.title,
      language: disqusLanguage(t.locale),
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
    });
  }

  /** Handle a keydown while the dialog is open; returns true when the key was used. */
  function handleKey(event) {
    // In right-to-left layouts "previous" is on the right.
    const back = document.documentElement.dir === 'rtl' ? 1 : -1;
    const keys = {
      arrowleft: () => flow(back),
      arrowright: () => flow(-back),
      j: () => step(1),
      k: () => step(-1),
      c: copyPrompt,
      f: () => entry && toggleFavorite(entry.prompt.id),
    };
    const action = keys[event.key.toLowerCase()];
    if (!action) return false;
    event.preventDefault();
    action();
    return true;
  }

  return {
    render,
    handleKey,
    isOpen: () => dialog.open,
    title: () => entry?.prompt.title,
    currentId: () => entry?.prompt.id ?? '',
  };
}
