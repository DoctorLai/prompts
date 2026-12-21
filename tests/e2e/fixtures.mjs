import { expect, test as base } from '@playwright/test';

export { expect };

/**
 * Stand-ins for Disqus' embed.js and count.js, so the tests never depend on disqus.com. The
 * fake thread writes what it was configured with into #disqus_thread's data attributes; the
 * fake counts come from window.__disqusCounts ({identifier: count}).
 */
const FAKE_DISQUS = {
  'embed.js': `(() => {
    const thread = document.getElementById('disqus_thread');
    const show = (config) => {
      const context = { page: {}, callbacks: {} };
      config.call(context);
      Object.assign(thread.dataset, {
        loads: String(Number(thread.dataset.loads ?? 0) + 1),
        identifier: context.page.identifier,
        url: context.page.url,
        title: context.page.title,
        language: context.language ?? '',
      });
      thread.textContent = 'Comments for ' + context.page.identifier;
    };
    window.DISQUS = { reset: ({ reload, config }) => reload && show(config) };
    show(window.disqus_config);
  })();`,
  'count.js': `var DISQUSWIDGETS = {
    displayCount() {},
    getCount() {
      const counts = window.__disqusCounts ?? {};
      const data = [...document.querySelectorAll('.disqus-comment-count[data-disqus-identifier]')]
        .map((element) => element.dataset.disqusIdentifier)
        .map((id) => ({ id, comments: counts[id] ?? 0 }));
      const text = { comments: { zero: '0 Comments', one: '1 Comment', multiple: '{num} Comments' } };
      setTimeout(() => DISQUSWIDGETS.displayCount({ text, counts: data }));
    },
  };
  DISQUSWIDGETS.getCount();`,
};

/** Requests to any Disqus site, e.g. https://ai-prompts-1.disqus.com/embed.js. */
export const DISQUS_REQUEST = /^https:\/\/[\w-]+\.disqus\.com\//;

/**
 * Expectations are derived from the served data/index.json rather than hard-coded, so the
 * suites keep passing as prompts are added. Every test also fails on console / page errors,
 * except those matching `allowedConsoleErrors`.
 */
export const test = base.extend({
  allowedConsoleErrors: [[], { option: true }],
  context: async ({ context }, use) => {
    // Keep test visits out of Analytics and AdSense, including cross-origin script loads.
    const emptyScript = (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: '',
      });
    await context.route('https://doctorlai.github.io/ga.js', emptyScript);
    await context.route('https://pagead2.googlesyndication.com/**', emptyScript);
    await context.route(DISQUS_REQUEST, (route) => {
      const file = new URL(route.request().url()).pathname.slice(1);
      return route.fulfill({ contentType: 'text/javascript', body: FAKE_DISQUS[file] ?? '' });
    });
    await use(context);
  },
  index: async ({ request }, use) => {
    const response = await request.get('data/index.json');
    expect(response.ok()).toBeTruthy();
    await use(await response.json());
  },
  page: async ({ page, allowedConsoleErrors }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await use(page);
    const unexpected = errors.filter((error) => !allowedConsoleErrors.some((re) => re.test(error)));
    expect(unexpected, 'console and page errors').toEqual([]);
  },
});

export const promptHash = (id, query = '') =>
  `#/prompt/${id.split('/').map(encodeURIComponent).join('/')}${query}`;
export const currentHash = (page) => page.evaluate(() => location.hash);
export const searchBox = (page) => page.getByRole('searchbox', { name: 'Search prompts' });

/** A prompt whose name no other prompt has, so links to its old addresses still find it. */
export const uniquelyNamed = (index) =>
  index.prompts.find(
    (prompt) => index.prompts.filter((other) => other.slug === prompt.slug).length === 1,
  );
