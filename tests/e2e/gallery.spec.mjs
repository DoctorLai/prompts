import { currentHash, expect, promptHash, searchBox, test, uniquelyNamed } from './fixtures.mjs';

/** A Simplified-Chinese query whose Traditional form appears in a zh-Hant prompt. */
function simplifiedQueryForTraditionalPrompt(index) {
  const [from, to] = index.search.t2s;
  const simplify = (text) =>
    [...text].map((c) => (from.includes(c) ? to[from.indexOf(c)] : c)).join('');
  for (const prompt of index.prompts.filter((p) => p.language === 'zh-Hant')) {
    const chars = [...prompt.text];
    for (let i = 0; i + 1 < chars.length; i++) {
      const pair = chars[i] + chars[i + 1];
      if (/^\p{Script=Han}{2}$/u.test(pair) && simplify(pair) !== pair) {
        return { prompt, query: simplify(pair) };
      }
    }
  }
  return null;
}

test('lists every prompt without horizontal overflow', async ({ page, index }) => {
  await page.goto('./');
  await expect(page.locator('.card')).toHaveCount(index.prompts.length);
  await expect(page.locator('#result-count')).toHaveText(`${index.prompts.length} prompts`);
  // Compare with the device width: mobile browsers widen innerWidth to fit overflowing pages.
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize().width);
});

test('serves every image the index references', async ({ request, index }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'independent of the device; checked once');
  const urls = new Set(
    index.prompts.flatMap((p) => p.images.flatMap((i) => [i.src, i.thumb.src, i.display.src])),
  );
  for (const url of urls) {
    const response = await request.head(url);
    expect(response.status(), url).toBe(200);
    expect(response.headers()['content-type'], url).toMatch(/^image\//);
  }
});

test('opens every prompt and loads each of its images', async ({ page, index }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'checked once');
  test.setTimeout(30_000 + index.prompts.length * 3_000);
  await page.goto('./');
  for (const prompt of index.prompts) {
    for (let i = 0; i < Math.max(prompt.images.length, 1); i++) {
      const hash = promptHash(prompt.id, i > 0 ? `?image=${i + 1}` : '');
      await page.evaluate((target) => {
        location.hash = target;
      }, hash);
      const dialog = page.getByRole('dialog', { name: prompt.title, exact: true });
      await expect(dialog, prompt.id).toBeVisible();
      await expect(dialog.locator('#prompt-text')).toHaveText(prompt.text);
      const image = prompt.images[i];
      if (!image) continue;
      const viewer = dialog.locator('#viewer-image');
      await expect(viewer).toHaveAttribute('src', image.display.src);
      const width = await viewer.evaluate(async (img) => {
        await img.decode();
        return img.naturalWidth;
      });
      expect(width, `${prompt.id} ${image.file}`).toBe(image.display.width);
    }
  }
});

test('a Simplified Chinese query finds Traditional Chinese prompts', async ({ page, index }) => {
  const target = simplifiedQueryForTraditionalPrompt(index);
  test.skip(!target, 'no Traditional Chinese prompt in the collection');
  await page.goto('./');
  await searchBox(page).fill(target.query);
  await expect.poll(() => currentHash(page)).toContain('q=');
  const card = page.locator(`.card-link[data-id="${target.prompt.id}"]`);
  await expect(card).toBeVisible();
  await expect(card.locator('mark').first()).toBeAttached();
});

test('shows an empty state that clears the search', async ({ page, index }) => {
  await page.goto('./#/?q=zzzz-no-such-prompt');
  await expect(page.getByText('No prompts match your search.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search and filters' }).click();
  await expect(page.locator('.card')).toHaveCount(index.prompts.length);
  await expect(searchBox(page)).toHaveValue('');
});

test('tag chips filter the gallery and survive a reload', async ({ page, index }) => {
  const [tag] = index.tags;
  test.skip(!tag, 'no tags in the collection');
  const chip = page
    .locator('#facet-tags .chip')
    .filter({ has: page.getByText(`#${tag.id}`, { exact: true }) });

  await page.goto('./');
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => currentHash(page)).toContain(`tags=${encodeURIComponent(tag.id)}`);
  await expect(page.locator('.card')).toHaveCount(tag.count);

  await page.reload();
  await expect(page.locator('.card')).toHaveCount(tag.count);
  await chip.click();
  await expect(page.locator('.card')).toHaveCount(index.prompts.length);
});

test('drills down into nested categories and back up', async ({ page, index }) => {
  test.skip(index.prompts.length < 2, 'needs two prompts');
  const [first, second] = index.prompts;
  // A fixed tree, only in the index this page loads: "b" holds the first two prompts, "c" inside
  // it the second one, and "a" all the others.
  await page.route('**/data/index.json*', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.categories = [
      { id: 'e2e', parent: null, title: 'E2E' },
      { id: 'e2e/a', parent: 'e2e', title: 'E2E a' },
      { id: 'e2e/b', parent: 'e2e', title: 'E2E b' },
      { id: 'e2e/b/c', parent: 'e2e/b', title: 'E2E c' },
    ].map((category) => ({ ...category, description: '' }));
    for (const prompt of json.prompts) {
      prompt.category = { [first.id]: 'e2e/b', [second.id]: 'e2e/b/c' }[prompt.id] ?? 'e2e/a';
    }
    await route.fulfill({ response, json });
  });
  const chip = (value) => page.locator(`#facet-category .chip[data-value="${value}"]`);
  const cards = page.locator('.card');
  const hashFor = (category) => `#/?${new URLSearchParams({ category })}`;

  await page.goto('./');
  // The only top-level category offers no choice, so its sub-categories show right away.
  await expect(chip('e2e/b')).toBeVisible();
  await expect(chip('e2e/b/c')).toHaveCount(0);
  await chip('e2e/b').click();
  await expect.poll(() => currentHash(page)).toBe(hashFor('e2e/b'));
  await expect(cards).toHaveCount(2);
  await expect(chip('e2e')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip('e2e/b')).toHaveAttribute('aria-pressed', 'true');
  await chip('e2e/b/c').click();
  await expect(cards).toHaveCount(1);
  await expect(page.locator(`.card-link[data-id="${second.id}"]`)).toBeVisible();
  // Pressing the selected category again goes up one level.
  await chip('e2e/b/c').click();
  await expect.poll(() => currentHash(page)).toBe(hashFor('e2e/b'));
  await expect(cards).toHaveCount(2);

  // The prompt view links every folder of the prompt's category.
  await page.locator(`.card-link[data-id="${second.id}"]`).click();
  const folders = page.locator('#info-meta .category-path a');
  await expect(folders).toHaveText(['E2E', 'E2E b', 'E2E c']);
  await folders.nth(1).click();
  await expect(page.locator('#detail')).toBeHidden();
  await expect.poll(() => currentHash(page)).toBe(hashFor('e2e/b'));
  await expect(cards).toHaveCount(2);
});

test('opens a prompt and returns to the same gallery view', async ({ page, index }) => {
  await page.goto('./#/?sort=title');
  const card = page.locator('.card-link').first();
  const id = await card.getAttribute('data-id');
  const prompt = index.prompts.find((p) => p.id === id);

  await card.click();
  const dialog = page.getByRole('dialog', { name: prompt.title });
  await expect(dialog).toBeVisible();
  await expect.poll(() => currentHash(page)).toBe(promptHash(id, '?sort=title'));
  await expect(dialog.locator('#prompt-text')).toHaveText(prompt.text);
  for (const part of ['#info-meta', '#viewer-caption']) {
    await expect(dialog.locator(part)).not.toContainText('null');
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect.poll(() => currentHash(page)).toBe('#/?sort=title');
  await expect(card).toBeFocused();
});

test('opens the next prompt at the top after scrolling the previous one', async ({ page }) => {
  await page.goto('./');
  const cards = page.locator('.card-link');
  await cards.first().click();
  const dialog = page.locator('#detail');
  await expect(dialog).toBeVisible();
  // The text column scrolls on wide screens, the whole body on narrow ones.
  const scrollTops = () =>
    page.evaluate(() =>
      ['.detail-body', '#detail-info'].map(
        (selector) => document.querySelector(selector).scrollTop,
      ),
    );
  await page.evaluate(() => {
    for (const selector of ['.detail-body', '#detail-info']) {
      const element = document.querySelector(selector);
      element.scrollTop = element.scrollHeight;
    }
  });
  expect(Math.max(...(await scrollTops())), 'scrolled down to the comments').toBeGreaterThan(0);

  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await cards.nth(1).click();
  await expect(dialog).toBeVisible();
  expect(await scrollTops()).toEqual([0, 0]);
});

test('keeps a search typed just before opening a prompt', async ({ page, index }) => {
  await page.goto('./');
  const id = await page.locator('.card-link').first().getAttribute('data-id');
  const word = index.prompts.find((p) => p.id === id).title.split(' ')[0];
  // Click within the search debounce window: the dialog must stay open afterwards.
  await searchBox(page).fill(word);
  await page.locator(`.card-link[data-id="${id}"]`).click();
  await page.waitForTimeout(500);
  await expect(page.locator('dialog#detail')).toBeVisible();
  await expect.poll(() => currentHash(page)).toBe(promptHash(id, `?q=${encodeURIComponent(word)}`));
});

for (const { action, selector } of [
  { action: 'filtering by a tag', selector: '#facet-tags .chip[data-facet="tags"]:enabled' },
  { action: 'toggling a favorite', selector: '.card-favorite' },
]) {
  test(`keeps a pending search when ${action}`, async ({ page, index }) => {
    test.skip(!index.tags.length, 'no tags in the collection');
    const word = index.prompts[0].title.split(' ')[0];
    await page.goto('./');
    await page.locator(selector).first().waitFor();
    // Both actions happen before the debounce timer can commit the search.
    await page.evaluate(
      ({ word, selector }) => {
        const search = document.getElementById('search');
        search.focus();
        search.value = word;
        search.dispatchEvent(new Event('input', { bubbles: true }));
        const button = document.querySelector(selector);
        button.focus();
        button.click();
      },
      { word, selector },
    );
    await expect(searchBox(page)).toHaveValue(word);
    await expect.poll(() => currentHash(page)).toContain(`q=${encodeURIComponent(word)}`);
  });
}

for (const query of ['', 'office']) {
  test(`discards a pending search when navigating Home from ${query ? 'a search' : 'the gallery'}`, async ({
    page,
  }) => {
    await page.goto(`./#/${query ? `?q=${query}` : ''}`);
    await expect(searchBox(page)).toHaveValue(query);
    await page.evaluate(() => {
      const input = document.getElementById('search');
      input.focus();
      input.value = 'kitchen';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const home = document.querySelector('.brand');
      home.focus();
      home.click();
    });
    await page.waitForTimeout(500);
    expect(await currentHash(page)).toBe('#/');
    await expect(searchBox(page)).toHaveValue('');
  });
}

test('discards a pending search when navigating Back with the search focused', async ({ page }) => {
  await page.goto('./#/?q=office');
  await expect(searchBox(page)).toHaveValue('office');
  await page.evaluate(() => {
    location.hash = '#/?q=night';
  });
  await expect(searchBox(page)).toHaveValue('night');
  await page.evaluate(() => {
    const input = document.getElementById('search');
    input.focus();
    input.value = 'kitchen';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    history.back();
  });
  await page.waitForTimeout(500);
  expect(await currentHash(page)).toBe('#/?q=office');
  await expect(searchBox(page)).toHaveValue('office');
});

test('keeps a prompt reached through history open after discarding a pending search', async ({
  page,
  index,
}) => {
  const hash = promptHash(index.prompts[0].id, '?q=office');
  await page.goto('./#/?q=office');
  await expect(searchBox(page)).toHaveValue('office');
  await page.evaluate((target) => {
    location.hash = target;
  }, hash);
  await expect(page.locator('#detail')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#detail')).toBeHidden();
  await page.evaluate(() => {
    const input = document.getElementById('search');
    input.focus();
    input.value = 'kitchen';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    history.forward();
  });
  await page.waitForTimeout(500);
  expect(await currentHash(page)).toBe(hash);
  await expect(page.locator('#detail')).toBeVisible();
  await expect(searchBox(page)).toHaveValue('office');
});

test('steps through images and prompts', async ({ page, index }) => {
  const prompt = index.prompts.find((p) => p.images.length > 1);
  test.skip(!prompt, 'no prompt with several images');
  const count = prompt.images.length;
  const counter = page.locator('#viewer-counter');
  const position = page.locator('#detail-position');

  await page.goto(`./${promptHash(prompt.id)}`);
  await expect(counter).toHaveText(`1 / ${count}`);
  await page.getByRole('button', { name: 'Next image' }).click();
  await expect(counter).toHaveText(`2 / ${count}`);
  await expect.poll(() => currentHash(page)).toContain('image=2');
  await page.getByRole('button', { name: `Show image ${count} of ${count}` }).click();
  await expect(counter).toHaveText(`${count} / ${count}`);

  // At the last image, → continues with the next prompt (K/J step whole prompts).
  const [at, total] = (await position.textContent()).split(' / ').map(Number);
  if (at < total) {
    await page.keyboard.press('ArrowRight');
    await expect(position).toHaveText(`${at + 1} / ${total}`);
    await page.keyboard.press('k');
  } else {
    await page.keyboard.press('k');
    await expect(position).toHaveText(`${at - 1} / ${total}`);
    await page.keyboard.press('j');
  }
  await expect(position).toHaveText(`${at} / ${total}`);
  await expect(page.getByRole('dialog', { name: prompt.title })).toBeVisible();
});

test('copies the prompt to the clipboard', async ({ page, context, index }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const [prompt] = index.prompts;
  await page.goto(`./${promptHash(prompt.id)}`);
  await page.getByRole('button', { name: 'Copy prompt' }).click();
  await expect(page.locator('#toast')).toHaveText('Prompt copied to clipboard');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(prompt.text);
});

test('falls back to the gallery for an unknown prompt', async ({ page, index }) => {
  await page.goto('./#/prompt/nope/missing');
  await expect(page.locator('#toast')).toContainText('was not found');
  await expect.poll(() => currentHash(page)).toBe('#/');
  await expect(page.locator('.card')).toHaveCount(index.prompts.length);
});

test('follows a link to a prompt that moved to another folder', async ({ page, index }) => {
  const prompt = uniquelyNamed(index);
  test.skip(!prompt, 'every prompt name is used more than once');
  await page.goto(`./${promptHash(`moved-away/${prompt.slug}`, '?image=1')}`);
  await expect(page.locator('#detail-title')).toHaveText(prompt.title);
  await expect.poll(() => currentHash(page)).toBe(promptHash(prompt.id, '?image=1'));
});

test('keyboard shortcuts focus the search and open the help', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a hardware keyboard');
  await page.goto('./');
  await page.locator('.card').first().waitFor();
  await page.keyboard.press('/');
  await expect(searchBox(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('?');
  const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(help).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
});
