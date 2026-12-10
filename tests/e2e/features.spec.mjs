import { currentHash, expect, promptHash, test } from './fixtures.mjs';

const YELLOW = 'rgb(255, 213, 79)';
const storedValue = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);

test('switches the interface language and remembers it', async ({ page, index }) => {
  await page.goto('./');
  await page.locator('.card').first().waitFor();
  await page.locator('#locale').selectOption('zh-CN');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await expect(page.getByRole('searchbox', { name: '搜索提示词' })).toBeVisible();
  await expect(page.locator('#result-count')).toHaveText(`${index.prompts.length} 个提示词`);
  expect(await storedValue(page, 'prompts.locale')).toBe('"zh-CN"');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await expect(page.locator('#result-count')).toHaveText(`${index.prompts.length} 个提示词`);
});

test('mirrors the layout for right-to-left languages', async ({ page }) => {
  await page.goto('./');
  await page.locator('.card').first().waitFor();
  await page.locator('#locale').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#help-key-previous')).toHaveText('→');
  const viewport = page.viewportSize();
  const brand = await page.locator('.brand').boundingBox();
  expect(brand.x, 'the brand moves to the right').toBeGreaterThan(viewport.width / 2);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(viewport.width);
  // "3 / 16" must not be reordered to "16 / 3" by the right-to-left text direction.
  await page.locator('.card-link').first().click();
  await expect(page.locator('#detail-position')).toHaveCSS('direction', 'ltr');
});

test.describe('in a browser set to Traditional Chinese', () => {
  test.use({ locale: 'zh-TW' });

  test('starts in Traditional Chinese', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
    await expect(page.getByRole('searchbox', { name: '搜尋提示詞' })).toBeVisible();
  });
});

test('cycles the color theme and shows yellow links in dark mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('./');
  const html = page.locator('html');
  const button = page.locator('#theme-button');
  const sourceLink = page.locator('#footer').getByRole('link', { name: 'Source on GitHub' });
  await expect(button).toHaveAttribute('aria-label', 'Theme: Auto');
  await expect(sourceLink).toHaveCSS('color', 'rgb(47, 95, 208)');

  await button.click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await button.click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(button).toHaveAttribute('aria-label', 'Theme: Dark');
  await expect(sourceLink).toHaveCSS('color', YELLOW);
  expect(await storedValue(page, 'prompts.theme')).toBe('"dark"');

  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await button.click();
  await expect(html).not.toHaveAttribute('data-theme');
});

test('follows a dark system theme with yellow links', async ({ page, index }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`./${promptHash(index.prompts[0].id)}`);
  await expect(page.locator('#info-meta a').first()).toHaveCSS('color', YELLOW);
});

test('saves favorites, filters by them and remembers them', async ({ page }) => {
  await page.goto('./');
  const id = await page.locator('.card-link').first().getAttribute('data-id');
  const heart = page.locator(`.card-favorite[data-id="${id}"]`);
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#favorites-count')).toHaveText('1');
  expect(await storedValue(page, 'prompts.favorites')).toBe(JSON.stringify([id]));

  await page.locator('#favorites-toggle').click();
  await expect.poll(() => currentHash(page)).toBe('#/?favorites=1');
  await expect(page.locator('.card')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.card')).toHaveCount(1);

  await heart.click();
  await expect(page.locator('.card')).toHaveCount(0);
  await expect(page.locator('#empty-message')).toHaveText(
    'No favorites yet. Use the ♡ button on a prompt to save it here.',
  );
});

test('syncs favorites between open tabs', async ({ page, context }) => {
  await page.goto('./');
  const other = await context.newPage();
  await other.goto('./');
  const id = await page.locator('.card-link').first().getAttribute('data-id');
  await page.locator(`.card-favorite[data-id="${id}"]`).click();
  const heart = other.locator(`.card-favorite[data-id="${id}"]`);
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await expect(other.locator('#favorites-count')).toHaveText('1');
});

test('toggles the open prompt as a favorite with F', async ({ page, index, isMobile }) => {
  test.skip(isMobile, 'needs a hardware keyboard');
  const [prompt] = index.prompts;
  await page.goto(`./${promptHash(prompt.id)}`);
  const button = page.locator('#detail-favorite');
  await expect(button).toHaveAttribute('aria-label', 'Add to favorites');
  await page.keyboard.press('f');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(button).toHaveAttribute('aria-label', 'Remove from favorites');
  await page.keyboard.press('Escape');
  const heart = page.locator(`.card-favorite[data-id="${prompt.id}"]`);
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
});

test('opens random prompts with the button and the R key', async ({ page, isMobile }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Random', exact: true }).click();
  const dialog = page.locator('#detail');
  await expect(dialog).toBeVisible();
  await expect.poll(() => currentHash(page)).toMatch(/^#\/prompt\//);
  if (isMobile) return;

  const first = await currentHash(page);
  await page.keyboard.press('r');
  await expect.poll(() => currentHash(page)).not.toBe(first);
  await expect(dialog).toBeVisible();
});

test('shows the version and links its commit', async ({ page, index }) => {
  const { version, commit, sha } = index.build;
  await page.goto('./');
  const footer = page.locator('#footer');
  await expect(footer).toContainText(`Version: ${version}${commit ? ` (${commit})` : ''}`);
  if (commit) {
    await expect(footer.getByRole('link', { name: commit })).toHaveAttribute(
      'href',
      `${index.site.repository}/commit/${sha}`,
    );
  }
});

test.describe('in a time zone west of UTC', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('keeps date-only metadata on its UTC calendar date', async ({ page, index }) => {
    const [prompt] = index.prompts;
    await page.route('**/data/index.json*', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.prompts.find((p) => p.id === prompt.id).added = '2026-02-03T00:00:00.000Z';
      await route.fulfill({ response, json });
    });
    await page.goto(`./${promptHash(prompt.id)}`);
    await expect(page.locator('#info-meta time')).toHaveText('Added Feb 3, 2026');
  });
});

test('keeps every saved setting under the "prompts." prefix', async ({ page }) => {
  await page.goto('./');
  await page.locator('.card-favorite').first().click();
  await page.locator('#theme-button').click();
  await page.locator('#locale').selectOption('de');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  expect(keys).toEqual(['prompts.favorites', 'prompts.locale', 'prompts.theme']);
});

test('the skip link moves the focus to the results and keeps the view', async ({ page, index }) => {
  const [tag] = index.tags;
  test.skip(!tag, 'no tags in the collection');
  const hash = `#/?${new URLSearchParams({ tags: tag.id })}`;
  await page.goto(`./${hash}`);
  await expect(page.locator('.card')).toHaveCount(tag.count);
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#results')).toBeFocused();
  expect(await currentHash(page)).toBe(hash);
  await expect(page.locator('.card')).toHaveCount(tag.count);
});

test('facet chips and the clear button keep the keyboard focus', async ({
  page,
  index,
  isMobile,
}) => {
  test.skip(isMobile, 'needs a hardware keyboard');
  const [tag] = index.tags;
  test.skip(!tag, 'no tags in the collection');
  await page.goto('./');
  const chip = page.locator(`#facet-tags .chip[data-value="${tag.id}"]`);
  await chip.focus();
  await page.keyboard.press('Enter');
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await expect(chip).toBeFocused();
  await page.keyboard.press('Space');
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => currentHash(page)).toBe('#/');

  await page.keyboard.press('Enter');
  await page.locator('#clear-filters').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => currentHash(page)).toBe('#/');
  await expect(page.locator('#results')).toBeFocused();
});

test('choosing what is already shown adds no history entry', async ({ page, index }) => {
  test.skip(index.languages.length < 2, 'the language filter is hidden');
  await page.goto('./');
  await page.locator('.card').first().waitFor();
  const entries = await page.evaluate(() => history.length);
  const all = page.locator('#facet-language .chip[data-value=""]');
  await all.click();
  await all.click();
  expect(await page.evaluate(() => history.length)).toBe(entries);
});

test('a prompt without images shows placeholders and no original link', async ({ page, index }) => {
  const [prompt] = index.prompts;
  await page.route('**/data/index.json*', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.prompts.find((p) => p.id === prompt.id).images = [];
    await route.fulfill({ response, json });
  });
  await page.goto(`./${promptHash(prompt.id)}`);
  await expect(page.locator('#viewer-empty')).toBeVisible();
  await expect(page.locator('#viewer-original')).toBeHidden();
  await page.getByRole('button', { name: 'Close' }).first().click();
  const card = page.locator('.card').filter({ has: page.locator(`[data-id="${prompt.id}"]`) });
  await expect(card.locator('.card-placeholder')).toHaveText('No image');
});

test('links on the dark image viewer stay yellow in the light theme', async ({ page, index }) => {
  const prompt = index.prompts.find((p) => p.images.length > 0);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(`./${promptHash(prompt.id)}`);
  await expect(page.locator('#viewer-original')).toHaveCSS('color', YELLOW);
});

test('links to Buy Me a Coffee in the header, the prompt view and the footer', async ({
  page,
  index,
}) => {
  const url = index.site.buyMeACoffee;
  test.skip(!url, 'no Buy Me a Coffee link in site.config.json');
  const name = 'Buy me a coffee';
  await page.goto(`./${promptHash(index.prompts[0].id)}`);
  const inPrompt = page.locator('#detail').getByRole('link', { name });
  await expect(inPrompt).toBeVisible();
  await expect(inPrompt).toHaveAttribute('href', url);
  await expect(inPrompt).toHaveAttribute('target', '_blank');

  await page.getByRole('button', { name: 'Close' }).first().click();
  await expect(page.locator('#detail')).toBeHidden();
  const inHeader = page.locator('.site-header').getByRole('link', { name });
  await expect(inHeader).toBeVisible();
  await expect(inHeader).toHaveAttribute('href', url);
  const inFooter = page.locator('#footer').getByRole('link', { name });
  await expect(inFooter).toBeVisible();
  await expect(inFooter).toHaveAttribute('href', url);
});

test('hides the Buy Me a Coffee links when none is configured', async ({ page, index }) => {
  await page.route('**/data/index.json*', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.site.buyMeACoffee = '';
    await route.fulfill({ response, json });
  });
  await page.goto(`./${promptHash(index.prompts[0].id)}`);
  await expect(page.locator('#detail')).toBeVisible();
  await expect(page.locator('#footer')).toContainText('Version:');
  await expect(page.locator('#detail-coffee')).toBeHidden();
  await expect(page.locator('#coffee-link')).toBeHidden();
  await expect(page.locator('#footer .footer-coffee')).toHaveCount(0);
});
