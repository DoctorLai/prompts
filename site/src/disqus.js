/**
 * Disqus comments (https://disqus.com/admin/universalcode/) for the single-page app: thread
 * names and addresses, the comment thread of the open prompt, and comment counts.
 *
 * Disqus tells threads apart by `page.identifier`, and ignores plain "#" fragments in
 * `page.url`, so every prompt gets the identifier "prompt/<id>" and the "#!" address
 * "<site>#!/prompt/<id>" (route.js opens those).
 */

const SHORTNAME = /^[a-z0-9_-]{1,64}$/i;

/** Our interface languages that Disqus names differently; the others use the same code. */
const DISQUS_LANGUAGES = {
  'zh-CN': 'zh',
  'zh-TW': 'zh_TW',
  es: 'es_ES',
  'pt-BR': 'pt_BR',
  sv: 'sv_SE',
};

/** True for a valid Disqus shortname (it becomes part of the script addresses). */
export const isShortname = (value) => typeof value === 'string' && SHORTNAME.test(value);

/** The Disqus thread identifier of a prompt. */
export const threadIdentifier = (promptId) => `prompt/${promptId}`;

/**
 * The public address of a prompt's thread.
 * @param {string} siteUrl the site address, e.g. "https://doctorlai.github.io/prompts/"
 * @param {string} promptId
 */
export function threadUrl(siteUrl, promptId) {
  return `${siteUrl}#!/prompt/${promptId.split('/').map(encodeURIComponent).join('/')}`;
}

/** The Disqus language code for an interface language. */
export const disqusLanguage = (locale) => DISQUS_LANGUAGES[locale] ?? locale;

const loadedScripts = new Map();

/**
 * Load a script once. Resolves when it has run and rejects when it cannot be loaded (content
 * blockers often block Disqus); a failed script is tried again on the next call.
 * @param {string} src
 * @param {{id?: string, attributes?: Record<string, string>, document?: Document}} [options]
 * @returns {Promise<void>}
 */
export function loadScript(src, { id, attributes = {}, document = globalThis.document } = {}) {
  if (loadedScripts.has(src)) return loadedScripts.get(src);
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    if (id) script.id = id;
    for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => {
      loadedScripts.delete(src);
      script.remove();
      reject(new Error(`Could not load ${src}`));
    });
    (document.head ?? document.body).append(script);
  });
  loadedScripts.set(src, promise);
  return promise;
}

/**
 * Call `onChange(visible)` whenever `element` starts or stops being visible on screen.
 * Without IntersectionObserver the element counts as visible.
 * @returns {() => void} stops observing
 */
export function observeVisibility(
  element,
  onChange,
  { IntersectionObserver = globalThis.IntersectionObserver } = {},
) {
  if (typeof IntersectionObserver !== 'function') {
    onChange(true);
    return () => {};
  }
  const observer = new IntersectionObserver((entries) => {
    onChange(entries[entries.length - 1].isIntersecting);
  });
  observer.observe(element);
  return () => observer.disconnect();
}

/**
 * The Disqus thread of the open prompt. Disqus is loaded only once its section is visible, and
 * switches threads with DISQUS.reset when another prompt, language or color scheme is shown.
 * @param {object} options
 * @param {string} options.shortname
 * @param {string} options.siteUrl the site address that thread links start with
 * @param {Element} options.element the comments section, observed for visibility
 * @param {(status: 'loading' | 'ready' | 'error') => void} [options.onStatus]
 */
export function createDisqusThread({
  shortname,
  siteUrl,
  element,
  onStatus = () => {},
  load = loadScript,
  observe = observeVisibility,
  win = globalThis,
}) {
  /** @type {{id: string, title: string, language?: string, colorScheme?: string} | null} */
  let wanted = null;
  let shown = '';
  let visible = false;
  let loading = false;
  let failed = false;

  const keyOf = ({ id, language = '', colorScheme = '' }) =>
    [id, language, colorScheme].join('\u0000');
  const configFor = ({ id, title, language }) =>
    function disqusConfig() {
      this.page.identifier = threadIdentifier(id);
      this.page.url = threadUrl(siteUrl, id);
      this.page.title = title;
      if (language) this.language = language;
    };

  async function update() {
    if (!wanted || !visible || failed || keyOf(wanted) === shown) return;
    shown = keyOf(wanted);
    if (typeof win.DISQUS?.reset === 'function') {
      win.DISQUS.reset({ reload: true, config: configFor(wanted) });
      return;
    }
    // embed.js reads disqus_config when it runs, so a prompt opened meanwhile is used instead.
    win.disqus_config = configFor(wanted);
    if (loading) return;
    loading = true;
    onStatus('loading');
    try {
      await load(`https://${shortname}.disqus.com/embed.js`, {
        attributes: { 'data-timestamp': String(Date.now()) },
      });
      onStatus('ready');
    } catch {
      // Blocked or offline: show the error instead of retrying on every prompt.
      failed = true;
      onStatus('error');
    } finally {
      loading = false;
    }
  }

  const stop = observe(element, (isVisible) => {
    visible = isVisible;
    update();
  });

  return {
    /**
     * Show the thread of a prompt (when the comments are visible).
     * @param {{id: string, title: string, language?: string, colorScheme?: string}} prompt
     */
    show(prompt) {
      wanted = prompt;
      update();
    },
    stop,
  };
}

/**
 * Fetch the comment counts of threads with Disqus' count.js, which looks up the threads named
 * by `.disqus-comment-count[data-disqus-identifier]` elements. count.js would write its own
 * (English) "N Comments" texts into them; the numbers are passed to `onCounts` instead, so the
 * gallery can show them translated.
 * @param {object} options
 * @param {string} options.shortname
 * @param {string[]} options.identifiers thread identifiers
 * @param {(counts: Map<string, number>) => void} options.onCounts called as counts arrive
 * @returns {Promise<void>} settles once count.js has loaded (or failed to)
 */
export async function loadCommentCounts({
  shortname,
  identifiers,
  onCounts,
  load = loadScript,
  win = globalThis,
  document = globalThis.document,
}) {
  if (identifiers.length === 0) return;
  const carriers = document.createElement('div');
  carriers.hidden = true;
  for (const identifier of identifiers) {
    const carrier = document.createElement('span');
    carrier.className = 'disqus-comment-count';
    carrier.dataset.disqusIdentifier = identifier;
    carriers.append(carrier);
  }
  document.body.append(carriers);

  win.disqus_shortname = shortname;
  try {
    await load(`https://${shortname}.disqus.com/count.js`, { id: 'dsq-count-scr' });
  } catch {
    return;
  }
  const widgets = win.DISQUSWIDGETS;
  if (!widgets) return;
  // count.js has requested the counts; replace the function its responses call.
  const counts = new Map();
  widgets.displayCount = (data) => {
    for (const { id, comments } of data?.counts ?? []) {
      if (typeof id === 'string' && Number.isInteger(comments)) counts.set(id, comments);
    }
    onCounts(counts);
  };
}
