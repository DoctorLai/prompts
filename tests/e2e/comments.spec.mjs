import { parseHash } from '../../site/src/route.js';
import { DISQUS_REQUEST, currentHash, expect, promptHash, test } from './fixtures.mjs';

/** The fake Disqus thread (see fixtures.mjs) records what it was configured with. */
const thread = (page) => page.locator('#disqus_thread');
const threadUrl = (index, id) => `${index.site.url}#!${promptHash(id).slice(1)}`;

test.beforeEach(({ index }) => {
  test.skip(!index.site.disqus, 'no Disqus site in site.config.json');
});

test('shows the Disqus thread of the open prompt', async ({ page, index }) => {
  const [prompt] = index.prompts;
  await page.goto(`./${promptHash(prompt.id)}`);
  const comments = page.locator('#comments');
  await expect(comments.getByRole('heading', { name: 'Comments' })).toBeVisible();
  await comments.scrollIntoViewIfNeeded();
  await expect(thread(page)).toHaveAttribute('data-identifier', `prompt/${prompt.id}`);
  await expect(thread(page)).toHaveAttribute('data-url', threadUrl(index, prompt.id));
  await expect(thread(page)).toHaveAttribute('data-title', prompt.title);
  await expect(thread(page)).toHaveAttribute('data-language', 'en');
  await expect(thread(page)).toHaveAttribute('data-loads', '1');

  // Another prompt reuses Disqus (DISQUS.reset) with that prompt's thread.
  const next = page.locator('#detail-next');
  await ((await next.isEnabled()) ? next : page.locator('#detail-prev')).click();
  await expect.poll(async () => parseHash(await currentHash(page)).prompt).not.toBe(prompt.id);
  const other = parseHash(await currentHash(page)).prompt;
  await comments.scrollIntoViewIfNeeded();
  await expect(thread(page)).toHaveAttribute('data-identifier', `prompt/${other}`);
  await expect(thread(page)).toHaveAttribute('data-loads', '2');
});

test('shows Disqus in the interface language', async ({ page }) => {
  await page.goto('./');
  await page.locator('#locale').selectOption('zh-TW');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
  await page.locator('.card-link').first().click();
  const comments = page.locator('#comments');
  await expect(comments.getByRole('heading', { name: '留言' })).toBeVisible();
  await comments.scrollIntoViewIfNeeded();
  await expect(thread(page)).toHaveAttribute('data-language', 'zh_TW');
});

test('shows comment counts on the cards', async ({ page, index }) => {
  const [first, second] = index.prompts;
  const counts = { [`prompt/${first.id}`]: 3, [`prompt/${second.id}`]: 0 };
  await page.addInitScript((value) => {
    window.__disqusCounts = value;
  }, counts);
  let countRequests = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/count.js')) countRequests += 1;
  });
  await page.goto('./');
  const badge = page.locator(`.card-link[data-id="${first.id}"] .card-comments`);
  await expect(badge).toHaveAttribute('title', '3 comments');
  await expect(badge.locator('span[aria-hidden="true"]')).toHaveText('3');
  await expect(page.getByRole('link', { name: /3 comments/ })).toHaveCount(1);
  await expect(page.locator('.card-comments')).toHaveCount(1);

  // Counts survive re-rendering, e.g. after changing the language.
  await page.locator('#locale').selectOption('de');
  await expect(badge).toHaveAttribute('title', '3 Kommentare');
  expect(countRequests).toBe(1);
});

test('opens a prompt from a Disqus link', async ({ page, index }) => {
  const [prompt] = index.prompts;
  await page.goto(`./${threadUrl(index, prompt.id).slice(index.site.url.length)}#comment-42`);
  await expect(page.getByRole('dialog', { name: prompt.title, exact: true })).toBeVisible();
});

test.describe('when Disqus is blocked', () => {
  test.use({ allowedConsoleErrors: [/Failed to load resource/] });

  test('explains why the comments are missing', async ({ page, index }) => {
    await page.route(DISQUS_REQUEST, (route) => route.abort('blockedbyclient'));
    await page.goto(`./${promptHash(index.prompts[0].id)}`);
    await page.locator('#comments').scrollIntoViewIfNeeded();
    await expect(page.locator('#comments-status')).toHaveText(
      'Comments could not be loaded. A content blocker may be blocking Disqus.',
    );
    await expect(page.locator('.card-comments')).toHaveCount(0);
  });
});

test('loads nothing from Disqus when no Disqus site is configured', async ({ page, index }) => {
  const requests = [];
  page.on('request', (request) => {
    if (DISQUS_REQUEST.test(request.url())) requests.push(request.url());
  });
  await page.route('**/data/index.json*', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.site.disqus = '';
    await route.fulfill({ response, json });
  });
  await page.goto(`./${promptHash(index.prompts[0].id)}`);
  await expect(page.locator('#detail')).toBeVisible();
  await expect(page.locator('#comments')).toBeHidden();
  // Comment counts would be requested once the page is idle.
  await page.evaluate(() => new Promise((resolve) => requestIdleCallback(resolve)));
  expect(requests).toEqual([]);
});
