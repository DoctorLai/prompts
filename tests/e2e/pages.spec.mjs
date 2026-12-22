import { currentHash, expect, promptHash, test, uniquelyNamed } from './fixtures.mjs';

/** The static page of a prompt, relative to the site root (see promptPagePath in route.js). */
const pagePath = (id) => `p/${id.split('/').map(encodeURIComponent).join('/')}/`;

/** A prompt with several images when there is one, so links can point at the second image. */
const pickPrompt = (index) =>
  index.prompts.find((prompt) => prompt.images.length > 1) ?? index.prompts[0];

test('every prompt has a static page with its images and text', async ({ page, index }) => {
  const prompt = pickPrompt(index);
  await page.goto(`./${pagePath(prompt.id)}`);
  await expect(page).toHaveTitle(`${prompt.title} · ${index.site.title}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(prompt.title);
  expect(await page.locator('#prompt-text').textContent()).toBe(prompt.text);
  const images = page.locator('.prompt-article-images img');
  await expect(images).toHaveCount(prompt.images.length);
  if (prompt.images.length > 0) {
    await expect
      .poll(() => images.first().evaluate((image) => image.complete && image.naturalWidth))
      .toBeGreaterThan(0);
  }
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize().width);

  await page.getByRole('link', { name: 'Open in the gallery' }).first().click();
  await expect(page.locator('#detail-title')).toHaveText(prompt.title);
});

test('a link preview image comes with every page that has images', async ({ page, index }) => {
  test.skip(!index.site.url, 'no site address in site.config.json');
  const prompt = pickPrompt(index);
  for (const path of ['./', `./${pagePath(prompt.id)}`]) {
    await page.goto(path);
    const image = await page.locator('meta[property="og:image"]').getAttribute('content');
    // The address points at the deployed site; fetch the same file from this server.
    const local = new URL(image).pathname.slice(new URL(index.site.url).pathname.length);
    const response = await page.request.get(local);
    expect(response.headers()['content-type'], image).toBe('image/jpeg');
  }
});

test('copies the prompt on its static page', async ({ page, context, index }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const prompt = index.prompts[0];
  await page.goto(`./${pagePath(prompt.id)}`);
  await page.getByRole('button', { name: 'Copy prompt' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(prompt.text);
});

test('copies a link that opens the same prompt and image', async ({ page, context, index }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const prompt = pickPrompt(index);
  const query = prompt.images.length > 1 ? '?image=2' : '';
  await page.goto(`./${promptHash(prompt.id, query)}`);
  const native = await page.evaluate(() => typeof navigator.share === 'function');
  test.skip(native, 'opens the native share sheet instead');
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.locator('#toast')).toHaveText('Link copied to clipboard');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  // The static page (for link previews), which forwards to the prompt view.
  expect(link).toBe(new URL(`${pagePath(prompt.id)}#open${query}`, page.url()).href);

  await page.goto('about:blank');
  await page.goto(link);
  await expect(page.locator('#detail-title')).toHaveText(prompt.title);
  expect(await currentHash(page)).toBe(promptHash(prompt.id, query));
});

test('suggests similar prompts and opens them at the top', async ({ page, index }) => {
  const shareTag = (a, b) => a !== b && a.tags.some((tag) => b.tags.includes(tag));
  const prompt = index.prompts.find((p) => index.prompts.some((other) => shareTag(p, other)));
  test.skip(!prompt, 'no two prompts share a tag');
  await page.goto(`./${promptHash(prompt.id)}`);
  const related = page.locator('#related');
  await expect(related.getByRole('heading', { name: 'More like this' })).toBeVisible();
  const link = related.getByRole('link').first();
  const title = (await link.textContent()).trim();
  await link.click();
  await expect(page.locator('#detail-title')).toHaveText(title);
  await expect(page.locator('#detail')).toBeFocused();
  const scrolled = await page.evaluate(() =>
    ['.detail-body', '#detail-info'].map((selector) => document.querySelector(selector).scrollTop),
  );
  expect(scrolled, 'the new prompt is shown from the top').toEqual([0, 0]);

  await page.goBack();
  await expect(page.locator('#detail-title')).toHaveText(prompt.title);
});

test('publishes a sitemap, a feed and an installable app', async ({ page, request, index }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(href)).json();
  expect(manifest.name).toBe(index.site.title);
  for (const icon of manifest.icons) {
    expect((await request.get(icon.src)).ok(), icon.src).toBeTruthy();
  }
  test.skip(!index.site.url, 'sitemap.xml and feed.xml need the site address');
  const sitemap = await (await request.get('sitemap.xml')).text();
  for (const prompt of index.prompts) {
    expect(sitemap).toContain(`<loc>${new URL(pagePath(prompt.id), index.site.url).href}</loc>`);
  }
  const feed = await request.get('feed.xml');
  expect(feed.headers()['content-type']).toContain('xml');
  const [newest] = [...index.prompts].sort((a, b) => Date.parse(b.added) - Date.parse(a.added));
  expect(await feed.text()).toContain(
    `<id>${new URL(pagePath(newest.id), index.site.url).href}</id>`,
  );
});

test.describe('missing addresses', () => {
  // The browser logs every page that answers 404 as a console error.
  test.use({ allowedConsoleErrors: [/status of 404/] });

  test('the old page of a moved prompt forwards to the prompt', async ({ page, index }) => {
    const prompt = uniquelyNamed(index);
    test.skip(!prompt, 'every prompt name is used more than once');
    await page.goto(`./p/moved-away/${encodeURIComponent(prompt.slug)}/#open?image=1`);
    await expect(page.locator('#detail-title')).toHaveText(prompt.title);
    await expect.poll(() => currentHash(page)).toBe(promptHash(prompt.id, '?image=1'));
  });

  test('any other address shows a page that links to the gallery', async ({ page, index }) => {
    const response = await page.goto('./no/such/page');
    expect(response.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
    await page.getByRole('link', { name: 'Open the gallery' }).click();
    await expect(page.locator('.card')).toHaveCount(index.prompts.length);
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the gallery lists every prompt with a link to its page', async ({ page, index }) => {
    await page.goto('./');
    await expect(page.locator('.card')).toHaveCount(index.prompts.length);
    await expect(page.locator('#status')).toBeHidden();
    const card = page.locator('.card-link').first();
    const title = await card.locator('.card-title').textContent();
    await card.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  });
});

test('links to the documentation and the privacy policy in the footer', async ({ page }) => {
  await page.goto('./');
  await page.locator('#footer').getByRole('link', { name: 'Docs' }).click();
  await expect(page).toHaveURL(/\/docs\/$/);
  const screenshot = page.locator('.doc img').first();
  await expect.poll(() => screenshot.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await page.locator('.site-footer').getByRole('link', { name: 'Privacy policy' }).click();
  await expect(page).toHaveURL(/\/privacy\/$/);
  await expect(page.getByRole('link', { name: 'Ads Settings' })).toBeVisible();
});
