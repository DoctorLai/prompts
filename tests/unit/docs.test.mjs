import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'vitest';
import { DOCS, renderMarkdown } from '../../scripts/lib/docs.mjs';

const site = { repository: 'https://github.com/o/r', branch: 'main' };
const render = (markdown, options = {}) =>
  renderMarkdown(markdown, { file: 'docs/ARCHITECTURE.md', root: '../../', site, ...options });

describe('renderMarkdown', () => {
  it.each([
    ['../README.md#scripts', '../../docs/#scripts'],
    ['../PRIVACY.md', '../../privacy/'],
    ['../scripts/build.mjs', 'https://github.com/o/r/blob/main/scripts/build.mjs'],
    ['#the-build', '#the-build'],
    ['https://example.com/a.md', 'https://example.com/a.md'],
  ])('links %s to %s', (from, to) => {
    assert.equal(render(`[a](${from})`), `<p><a href="${to}">a</a></p>\n`);
  });

  it('keeps the text of links to other files without a repository address', () => {
    const html = render('[`a`](../LICENSE)', { site: { repository: '', branch: 'main' } });
    assert.equal(html, '<p><code>a</code></p>\n');
  });

  it('finds images from Markdown and HTML', () => {
    const src = 'src="../../docs/images/a.webp"';
    assert.ok(render('![a](images/a.webp)').includes(src));
    assert.ok(render('<p>\n  <img src="images/a.webp" />\n</p>').includes(src));
  });

  it('gives headings the anchors GitHub does', () => {
    assert.match(render('## What `dist/` contains'), /<h2 id="what-dist-contains">/);
  });
});

describe('the documentation', () => {
  const pages = DOCS.map((doc) => {
    const root = '../'.repeat(doc.path.split('/').length - 1);
    const markdown = fs.readFileSync(new URL(`../../${doc.file}`, import.meta.url), 'utf8');
    const html = renderMarkdown(markdown, { file: doc.file, root, site });
    const ids = [...html.matchAll(/<h\d id="([^"]*)"/g)].map((match) => match[1]);
    return { ...doc, html, ids, url: new URL(doc.path, 'https://site.test/') };
  });

  it('has no broken links between its pages', () => {
    const problems = [];
    for (const page of pages) {
      assert.equal(new Set(page.ids).size, page.ids.length, `${page.file}: duplicate headings`);
      for (const [, href] of page.html.matchAll(/<a href="([^"]*)"/g)) {
        const url = new URL(href, page.url);
        if (url.host !== page.url.host) continue;
        const target = pages.find((other) => other.url.pathname === url.pathname);
        const found = target && (!url.hash || target.ids.includes(decodeURI(url.hash.slice(1))));
        if (!found) problems.push(`${page.file}: ${href}`);
      }
    }
    assert.deepEqual(problems, []);
  });

  it('leaves out the README badges', () => {
    assert.doesNotMatch(pages[0].html, /img\.shields\.io|badge\.svg/);
  });
});
